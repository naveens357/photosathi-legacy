"""
API views for categories, creator profiles, search, packages and portfolios.

Public endpoints let clients browse without logging in. The `creators/me/`
endpoints let a creator manage their own profile, packages and albums.
"""

from datetime import date

from django.contrib.postgres.search import SearchQuery, SearchVector
from django.db.models import (
    Avg,
    Case,
    Count,
    Exists,
    F,
    IntegerField,
    Min,
    OuterRef,
    Q,
    Subquery,
    Value,
    When,
)
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsCreator, IsStudio, require_verified_email
from notifications import events
from reviews.models import Review

from .choices import (
    BUSINESS_TYPE_CHOICES,
    DISTRICTS_BY_PROVINCE,
    LANGUAGE_CHOICES,
    NICHE_CHOICES,
)
from .models import (
    Album,
    Category,
    CreatorProfile,
    Favourite,
    Package,
    Photo,
    StudioMember,
    Video,
)
from .serializers import (
    AlbumSerializer,
    CategorySerializer,
    CreatorProfileDetailSerializer,
    CreatorProfileSerializer,
    InvitationSerializer,
    PackageSerializer,
    PhotoUploadSerializer,
    StudioMemberSerializer,
    VideoSerializer,
)
from .setup import STEP_LABELS, listed, setup_missing


class CategoryListView(generics.ListAPIView):
    """
    GET /api/v1/categories/ : active shoot categories.

    Public, because sign-up and search forms need the list before login.
    """

    serializer_class = CategorySerializer
    permission_classes = [AllowAny]
    pagination_class = None  # A short list; the apps want all of it at once.
    queryset = Category.objects.filter(is_active=True)


class ChoicesView(APIView):
    """
    GET /api/v1/choices/ : the fixed lists used in forms (D-015).

    The web and mobile apps read districts, languages and rate types from
    here instead of keeping their own copies, so the lists exist only in
    the backend (Guardrail 3).
    """

    permission_classes = [AllowAny]

    def get(self, request) -> Response:
        """Return districts by province, languages and package rate types."""
        return Response(
            {
                "districts": DISTRICTS_BY_PROVINCE,
                "languages": [
                    {"value": value, "label": label}
                    for value, label in LANGUAGE_CHOICES
                ],
                "rate_types": [
                    {"value": value, "label": label}
                    for value, label in Package.RateType.choices
                ],
                # D-070: influencer niches and business types.
                "niches": [
                    {"value": value, "label": label} for value, label in NICHE_CHOICES
                ],
                "business_types": [
                    {"value": value, "label": label}
                    for value, label in BUSINESS_TYPE_CHOICES
                ],
            }
        )


def listed_profiles():
    """
    Active creators whose profile setup is complete (D-045).

    SECURITY: hides deactivated accounts, users whose role was changed
    away from Creator, and professionals who haven't finished their
    profile, so none of them appear anywhere or can be booked.
    """
    return listed(
        CreatorProfile.objects.filter(
            user__is_active=True, user__role=User.Role.CREATOR
        )
    )


def public_profiles():
    """
    Return the profiles anyone may see, with search-card figures added.

    Added per profile (D-017): `starting_price_npr` (cheapest active
    package), `average_rating`, `review_count` and `cover_thumbnail`.
    Each is a subquery, not a join, so one creator with many packages and
    reviews can't multiply rows and skew the numbers.

    SECURITY: built on listed_profiles(), so banned, re-roled and
    unfinished profiles (D-045) never appear.
    """
    cheapest = (
        Package.objects.filter(creator=OuterRef("pk"), is_active=True)
        .values("creator")
        .annotate(value=Min("price_npr"))
        .values("value")
    )
    reviews = Review.objects.filter(creator=OuterRef("pk")).values("creator")
    cover = Photo.objects.filter(album__creator=OuterRef("pk")).order_by("-created_at")
    return (
        listed_profiles()
        .annotate(
            starting_price_npr=Subquery(cheapest, output_field=IntegerField()),
            average_rating=Subquery(
                reviews.annotate(value=Avg("rating")).values("value")
            ),
            review_count=Subquery(
                reviews.annotate(value=Count("pk")).values("value"),
                output_field=IntegerField(),
            ),
            cover_thumbnail=Subquery(cover.values("thumbnail")[:1]),
            cover_focus_x=Subquery(cover.values("focus_x")[:1]),
            cover_focus_y=Subquery(cover.values("focus_y")[:1]),
        )
        .select_related("user")
        .prefetch_related("specialisations")
    )


def _dates_param(params, name: str) -> list[date]:
    """
    Comma-separated YYYY-MM-DD dates from a query parameter (D-068).
    Invalid parts are skipped; at most 31 days are used.
    """
    days = []
    for part in params.get(name, "").split(",")[:31]:
        try:
            days.append(date.fromisoformat(part.strip()))
        except ValueError:
            continue
    return days


def _int_param(params, name: str) -> int | None:
    """
    Read a whole-number query parameter.

    Raises:
        ValidationError: the value is present but not a number.
    """
    value = params.get(name)
    if value in (None, ""):
        return None
    try:
        return int(value)
    except ValueError as error:
        raise ValidationError({name: "Must be a whole number."}) from error


# Allowed `ordering` values and the database ordering they map to.
# nulls_last keeps creators with no reviews or no packages at the bottom
# instead of the top (Postgres sorts NULL first when descending).
ORDERINGS = {
    "newest": ["-created_at"],
    "rating": [F("average_rating").desc(nulls_last=True), "-review_count"],
    "price_low": [F("starting_price_npr").asc(nulls_last=True)],
    "price_high": [F("starting_price_npr").desc(nulls_last=True)],
    # D-073: influencers by audience; checked numbers first among equals.
    "followers": [F("followers").desc(nulls_last=True), "-followers_checked"],
}


class CreatorProfileListView(generics.ListAPIView):
    """
    GET /api/v1/creators/ : search and filter creators (README §3, MVP item 5).

    Query parameters (all optional):
        q: words to search in name, bio, city, gear and specialisations,
           using PostgreSQL full-text search (D-003).
        category: category slug, e.g. `wedding`.
        district: district name, e.g. `Kaski`.
        service: `photo`, `video`, `content` (content creators and
            influencers) or `editing` (D-043), or `drone` (D-072), or `drone` (D-072).
        min_price / max_price: budget in NPR, matched on starting price.
        min_rating: 1-5.
        verified: `true` for verified creators only.
        kind: `individual` or `studio` (D-025), or `influencer` for
            content creators and influencers (D-070).
        niche: an influencer niche, e.g. `food` (D-070).
        work_in: shoot-type slugs, comma-separated; only creators with
            photos in them, shown with one of those photos (D-075).
        available_on: YYYY-MM-DD, or several separated by commas (D-068);
            only creators free on every one of those days: not marked busy
            and without a confirmed booking (D-037, D-061).
        ordering: newest (default), rating, price_low, price_high, followers
            (D-073).
    """

    serializer_class = CreatorProfileSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        """Apply each filter that was given; see the class docstring."""
        params = self.request.query_params
        queryset = public_profiles()

        # Long pasted text only slows the search down (D-050).
        query = params.get("q", "").strip()[:100]
        if query:
            # The text match runs in a subquery so the many-to-many join on
            # specialisations can't produce duplicate rows (D-017).
            matching = (
                CreatorProfile.objects.annotate(
                    document=SearchVector(
                        "business_name",
                        "user__first_name",
                        "user__last_name",
                        "bio",
                        "city",
                        "district",
                        "gear",
                        "specialisations__name",
                    )
                )
                .filter(document=SearchQuery(query, search_type="websearch"))
                .values("pk")
            )
            queryset = queryset.filter(pk__in=matching)

        category = params.get("category")
        if category:
            queryset = queryset.filter(
                pk__in=CreatorProfile.objects.filter(
                    specialisations__slug=category
                ).values("pk")
            )

        district = params.get("district")
        if district:
            queryset = queryset.filter(district=district)

        # D-075: only creators with photos in these shoot types, and their
        # card shows one of those photos (e.g. couples for weddings).
        work_in = [slug for slug in params.get("work_in", "").split(",") if slug][:5]
        if work_in:
            work = Photo.objects.filter(
                album__creator=OuterRef("pk"), album__category__slug__in=work_in
            ).order_by("-created_at")
            queryset = queryset.filter(Exists(work)).annotate(
                work_cover=Subquery(work.values("thumbnail")[:1]),
                work_focus_x=Subquery(work.values("focus_x")[:1]),
                work_focus_y=Subquery(work.values("focus_y")[:1]),
            )

        niche = params.get("niche")
        if niche in dict(NICHE_CHOICES):  # D-070
            queryset = queryset.filter(content_niches__contains=[niche])

        service = params.get("service")
        if service == "photo":
            queryset = queryset.filter(offers_photo=True)
        elif service == "video":
            queryset = queryset.filter(offers_video=True)
        elif service == "content":  # Content creators and influencers (D-043).
            queryset = queryset.filter(offers_content=True)
        elif service == "editing":
            queryset = queryset.filter(offers_editing=True)
        elif service == "drone":  # D-072
            queryset = queryset.filter(offers_drone=True)

        min_price = _int_param(params, "min_price")
        if min_price is not None:
            queryset = queryset.filter(starting_price_npr__gte=min_price)
        max_price = _int_param(params, "max_price")
        if max_price is not None:
            queryset = queryset.filter(starting_price_npr__lte=max_price)

        min_rating = _int_param(params, "min_rating")
        if min_rating is not None:
            queryset = queryset.filter(average_rating__gte=min_rating)

        if params.get("verified") == "true":
            queryset = queryset.filter(is_verified=True)

        kind = params.get("kind")
        if kind in CreatorProfile.Kind.values:
            queryset = queryset.filter(kind=kind)
        elif kind == "influencer":
            # D-070: influencers are creators who make content.
            queryset = queryset.filter(offers_content=True)

        days = _dates_param(params, "available_on")
        if days:
            # The same two rules as the booking check (bookings/availability.py).
            # A subquery, because exclude() with two conditions on one
            # relation may match them on two different bookings.
            booked = CreatorProfile.objects.filter(
                bookings__status="confirmed", bookings__event_dates__overlap=days
            ).values("pk")
            queryset = queryset.exclude(busy_dates__date__in=days).exclude(
                pk__in=booked
            )

        ordering = ORDERINGS.get(params.get("ordering", "newest"), ORDERINGS["newest"])
        # The id last: creators tied on every key (e.g. no followers) keep
        # one fixed order, so page 2 never repeats or skips anyone.
        return queryset.order_by(*ordering, "-pk")


class CreatorProfileDetailView(generics.RetrieveAPIView):
    """GET /api/v1/creators/<id>/ : full public profile with packages and albums."""

    serializer_class = CreatorProfileDetailSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        """Only public profiles can be looked up; others return 404."""
        return public_profiles().prefetch_related(
            "packages",
            "albums__photos",
            "albums__videos",
            "albums__category",
            "team__creator__user",
            "studio_memberships__studio__user",
        )


def my_profile(request) -> CreatorProfile:
    """
    Return the signed-in creator's profile, creating it if missing.

    SECURITY: always the request user's own profile, so one creator can
    never edit another's.
    """
    profile, _created = CreatorProfile.objects.get_or_create(user=request.user)
    return profile


class MyCreatorProfileView(generics.RetrieveUpdateAPIView):
    """
    GET / PATCH /api/v1/creators/me/ : the signed-in creator's own profile.

    The profile is created empty the first time it is opened, so sign-up
    stays one simple step and no creator is ever left without a profile.
    """

    serializer_class = CreatorProfileSerializer
    # SECURITY: only Creators have a profile to edit.
    permission_classes = [IsCreator]
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self) -> CreatorProfile:
        """
        Return the requesting creator's own profile, with the same figures
        public cards get from public_profiles() (starting price, rating,
        review count), so My studio's overview (D-069) shows real numbers
        even before the profile is listed.
        """
        profile = my_profile(self.request)
        stats = profile.reviews.aggregate(average=Avg("rating"), count=Count("pk"))
        profile.average_rating = stats["average"]
        profile.review_count = stats["count"]
        profile.starting_price_npr = profile.packages.filter(is_active=True).aggregate(
            value=Min("price_npr")
        )["value"]
        return profile


class MyPackageViewSet(viewsets.ModelViewSet):
    """
    /api/v1/creators/me/packages/ : the creator's own packages (CRUD).
    """

    serializer_class = PackageSerializer
    permission_classes = [IsCreator]  # SECURITY: creators only.

    def get_queryset(self):
        """SECURITY: only this creator's packages; others get 404."""
        return Package.objects.filter(creator__user=self.request.user).select_related(
            "category"
        )

    def perform_create(self, serializer) -> None:
        """Attach the new package to the creator's own profile."""
        serializer.save(creator=my_profile(self.request))


class MyAlbumViewSet(viewsets.ModelViewSet):
    """
    /api/v1/creators/me/albums/ : the creator's own portfolio albums (CRUD).
    """

    serializer_class = AlbumSerializer
    permission_classes = [IsCreator]  # SECURITY: creators only.

    def get_queryset(self):
        """SECURITY: only this creator's albums; others get 404."""
        return Album.objects.filter(creator__user=self.request.user).prefetch_related(
            "photos", "videos"
        )

    def perform_create(self, serializer) -> None:
        """Attach the new album to the creator's own profile."""
        serializer.save(creator=my_profile(self.request))

    def perform_destroy(self, album: Album) -> None:
        """Delete each photo first so its files are removed from disk too."""
        for photo in album.photos.all():
            photo.delete()
        album.delete()


class MyPhotoViewSet(
    mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet
):
    """
    /api/v1/creators/me/photos/ : upload (multipart `album`, `file`,
    `caption`) or delete the creator's own photos (D-006).
    """

    serializer_class = PhotoUploadSerializer
    permission_classes = [IsCreator]  # SECURITY: creators only.
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        """SECURITY: only photos in this creator's albums."""
        return Photo.objects.filter(album__creator__user=self.request.user)


class MyVideoViewSet(
    mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet
):
    """
    /api/v1/creators/me/videos/ : add or remove YouTube/Vimeo links (D-008).
    """

    serializer_class = VideoSerializer
    permission_classes = [IsCreator]  # SECURITY: creators only.

    def get_queryset(self):
        """SECURITY: only videos in this creator's albums."""
        return Video.objects.filter(album__creator__user=self.request.user)


class MyTeamViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """
    /api/v1/creators/me/team/ : a studio's team list (D-025).

    POST `{"creator": id, "role": ...}` invites a PhotoSathi creator;
    POST `{"name": ..., "role": ..., "link": ...}` lists someone who isn't
    on PhotoSathi. DELETE removes a member or withdraws an invite.
    """

    serializer_class = StudioMemberSerializer
    permission_classes = [IsStudio]  # SECURITY: studios only.
    pagination_class = None

    def get_queryset(self):
        """SECURITY: only this studio's own team; others get 404."""
        return StudioMember.objects.filter(
            studio__user=self.request.user
        ).select_related("creator__user")

    def get_serializer_context(self) -> dict:
        """Give the serializer the studio, for the duplicate-invite check."""
        context = super().get_serializer_context()
        context["studio"] = my_profile(self.request)
        return context

    def perform_create(self, serializer) -> None:
        """
        Attach the member to the studio.

        Raises:
            ValidationError: the studio tried to invite itself.
        """
        studio = my_profile(self.request)
        if serializer.validated_data.get("creator") == studio:
            raise ValidationError({"creator": "A studio can't invite itself."})
        if serializer.validated_data.get("creator") is not None:
            # Inviting a creator contacts them, like a message (D-053).
            require_verified_email(self.request.user)
        member = serializer.save(studio=studio)
        events.studio_invited(member)  # D-060


class MyInvitationViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """
    /api/v1/creators/me/invitations/ : studios that invited this creator.

    POST `.../<id>/accept/` or `.../<id>/decline/` answers an invitation.
    Only accepted memberships appear on the studio's public team list.
    """

    serializer_class = InvitationSerializer
    permission_classes = [IsCreator]
    pagination_class = None

    def get_queryset(self):
        """SECURITY: only invitations addressed to the signed-in creator."""
        return StudioMember.objects.filter(
            creator__user=self.request.user
        ).select_related("studio__user")

    def _answer(self, status: str) -> Response:
        """Set the invitation's status and return it."""
        member = self.get_object()
        if member.status == StudioMember.Status.LISTED:
            raise ValidationError("This isn't an invitation.")
        member.status = status
        member.save(update_fields=["status"])
        events.studio_answered(member, status == StudioMember.Status.ACTIVE)
        return Response(InvitationSerializer(member).data)

    @action(detail=True, methods=["post"])
    def accept(self, request, pk=None) -> Response:
        """Confirm you work with this studio; you appear on its profile."""
        return self._answer(StudioMember.Status.ACTIVE)

    @action(detail=True, methods=["post"])
    def decline(self, request, pk=None) -> Response:
        """Decline, or later leave, the studio; you're removed from its profile."""
        return self._answer(StudioMember.Status.DECLINED)


def _focus(x: float | None, y: float | None) -> list[float]:
    """A photo's subject point, or the default when there is no photo."""
    return [x if x is not None else 50, y if y is not None else 40]


class CategoryShowcaseView(APIView):
    """
    GET /api/v1/categories/showcase/ : shoot types with a cover photo and
    how many creators offer them, for the home page tiles (D-028).

    The cover is the first (oldest) portfolio photo from an album of that
    shoot type by a visible creator, so every tile shows real work. Only
    when no album of that type exists does it fall back to work by a
    creator who lists the shoot type; otherwise one creator who lists many
    types would put the same photo on every tile.

    D-058: the next two photos of the same album come too, so the home
    page can show a different photo in each place: `cover` on the tile,
    `hero_image` (the 2nd) behind the hero, `story` (the 3rd) in the
    "How it works" scenes. Creator cards show each creator's newest photo,
    so with four or more photos in an album nothing repeats.
    """

    permission_classes = [AllowAny]

    def get(self, request) -> Response:
        """Active categories, most-offered first, with cover and count."""
        # Only listed creators (D-045) count and supply covers.
        shown = listed_profiles().values("pk")
        # Prefer an album of that shoot type; otherwise any work by a creator
        # who lists it as a specialisation.
        # A subquery, not a join: a join would repeat each photo once per
        # shoot type its creator lists, so the 2nd and 3rd photos picked
        # below could be the same one (D-058).
        offers = CreatorProfile.specialisations.through.objects.filter(
            category_id=OuterRef(OuterRef("pk"))
        ).values("creatorprofile_id")
        cover = (
            Photo.objects.filter(
                Q(album__category=OuterRef("pk")) | Q(album__creator__in=offers),
                album__creator__in=shown,
            )
            .annotate(
                # 0 for an album of this exact shoot type, 1 for the fallback.
                fallback=Case(
                    When(album__category=OuterRef("pk"), then=Value(0)),
                    default=Value(1),
                    output_field=IntegerField(),
                )
            )
            .order_by("fallback", "created_at")
        )
        categories = (
            Category.objects.filter(is_active=True)
            .annotate(
                creator_count=Count(
                    "creators",
                    filter=Q(creators__in=shown),
                    distinct=True,
                ),
                cover=Subquery(cover.values("thumbnail")[:1]),
                cover_image=Subquery(cover.values("image")[:1]),
                hero_image=Subquery(cover.values("image")[1:2]),
                story=Subquery(cover.values("thumbnail")[2:3]),
                cover_fx=Subquery(cover.values("focus_x")[:1]),
                cover_fy=Subquery(cover.values("focus_y")[:1]),
                hero_fx=Subquery(cover.values("focus_x")[1:2]),
                hero_fy=Subquery(cover.values("focus_y")[1:2]),
                story_fx=Subquery(cover.values("focus_x")[2:3]),
                story_fy=Subquery(cover.values("focus_y")[2:3]),
            )
            .order_by("-creator_count", "name")
        )
        storage = Photo._meta.get_field("thumbnail").storage
        return Response(
            [
                {
                    "id": category.id,
                    "name": category.name,
                    "slug": category.slug,
                    "creator_count": category.creator_count,
                    # D-075: where each photo's subject is, [x%, y%].
                    "cover_focus": _focus(category.cover_fx, category.cover_fy),
                    "hero_focus": _focus(category.hero_fx, category.hero_fy),
                    "story_focus": _focus(category.story_fx, category.story_fy),
                    "cover": storage.url(category.cover) if category.cover else None,
                    "cover_image": (
                        storage.url(category.cover_image)
                        if category.cover_image
                        else None
                    ),
                    "hero_image": (
                        storage.url(category.hero_image)
                        if category.hero_image
                        else None
                    ),
                    "story": storage.url(category.story) if category.story else None,
                }
                for category in categories
            ]
        )


class FeaturedVideosView(generics.ListAPIView):
    """
    GET /api/v1/videos/featured/ : recent portfolio videos for the home
    page "Watch the work" section (D-028). Public, newest first, at most 4.
    """

    permission_classes = [AllowAny]
    pagination_class = None

    def list(self, request, *args, **kwargs) -> Response:
        """Return the newest videos from visible creators."""
        videos = (
            Video.objects.filter(album__creator__in=listed_profiles().values("pk"))
            .select_related("album__creator__user")
            .order_by("-created_at")[:4]
        )
        return Response(
            [
                {
                    "id": video.id,
                    "title": video.title or video.album.title,
                    "embed_url": video.embed_url,
                    "creator_id": video.album.creator_id,
                    "creator_name": video.album.creator.display_name,
                }
                for video in videos
            ]
        )


class FavouriteViewSet(viewsets.ViewSet):
    """
    The signed-in person's saved creators (D-038).

        GET    /api/v1/favourites/            saved creators, newest first
        GET    /api/v1/favourites/ids/        just their ids (for heart icons)
        POST   /api/v1/favourites/            {"creator": <id>} save one
        DELETE /api/v1/favourites/<id>/       unsave creator <id>
    """

    permission_classes = [IsAuthenticated]

    def list(self, request) -> Response:
        """Saved creators that are still listed, as search cards."""
        saved = Favourite.objects.filter(user=request.user)
        profiles = (
            public_profiles()
            .filter(pk__in=saved.values("creator"))
            .annotate(
                saved_at=Subquery(
                    saved.filter(creator=OuterRef("pk")).values("created_at")[:1]
                )
            )
            .order_by("-saved_at")
        )
        return Response(
            CreatorProfileSerializer(
                profiles, many=True, context={"request": request}
            ).data
        )

    @action(detail=False, methods=["get"])
    def ids(self, request) -> Response:
        """Ids of every saved creator."""
        return Response(
            list(
                Favourite.objects.filter(user=request.user).values_list(
                    "creator_id", flat=True
                )
            )
        )

    def create(self, request) -> Response:
        """
        Save a creator. Saving one twice is harmless.

        Raises:
            ValidationError: unknown creator, or saving yourself.
        """
        try:
            creator = public_profiles().get(pk=int(request.data.get("creator")))
        except (TypeError, ValueError, CreatorProfile.DoesNotExist) as error:
            raise ValidationError({"creator": "Choose a listed creator."}) from error
        if creator.user_id == request.user.pk:
            raise ValidationError({"creator": "You can't save your own profile."})
        Favourite.objects.get_or_create(user=request.user, creator=creator)
        return Response({"creator": creator.pk}, status=status.HTTP_201_CREATED)

    def destroy(self, request, pk=None) -> Response:
        """Unsave a creator; already unsaved is fine too."""
        Favourite.objects.filter(user=request.user, creator_id=pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MySetupView(APIView):
    """
    GET /api/v1/creators/me/setup/ : what the signed-in professional still
    has to fill in before they are listed (D-045).

    Returns `{"listed": bool, "missing": [{"key", "label"}]}`. The website
    and app use it for the setup checklist and to send unfinished
    professionals there after signing in.
    """

    permission_classes = [IsCreator]

    def get(self, request) -> Response:
        """The checklist for the requesting creator's own profile."""
        profile = my_profile(request)
        missing = setup_missing(profile)
        return Response(
            {
                "listed": not missing,
                # D-073: whether the influencer step is part of the list.
                "influencer": profile.offers_content,
                "missing": [{"key": key, "label": STEP_LABELS[key]} for key in missing],
            }
        )
