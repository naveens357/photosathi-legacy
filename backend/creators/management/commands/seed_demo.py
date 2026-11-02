"""
`python manage.py seed_demo`: fill the database with demo data (D-022).

Creates an admin, clients, creators with profiles, packages and
portfolios, and bookings in every status, so the prototype can be shown
to the supervisor and tested by friends without typing everything in.

All demo accounts use the `@photosathi.test` domain and the password in
DEMO_PASSWORD. Portfolio photos come from the repository's photos/
folder (D-048, D-058), each used once; only when that folder is missing
(for example in CI) are simple landscape scenes drawn with Pillow
instead. All go through the real upload compression (D-006).

Run again with `--reset` to delete the demo accounts and start fresh.
"""

import json
import random
from datetime import timedelta
from io import BytesIO
from pathlib import Path

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw, ImageFont, ImageOps

from accounts.models import User
from bookings.models import Booking, Deliverable, Payment
from chat.models import Conversation, Message
from creators.media import (
    compress_avatar,
    compress_portfolio_image,
    video_embed_url,
)
from creators.models import (
    Album,
    Category,
    CreatorProfile,
    Package,
    Photo,
    StudioMember,
    Video,
)
from moderation.models import Report
from reviews.models import Review

DEMO_DOMAIN = "photosathi.test"
# Local demo only. Never reuse for a real account.
DEMO_PASSWORD = "Demo-Sathi-2026"

# Sample films published by the Blender Foundation, used as placeholder
# "showreels" so the video embeds can be seen working (D-008).
SAMPLE_VIDEOS = [
    "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    "https://www.youtube.com/watch?v=eRsGyueVLvQ",
]

CREATORS = [
    {
        "first": "Aarav",
        "last": "Shrestha",
        "district": "Kathmandu",
        "city": "Thamel",
        "bio": (
            "Wedding photographer and filmmaker with 8 years of Hindu and Newar "
            "ceremonies behind me. I work quietly, catch the small moments, and "
            "deliver a full gallery within three weeks."
        ),
        "gear": "Sony A7 IV x2, 24-70mm f/2.8, 85mm f/1.4, DJI Mini 4 Pro",
        "categories": ["wedding", "pre-wedding", "engagement"],
        "languages": ["nepali", "english", "newari"],
        "video": True,
        "verified": True,
        "palette": [(244, 162, 97), (231, 111, 81), (38, 70, 83)],
        "packages": [
            (
                "Full-day wedding",
                "wedding",
                85000,
                "day",
                "10 hours, 2 shooters, 500+ edited photos",
            ),
            (
                "Pre-wedding shoot",
                "pre-wedding",
                30000,
                "package",
                "Half day, 2 locations, 80 photos",
            ),
            (
                "Engagement coverage",
                "engagement",
                4500,
                "hour",
                "Per hour, minimum 3 hours",
            ),
        ],
        "albums": [
            ("Weddings 2026", "wedding", 6),
            ("Pre-wedding at Bhaktapur", "pre-wedding", 4),
        ],
    },
    {
        "first": "Pema",
        "last": "Sherpa",
        "district": "Kaski",
        "city": "Lakeside, Pokhara",
        "bio": (
            "Mountain and travel photographer based in Pokhara. Pre-wedding shoots "
            "at sunrise on Sarangkot are my favourite. Licensed drone pilot."
        ),
        "gear": "Canon R6 II, 16-35mm, 70-200mm, DJI Air 3",
        "categories": ["travel-and-landscape", "pre-wedding"],
        "languages": ["nepali", "english", "sherpa"],
        "video": True,
        "verified": True,
        "palette": [(142, 202, 230), (33, 158, 188), (2, 48, 71)],
        "packages": [
            (
                "Sunrise pre-wedding",
                "pre-wedding",
                40000,
                "package",
                "Sarangkot sunrise + lake, drone included",
            ),
            (
                "Travel day",
                "travel-and-landscape",
                18000,
                "day",
                "Guided photo day around Pokhara",
            ),
        ],
        "albums": [
            ("Annapurna light", "travel-and-landscape", 6),
            ("Couples at Phewa", "pre-wedding", 3),
        ],
    },
    {
        "first": "Nisha",
        "last": "Gurung",
        "district": "Lalitpur",
        "city": "Patan",
        "bio": (
            "Portrait and family photographer. Pasni and Bratabandha ceremonies, "
            "studio portraits and small fashion lookbooks."
        ),
        "gear": "Fujifilm X-T5, 33mm f/1.4, 56mm f/1.2, Godox lights",
        "categories": ["portrait", "pasni", "bratabandha", "fashion"],
        "languages": ["nepali", "english", "gurung"],
        "video": False,
        "verified": False,
        "palette": [(255, 205, 178), (229, 152, 155), (109, 104, 117)],
        "packages": [
            ("Pasni ceremony", "pasni", 15000, "package", "3 hours, 120 edited photos"),
            (
                "Studio portraits",
                "portrait",
                3000,
                "hour",
                "Studio in Patan, 10 retouched photos per hour",
            ),
        ],
        "albums": [("Family ceremonies", "pasni", 5)],
    },
    {
        "first": "Rohan",
        "last": "Yadav",
        "district": "Dhanusha",
        "city": "Janakpur",
        "bio": (
            "Cinematic wedding films across Madhesh. Maithili and Hindi ceremonies, "
            "same-day highlight reels."
        ),
        "gear": "Sony FX3, 24-70mm GM II, gimbal, wireless audio",
        "categories": ["wedding", "event", "music-video"],
        "languages": ["maithili", "hindi", "nepali"],
        "video": True,
        "verified": False,
        "palette": [(255, 183, 3), (251, 133, 0), (126, 47, 15)],
        "packages": [
            (
                "Wedding film",
                "wedding",
                60000,
                "package",
                "Two days, 5-minute highlight + full film",
            ),
            ("Event coverage", "event", 25000, "day", "Photo + video, 8 hours"),
        ],
        "albums": [("Janakpur weddings", "wedding", 4)],
    },
    {
        "first": "Suman",
        "last": "Tamang",
        "district": "Kathmandu",
        "city": "Baneshwor",
        "bio": (
            "Commercial photographer for brands, restaurants and real estate. "
            "Clean product shots on white or styled sets."
        ),
        "gear": "Nikon Z8, 105mm macro, 14-24mm, studio strobes",
        "categories": ["product", "corporate", "real-estate"],
        "languages": ["nepali", "english", "tamang"],
        "video": False,
        "verified": True,
        "palette": [(233, 237, 201), (204, 213, 174), (96, 108, 56)],
        "packages": [
            (
                "Product shoot (20 items)",
                "product",
                20000,
                "package",
                "White background, retouched",
            ),
            (
                "Property photos",
                "real-estate",
                12000,
                "package",
                "Up to 4 bedrooms, HDR",
            ),
        ],
        "albums": [("Products", "product", 5)],
    },
    {
        "first": "Kabita",
        "last": "Chaudhary",
        "district": "Chitwan",
        "city": "Bharatpur",
        "bio": "Event and music-video shooter in Chitwan. Birthdays, concerts, Tharu cultural events.",
        "gear": "Panasonic S5 II, 20-60mm, DJI RS3",
        "categories": ["event", "birthday", "music-video"],
        "languages": ["tharu", "nepali", "hindi"],
        "video": True,
        "verified": False,
        "palette": [(205, 180, 219), (162, 210, 255), (72, 52, 117)],
        "packages": [
            (
                "Birthday party",
                "birthday",
                10000,
                "package",
                "4 hours, photos + short reel",
            ),
            (
                "Music video",
                "music-video",
                45000,
                "package",
                "1-day shoot, edit included",
            ),
        ],
        "albums": [("Events in Chitwan", "event", 4)],
    },
]

CLIENTS = [("Sita", "Karki"), ("Bikash", "Thapa"), ("Anjali", "Rai")]


def draw_scene(seed: int, palette: list[tuple], portrait: bool) -> SimpleUploadedFile:
    """
    Draw a simple landscape (sky, sun, mountain ridges) as a JPEG upload.

    Args:
        seed: makes each picture different but repeatable.
        palette: three RGB colours: light sky, mid tone, dark ridge.
        portrait: tall instead of wide.

    Returns:
        A JPEG file, as if a creator had uploaded it.
    """
    rng = random.Random(seed)
    width, height = (1067, 1600) if portrait else (1600, 1067)
    image = Image.new("RGB", (width, height))
    draw = ImageDraw.Draw(image)
    top, mid, dark = palette
    for y in range(height):
        t = y / height
        colour = tuple(int(top[i] * (1 - t) + mid[i] * t) for i in range(3))
        draw.line([(0, y), (width, y)], fill=colour)
    sun_x, sun_y = rng.randint(200, width - 200), rng.randint(150, height // 3)
    radius = rng.randint(60, 120)
    draw.ellipse(
        [sun_x - radius, sun_y - radius, sun_x + radius, sun_y + radius],
        fill=(255, 241, 214),
    )
    for layer in range(3):
        base = int(height * (0.55 + layer * 0.13))
        shade = tuple(
            int(dark[i] + (mid[i] - dark[i]) * (2 - layer) / 3) for i in range(3)
        )
        points = [(0, height)]
        x = 0
        while x <= width:
            points.append((x, base - rng.randint(0, int(height * 0.18))))
            x += rng.randint(80, 220)
        points += [(width, base), (width, height)]
        draw.polygon(points, fill=shade)
    buffer = BytesIO()
    image.save(buffer, format="JPEG", quality=90)
    return SimpleUploadedFile(f"demo-{seed}.jpg", buffer.getvalue(), "image/jpeg")


# Colours for demo pictures: deep, calm tones that read well behind white
# letters (all at least 4.5:1 against white).
AVATAR_COLOURS = ["#004fcb", "#0d2150", "#1d6b3a", "#8a3b12", "#5b2a86", "#0b4a8f"]


def draw_avatar(text: str, colour: str) -> SimpleUploadedFile:
    """
    A plain demo picture: initials on a coloured square (D-041).

    Real people upload a photo or logo; these only stand in for them so
    the demo shows how pictures look on cards, profiles and chats.
    """
    image = Image.new("RGB", (400, 400), colour)
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=150)
    draw.text((200, 200), text, fill="white", font=font, anchor="mm")
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    return SimpleUploadedFile("demo-avatar.png", buffer.getvalue(), "image/png")


def add_demo_avatars() -> int:
    """
    Give demo accounts without a picture a generated one.

    Two clients are left without, so the initials fallback shows too.

    Returns:
        How many pictures were added.
    """
    added = 0
    accounts = User.objects.filter(email__endswith=f"@{DEMO_DOMAIN}", avatar="")
    for index, user in enumerate(accounts.order_by("pk")):
        if user.is_client and user.email.split("@")[0] in ("bikash", "anjali"):
            continue
        profile = getattr(user, "creator_profile", None)
        name = profile.display_name if profile else user.get_full_name() or user.email
        letters = "".join(word[0] for word in name.split()[:2]).upper() or "P"
        picture = compress_avatar(draw_avatar(letters, AVATAR_COLOURS[index % 6]))
        user.avatar.save(picture.name, picture, save=True)
        added += 1
    return added


# Where docker-compose.yml mounts the repository's photos/ folder (D-048).
REAL_PHOTOS_DIR = Path("/demo-photos")
# Which photos from photos/ go where (D-048, D-058). Every shoot type gets
# its own album of at least four different photos, and no photo is used
# twice anywhere, so the home page can show a different photo in every
# place (see CategoryShowcaseView). Some albums are filed under a shoot
# type the photos don't really show; Veen accepted that until there are
# more real photos. Each entry: (gallery folder, first photo, last photo
# + 1) in filename order, the album title and its shoot type (None: not
# filed under one). Albums are added in this order, which also sets which
# photo is "newest".
REAL_PORTFOLIOS = {
    f"aarav@{DEMO_DOMAIN}": [
        ("2021-11-03-pre-wedding", 0, 6, "Before the vows", "pre-wedding"),
        ("2024-10-11-pre-wedding", 0, 4, "Family ceremonies", "bratabandha"),
    ],
    f"frames@{DEMO_DOMAIN}": [
        ("2026-02-04-bridal-portraits", 0, 5, "Bride in red", "wedding"),
    ],
    # D-072: demo influencers, each with an album moved from another
    # creator, so photos still never repeat.
    f"anusha@{DEMO_DOMAIN}": [
        ("2024-10-11-pre-wedding", 4, 9, "Old streets, new looks", "fashion"),
    ],
    f"nisha@{DEMO_DOMAIN}": [
        ("2025-12-19-maternity-studio", 0, 6, "Waiting for you", "portrait"),
        ("2025-12-19-maternity-studio", 6, 11, "First rice, first smiles", "pasni"),
    ],
    f"asha@{DEMO_DOMAIN}": [
        ("2026-09-28-lake-trek", 4, 8, "Reels from the trail", "social-media-content"),
    ],
    f"rabin@{DEMO_DOMAIN}": [
        ("2026-09-28-lake-trek", 0, 4, "Picnic and party spots", "birthday"),
    ],
    f"kabita@{DEMO_DOMAIN}": [
        ("2025-08-30-bike-race", 0, 6, "Race day, August", "event"),
    ],
    f"rohan@{DEMO_DOMAIN}": [
        # D-075: Rohan films weddings, so the couple shoot is his; the home
        # page wedding section then shows a couple on his card.
        ("2021-11-03-pre-wedding", 6, 12, "Engagement stories", "engagement"),
        ("2026-04-19-bike-race", 0, 5, "Bike race, April", "music-video"),
    ],
    f"pema@{DEMO_DOMAIN}": [
        # Photo 0 of this trek is photos/hero.jpg, already the home hero.
        ("2026-02-14-himalaya-trek", 1, 3, "Himalaya, on foot", "travel-and-landscape"),
        (
            "2025-06-09-mountain-lakes",
            0,
            1,
            "Lakes above the clouds",
            "travel-and-landscape",
        ),
        (
            "2026-09-28-lake-trek",
            8,
            16,
            "Turquoise lake, thin air",
            "travel-and-landscape",
        ),
    ],
    f"sajana@{DEMO_DOMAIN}": [
        ("2026-09-28-lake-trek", 16, 21, "Homestays I stayed in", "real-estate"),
    ],
    f"suman@{DEMO_DOMAIN}": [
        ("2026-09-28-lake-trek", 26, 30, "Team days out", "corporate"),
    ],
    f"kiran@{DEMO_DOMAIN}": [
        ("2026-09-28-lake-trek", 21, 26, "Gear I tested", "product"),
    ],
    f"bimal@{DEMO_DOMAIN}": [
        ("2026-09-28-lake-trek", 30, 34, "Edited stills", None),
    ],
}


def _shrunk_upload(path: Path) -> SimpleUploadedFile:
    """
    A camera original resized to 3000 px on its long edge (JPEG, quality 95).

    Some originals are over the 25 MB upload limit (D-006) or above the
    60 MP safety limit. Shrinking first keeps far more detail than the
    2048 px WebP the pipeline then makes, so quality is unchanged.
    """
    previous = Image.MAX_IMAGE_PIXELS
    Image.MAX_IMAGE_PIXELS = None  # Our own files, not an upload.
    try:
        with Image.open(path) as image:
            image = ImageOps.exif_transpose(image).convert("RGB")
            image.thumbnail((3000, 3000), Image.Resampling.LANCZOS)
            buffer = BytesIO()
            image.save(buffer, format="JPEG", quality=95)
    finally:
        Image.MAX_IMAGE_PIXELS = previous
    return SimpleUploadedFile(path.stem + ".jpg", buffer.getvalue(), "image/jpeg")


def _gallery(folder: Path) -> tuple[dict, list[Path]]:
    """
    Read one gallery folder: its per-photo notes and photo files.

    Follows the folder's own README: gallery.json is optional, photos are
    used in filename order, and names starting with "_" or "." are
    skipped, except Sony camera files, which are named "_DSC1234.jpg"
    (D-058).
    """
    info = {}
    meta = folder / "gallery.json"
    if meta.exists():
        info = json.loads(meta.read_text(encoding="utf-8"))
    photos = sorted(
        p
        for p in folder.iterdir()
        if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
        and (p.name.startswith("_DSC") or not p.name.startswith(("_", ".")))
    )
    return info.get("photos", {}), photos


# D-072: demo influencers for businesses to hire (D-070). No social
# links: made-up handles could belong to real people.
INFLUENCERS = [
    {
        "first": "Rabin",
        "last": "Karki",
        "district": "Lalitpur",
        "city": "Jhamsikhel",
        "bio": (
            "Food vlogger. I try momo, thakali sets and new cafés across the "
            "valley and post honest 60-second reviews with prices on screen."
        ),
        "niches": ["food", "reviews"],
        "followers": 72000,
        "package": (
            "Restaurant review reel",
            12000,
            "One visit, one honest reel and three stories",
        ),
        "verified": True,
    },
    {
        "first": "Kiran",
        "last": "Maharjan",
        "district": "Kathmandu",
        "city": "New Road",
        "bio": (
            "Tech and gadget reviewer. Phones, cameras and laptops unboxed, "
            "tested for a week and explained in Nepali."
        ),
        "niches": ["tech", "reviews"],
        "followers": 135000,
        "package": (
            "Product review video",
            25000,
            "Unboxing and a week-long test, 3-5 minute video",
        ),
        "verified": False,
    },
    {
        "first": "Sajana",
        "last": "Rai",
        "district": "Kaski",
        "city": "Lakeside, Pokhara",
        "bio": (
            "Travel creator. Hotels, homestays and treks around Pokhara and the "
            "Annapurnas, filmed on my phone and a small drone."
        ),
        "niches": ["travel", "lifestyle"],
        "followers": 58000,
        "package": (
            "Hotel stay feature",
            30000,
            "Two-night stay, one reel, a story set and photos you can reuse",
        ),
        "verified": True,
        "drone": True,
    },
    {
        "first": "Anusha",
        "last": "Tamang",
        "district": "Kathmandu",
        "city": "Durbarmarg",
        "bio": (
            "Fashion and beauty creator. Lookbooks, try-on hauls and salon "
            "visits for Nepali brands, styled and shot in a day."
        ),
        "niches": ["fashion", "beauty"],
        "followers": 91000,
        "package": (
            "Brand try-on reel",
            18000,
            "Styling, one reel and five photos for your page",
        ),
        "verified": False,
    },
]


def add_influencer_demo() -> int:
    """
    Create the demo influencers (D-072) and give Asha her niches.

    Safe to run again: existing accounts are left alone. Their portfolios
    come from REAL_PORTFOLIOS (run use_real_photos() afterwards); without
    the photos folder they get a sample video so they are still listed.

    Returns:
        How many accounts were created.
    """
    social = Category.objects.filter(slug="social-media-content").first()
    created = 0
    for spec in INFLUENCERS:
        email = f"{spec['first'].lower()}@{DEMO_DOMAIN}"
        if User.objects.filter(email=email).exists():
            continue
        user = User.objects.create_user(
            email,
            DEMO_PASSWORD,
            first_name=spec["first"],
            last_name=spec["last"],
            role=User.Role.CREATOR,
        )
        profile = CreatorProfile.objects.create(
            user=user,
            bio=spec["bio"],
            district=spec["district"],
            city=spec["city"],
            languages=["nepali", "english"],
            offers_photo=False,
            offers_video=True,
            offers_content=True,
            offers_drone=spec.get("drone", False),
            content_niches=spec["niches"],
            followers=spec["followers"],
            # D-073: public account; a placeholder page, since a made-up
            # handle could belong to a real person.
            account_public=True,
            youtube_url="https://www.youtube.com/@photosathi-demo",
            is_verified=spec["verified"],
        )
        if social:
            profile.specialisations.add(social)
        title, price, description = spec["package"]
        Package.objects.create(
            creator=profile,
            title=title,
            description=description,
            category=social,
            price_npr=price,
            rate_type="package",
        )
        if not REAL_PHOTOS_DIR.is_dir():
            album = Album.objects.create(
                creator=profile, title="Recent reels", category=social
            )
            Video.objects.create(
                album=album,
                url=SAMPLE_VIDEOS[0],
                embed_url=video_embed_url(SAMPLE_VIDEOS[0]),
                title="Sample reel",
            )
        created += 1
    CreatorProfile.objects.filter(
        user__email=f"asha@{DEMO_DOMAIN}", content_niches=[]
    ).update(content_niches=["food", "lifestyle"])
    # D-073: demo influencers meet the public-account rule.
    CreatorProfile.objects.filter(
        user__email__endswith=f"@{DEMO_DOMAIN}", offers_content=True
    ).update(account_public=True)
    CreatorProfile.objects.filter(
        user__email__endswith=f"@{DEMO_DOMAIN}",
        offers_content=True,
        instagram_url="",
        tiktok_url="",
        youtube_url="",
    ).update(youtube_url="https://www.youtube.com/@photosathi-demo")
    # Creators whose gear lists a drone offer drone work (D-072).
    CreatorProfile.objects.filter(
        user__email__endswith=f"@{DEMO_DOMAIN}", gear__icontains="DJI"
    ).update(offers_drone=True)
    return created


def use_real_photos(directory: Path = REAL_PHOTOS_DIR) -> int:
    """
    Give every demo creator real portfolio photos and remove all drawn ones
    (D-048, D-058).

    Each creator in REAL_PORTFOLIOS loses all their photos (drawn or real)
    and empty albums (albums with videos stay), then gets the albums
    listed there, compressed through the normal upload pipeline (D-006)
    with the gallery's alt text as captions. Drawn photos left on any
    other demo creator are removed too. Does nothing if the folder is
    absent (for example in CI), so the drawn photos stay there.

    Raises:
        ValueError: a photo would be used twice (a mistake in the plan).

    Returns:
        How many real photos were added.
    """
    if not directory.is_dir():
        return 0
    used: set[tuple[str, int]] = set()
    for albums in REAL_PORTFOLIOS.values():
        for folder, start, end, _title, _slug in albums:
            for n in range(start, end):
                if (folder, n) in used:
                    raise ValueError(f"{folder} photo {n} is planned twice.")
                used.add((folder, n))
    added = 0
    for email, albums in REAL_PORTFOLIOS.items():
        profile = CreatorProfile.objects.filter(user__email=email).first()
        if profile is not None:
            added += _replace_portfolio(profile, directory, albums)
    # Any other demo creator keeps only real uploads (there are none left
    # to keep: every demo portfolio photo was drawn or is planned above).
    for photo in Photo.objects.filter(
        album__creator__user__email__endswith=f"@{DEMO_DOMAIN}"
    ).exclude(album__creator__user__email__in=REAL_PORTFOLIOS):
        photo.delete()
    return added


@transaction.atomic
def _replace_portfolio(profile: CreatorProfile, directory: Path, albums: list) -> int:
    """Swap one creator's photos in one transaction, so a failure leaves none half done."""
    added = 0
    for photo in Photo.objects.filter(album__creator=profile):
        photo.delete()  # Also removes the files from disk.
    profile.albums.filter(photos__isnull=True, videos__isnull=True).delete()
    for folder_name, start, end, title, slug in albums:
        folder = directory / folder_name
        if not folder.is_dir():
            continue
        notes, files = _gallery(folder)
        category = Category.objects.filter(slug=slug).first() if slug else None
        album = Album.objects.create(
            creator=profile, title=title[:100], category=category
        )
        for path in files[start:end]:
            upload = _shrunk_upload(path)
            caption = notes.get(path.name, {}).get("alt", "")[:200]
            Photo.objects.create(
                album=album, caption=caption, **compress_portfolio_image(upload)
            )
            added += 1
    return added


def remove_drawn_avatars() -> int:
    """
    Remove the drawn initial pictures from demo accounts (D-058).

    The site already shows a person's initials when there is no picture,
    so the drawn copies only added placeholder images. Real pictures (the
    studio's logo, Google photos) have thousands of colours; a drawn one
    is a flat colour with a letter, a few hundred at most.

    Returns:
        How many pictures were removed.
    """
    removed = 0
    for user in User.objects.filter(email__endswith=f"@{DEMO_DOMAIN}").exclude(
        avatar=""
    ):
        try:
            with Image.open(user.avatar.path) as image:
                colours = len(set(image.convert("RGB").resize((64, 64)).getdata()))
        except OSError:
            continue
        if colours < 1000:
            user.avatar.delete(save=True)
            removed += 1
    return removed


# Films from Veen's own studio, Vibeshots Nepal (D-048, D-049): titles and
# links as listed in the studio's Upper Dolpo quotation.
VIBESHOTS_FILMS = [
    (
        "Bajaj Dominar: Lo Manthang road trip",
        "https://drive.google.com/file/d/1Z8AUFkGhaq9CI2r5pyGGfIgR6KLty1Jn/view",
    ),
    (
        "Annapurna Circuit trek",
        "https://drive.google.com/file/d/1Q5klPnn6lT_X6TVMP48cSTkbNNvgrJVw/view",
    ),
    (
        "Pashupatinath Temple",
        "https://drive.google.com/file/d/1eaJN5rxmtZrkHyzUvP30ZIM7oePCrNO2/view",
    ),
    (
        "Tinjure Tea Cooperative",
        "https://drive.google.com/file/d/14RRxNtgIPYT9VXhc68XgVvxgvGr2MRG1/view",
    ),
    ("Amayangri trip vlog", "https://www.youtube.com/watch?v=ugn8nmSbyU4"),
    ("KULAT, a short musical drama", "https://www.youtube.com/watch?v=BLlwhJpQTDM"),
    (
        "Foton Motors Nepal commercial",
        "https://drive.google.com/file/d/1aeqtt4WuKVB51-U7NmDz0IxMOBhm6qxP/view",
    ),
    (
        "Pokhara from the air",
        "https://drive.google.com/file/d/1naF8f4dqjvLjnDLRxt3_W0-MZjlGImKU/view",
    ),
]


def use_vibeshots_details() -> int:
    """
    Give the demo studio (Vibeshots Nepal) its real films, gear, crew and
    Instagram from the studio's quotation (D-048).

    Safe to run again: films already added are skipped.

    Returns:
        How many films were added.
    """
    profile = CreatorProfile.objects.filter(user__email=f"frames@{DEMO_DOMAIN}").first()
    if profile is None:
        return 0
    profile.gear = (
        "Sony a7 IV x2, Sony 24-70mm x2, 85mm, DJI Mavic Air 2S drone, DJI Osmo, "
        "lights and microphones"
    )
    profile.instagram_url = "https://www.instagram.com/vibeshotsnepal"
    profile.offers_video = True
    profile.save()
    for name, role, link in [
        ("Roshan Thapa", "cinematographer", "https://www.instagram.com/tantan_solti"),
        ("Naveen Subedi", "photographer", "https://www.instagram.com/naveensubedii"),
    ]:
        StudioMember.objects.get_or_create(
            studio=profile,
            name=name,
            defaults={"role": role, "link": link, "status": "listed"},
        )
    album, _ = Album.objects.get_or_create(
        creator=profile,
        title="Films",
        defaults={"description": "Travel, temple, commercial and drone films."},
    )
    added = 0
    # Added last-first, so the featured films are the newest and lead the
    # home page "Watch the work" section.
    for title, url in reversed(VIBESHOTS_FILMS):
        if album.videos.filter(url=url).exists():
            continue
        album.videos.create(url=url, embed_url=video_embed_url(url), title=title)
        added += 1
    if not Package.objects.filter(creator=profile, title__startswith="Trek").exists():
        Package.objects.create(
            creator=profile,
            title="Trek and travel film crew",
            description=(
                "Per crew member per day: cinematography, drone and stills on the "
                "trail. Travel, lodging and food covered by the client."
            ),
            category=Category.objects.filter(slug="travel-and-landscape").first(),
            price_npr=5000,
            rate_type="day",
        )
    return added


def add_content_portfolios() -> int:
    """
    Give the demo influencer and editor portfolio photos (D-045).

    Since D-045 a profile without any work is hidden, so the demo needs
    some. Safe to run again: creators who already have work are skipped.

    Returns:
        How many creators got a portfolio.
    """
    added = 0
    for email, title, palette in [
        (
            f"asha@{DEMO_DOMAIN}",
            "Café and food reels",
            [(255, 183, 77), (229, 115, 115), (93, 64, 55)],
        ),
        (
            f"bimal@{DEMO_DOMAIN}",
            "Edited stills",
            [(129, 212, 250), (92, 107, 192), (38, 50, 56)],
        ),
    ]:
        profile = CreatorProfile.objects.filter(user__email=email).first()
        if profile is None or Photo.objects.filter(album__creator=profile).exists():
            continue
        album = Album.objects.create(creator=profile, title=title)
        for number in range(4):
            upload = draw_scene(
                900 + added * 10 + number, palette, portrait=number == 3
            )
            Photo.objects.create(album=album, **compress_portfolio_image(upload))
        added += 1
    return added


def add_content_demo() -> bool:
    """
    Add a content creator, an editor and a sample project (D-043, D-044).

    Safe to run on existing demo data: it does nothing if the demo
    influencer already exists.

    Returns:
        True if anything was added.
    """
    from bookings.models import Booking
    from projects.models import Project, ProjectMessage

    if User.objects.filter(email=f"asha@{DEMO_DOMAIN}").exists():
        return False
    social = Category.objects.filter(slug="social-media-content").first()

    def person(first, last, **profile_fields):
        user = User.objects.create_user(
            f"{first.lower()}@{DEMO_DOMAIN}",
            DEMO_PASSWORD,
            first_name=first,
            last_name=last,
            role=User.Role.CREATOR,
        )
        return CreatorProfile.objects.create(user=user, **profile_fields)

    asha = person(
        "Asha",
        "Gurung",
        bio=(
            "Food and lifestyle creator from Kathmandu. I plan, shoot and post "
            "short reels for cafés, hotels and local brands, and share them with "
            "my followers."
        ),
        district="Kathmandu",
        city="Jhamsikhel",
        languages=["nepali", "english"],
        offers_photo=False,
        offers_video=True,
        offers_content=True,
        instagram_url="https://www.instagram.com/asha.eats.ktm",
        tiktok_url="https://www.tiktok.com/@asha.eats.ktm",
        followers=48000,
        is_verified=True,
        account_public=True,  # D-073
    )
    bimal = person(
        "Bimal",
        "Thapa",
        bio=(
            "Video and photo editor. Colour grading, reels cut to music, "
            "subtitles in Nepali and English. Usual turnaround 3 days."
        ),
        district="Lalitpur",
        city="Pulchowk",
        languages=["nepali", "english"],
        offers_photo=False,
        offers_editing=True,
        gear="DaVinci Resolve Studio, Lightroom, calibrated display",
    )
    if social:
        asha.specialisations.add(social)
    asha.specialisations.add(*Category.objects.filter(slug__in=["product", "event"]))
    bimal.specialisations.add(
        *Category.objects.filter(slug__in=["music-video", "wedding"])
    )
    Package.objects.create(
        creator=asha,
        title="Reel + post for your business",
        description="Visit, shoot and post one 30-second reel and 3 stories",
        category=social,
        price_npr=15000,
        rate_type="package",
    )
    Package.objects.create(
        creator=bimal,
        title="Reel edit",
        description="Cut, colour and subtitles for one reel up to 60 seconds",
        price_npr=4000,
        rate_type="package",
    )

    owner = User.objects.filter(email=f"sita@{DEMO_DOMAIN}").first()
    videographer = CreatorProfile.objects.filter(
        user__email=f"rohan@{DEMO_DOMAIN}"
    ).first()
    if owner is None:
        return True
    day = timezone.localdate() + timedelta(days=21)
    project = Project.objects.create(
        owner=owner,
        title="Café launch reel",
        brief=(
            "We open our second café in Jhamsikhel. We want a 30-second reel "
            "posted on launch day, plus 20 edited photos of the food and space."
        ),
        shoot_date=day,
        district="Lalitpur",
        location="Jhamsikhel",
        budget_npr=40000,
    )
    hires = [(asha, "content", 15000, Booking.Status.CONFIRMED)]
    if videographer:
        hires.append((videographer, "videographer", 20000, Booking.Status.CONFIRMED))
    hires.append((bimal, "editor", 4000, Booking.Status.REQUESTED))
    for profile, role, price, status in hires:
        Booking.objects.create(
            client=owner,
            creator=profile,
            project=project,
            project_role=role,
            event_date=day,
            event_district="Lalitpur",
            event_location="Jhamsikhel",
            offered_price_npr=price,
            agreed_price_npr=price if status == Booking.Status.CONFIRMED else None,
            status=status,
            confirmed_at=timezone.now() if status == Booking.Status.CONFIRMED else None,
        )
    for sender, body in [
        (owner, "Namaste all! Thanks for joining. Launch is on the date above."),
        (asha.user, "Excited! I'll post the reel at 6 pm, our best time."),
        (owner, "Perfect. Can we start the shoot at 3 pm for the light?"),
    ]:
        ProjectMessage.objects.create(project=project, sender=sender, body=body)
    return True


class Command(BaseCommand):
    """Seeds demo accounts and content; see the module docstring."""

    help = "Create demo users, creators, portfolios, bookings and reviews."

    def add_arguments(self, parser):
        """`--reset` removes existing demo data first."""
        parser.add_argument(
            "--reset", action="store_true", help="Delete existing demo data first."
        )
        parser.add_argument(
            "--real-photos",
            action="store_true",
            help="Only swap demo portfolios for the real photos in photos/.",
        )
        parser.add_argument(
            "--content",
            action="store_true",
            help="Only add the demo influencer, editor and project.",
        )
        parser.add_argument(
            "--influencers",
            action="store_true",
            help="Only add the demo influencers (then run --real-photos).",
        )
        parser.add_argument(
            "--avatars",
            action="store_true",
            help="Only add pictures to existing demo accounts that have none.",
        )

    def handle(self, *args, **options):
        """Create everything in one transaction, so a failure leaves no half data."""
        demo_users = User.objects.filter(email__endswith=f"@{DEMO_DOMAIN}")
        if options["real_photos"]:
            # Leaves all other demo data alone (D-048, D-058).
            self.stdout.write(
                f"Added {use_real_photos()} real photos and "
                f"{use_vibeshots_details()} Vibeshots films; removed "
                f"{remove_drawn_avatars()} drawn pictures."
            )
            return
        if options["content"]:
            # Leaves all other demo data alone (D-043, D-044).
            added = add_content_demo()
            portfolios = add_content_portfolios()
            self.stdout.write(
                f"Content demo: {'added' if added else 'already there'}; "
                f"portfolios added for {portfolios} creator(s)."
            )
            return
        if options["influencers"]:
            # Leaves all other demo data alone (D-072).
            self.stdout.write(
                f"Added {add_influencer_demo()} demo influencers. Run with "
                "--real-photos to give them their albums."
            )
            return
        if options["avatars"]:
            # Leaves all other demo data alone (D-041).
            self.stdout.write(f"Added {add_demo_avatars()} demo pictures.")
            return
        if options["reset"]:
            self._reset(demo_users)
        elif demo_users.exists():
            self.stdout.write("Demo data already exists. Use --reset to recreate it.")
            return
        with transaction.atomic():
            self._seed()
            add_content_demo()
            add_content_portfolios()
            add_influencer_demo()
            # Real photos replace the drawn ones when photos/ is mounted;
            # otherwise (CI) drawn photos and pictures keep the demo usable.
            if use_real_photos():
                remove_drawn_avatars()
            else:
                add_demo_avatars()
            use_vibeshots_details()
        self.stdout.write(
            self.style.SUCCESS(
                f"Demo data created. Log in with any @{DEMO_DOMAIN} account "
                "(see README, 'Demo accounts')."
            )
        )

    def _reset(self, demo_users) -> None:
        """Delete demo data in dependency order (bookings protect users)."""
        Review.objects.filter(client__in=demo_users).delete()
        Booking.objects.filter(client__in=demo_users).delete()
        for photo in Photo.objects.filter(album__creator__user__in=demo_users):
            photo.delete()  # Also removes the files from disk.
        demo_users.delete()
        self.stdout.write("Old demo data removed.")

    def _user(self, first: str, last: str, role: str) -> User:
        """Create one demo account."""
        return User.objects.create_user(
            f"{first.lower()}@{DEMO_DOMAIN}",
            DEMO_PASSWORD,
            first_name=first,
            last_name=last,
            role=role,
        )

    def _seed(self) -> None:
        """Build the whole demo world."""
        User.objects.create_superuser(
            f"admin@{DEMO_DOMAIN}", DEMO_PASSWORD, first_name="Admin"
        )
        clients = [self._user(first, last, User.Role.CLIENT) for first, last in CLIENTS]
        profiles = {}
        seed = 1
        for index, data in enumerate(CREATORS):
            user = self._user(data["first"], data["last"], User.Role.CREATOR)
            profile = CreatorProfile.objects.create(
                user=user,
                bio=data["bio"],
                district=data["district"],
                city=data["city"],
                gear=data["gear"],
                languages=data["languages"],
                offers_photo=True,
                offers_video=data["video"],
                is_verified=data["verified"],
            )
            profile.specialisations.set(
                Category.objects.filter(slug__in=data["categories"])
            )
            for title, category, price, rate, description in data["packages"]:
                Package.objects.create(
                    creator=profile,
                    title=title,
                    description=description,
                    category=Category.objects.get(slug=category),
                    price_npr=price,
                    rate_type=rate,
                )
            for album_title, category, photo_count in data["albums"]:
                album = Album.objects.create(
                    creator=profile,
                    title=album_title,
                    category=Category.objects.get(slug=category),
                )
                for number in range(photo_count):
                    upload = draw_scene(seed, data["palette"], portrait=number % 3 == 2)
                    Photo.objects.create(
                        album=album, **compress_portfolio_image(upload)
                    )
                    seed += 1
                if data["video"] and index < len(SAMPLE_VIDEOS):
                    url = SAMPLE_VIDEOS[index]
                    Video.objects.create(
                        album=album,
                        url=url,
                        embed_url=video_embed_url(url),
                        title="Sample showreel",
                    )
            profiles[data["first"]] = profile
            self.stdout.write(f"  creator {user.email}")

        self._bookings(clients, profiles)
        self._studio_demo(clients, profiles)

    def _studio_demo(self, clients: list[User], profiles: dict) -> None:
        """
        A photo studio with a team, a client job, a hired freelancer,
        payment records and deliverables (D-025, D-026).
        """
        sita, bikash, anjali = clients
        today = timezone.localdate()
        now = timezone.now()
        owner = self._user("Frames", "Owner", User.Role.CREATOR)
        studio = CreatorProfile.objects.create(
            user=owner,
            kind=CreatorProfile.Kind.STUDIO,
            business_name="Himalayan Frames Studio",
            bio=(
                "Wedding and event studio in Lalitpur since 2015. Our team of "
                "photographers, cinematographers and editors covers ceremonies "
                "across the Kathmandu Valley, from mehendi to reception."
            ),
            district="Lalitpur",
            city="Jhamsikhel",
            gear="4 full-frame camera bodies, cinema rig, 2 drones, studio lights",
            languages=["nepali", "english", "newari", "hindi"],
            offers_photo=True,
            offers_video=True,
            is_verified=True,
            website="https://example.com/himalayan-frames",
        )
        studio.specialisations.set(
            Category.objects.filter(slug__in=["wedding", "event", "corporate"])
        )
        main = Package.objects.create(
            creator=studio,
            title="Wedding team (2 photo + 1 film)",
            description="Two photographers and one cinematographer, 2 days, album and film",
            category=Category.objects.get(slug="wedding"),
            price_npr=180000,
            rate_type="package",
        )
        Package.objects.create(
            creator=studio,
            title="Corporate event",
            description="One photographer and one videographer, 8 hours",
            category=Category.objects.get(slug="corporate"),
            price_npr=55000,
            rate_type="day",
        )
        album = Album.objects.create(
            creator=studio,
            title="Studio weddings",
            category=Category.objects.get(slug="wedding"),
        )
        for number in range(6):
            upload = draw_scene(
                900 + number,
                [(250, 214, 165), (214, 140, 69), (60, 47, 47)],
                number % 3 == 2,
            )
            Photo.objects.create(album=album, **compress_portfolio_image(upload))

        # Team: Pema confirmed, Rohan still invited, one person not on PhotoSathi.
        StudioMember.objects.create(
            studio=studio,
            creator=profiles["Pema"],
            role="cinematographer",
            status="active",
        )
        StudioMember.objects.create(
            studio=studio,
            creator=profiles["Rohan"],
            role="photographer",
            status="invited",
        )
        StudioMember.objects.create(
            studio=studio,
            name="Sabin Lama",
            role="editor",
            link="https://example.com/sabin-lama",
            status="listed",
        )

        # A client job (confirmed) with an advance paid and deliverables.
        job = Booking.objects.create(
            client=sita,
            creator=studio,
            package=main,
            event_date=today + timedelta(days=25),
            event_district="Lalitpur",
            event_location="Hotel Himalaya, Kupondole",
            details="Two-day wedding, about 300 guests.",
            offered_price_npr=180000,
            agreed_price_npr=180000,
            status=Booking.Status.CONFIRMED,
            confirmed_at=now,
        )
        Payment.objects.create(
            booking=job,
            amount_npr=50000,
            method="esewa",
            paid_on=today - timedelta(days=3),
            note="Advance",
            recorded_by=sita,
            confirmed_at=now,
        )
        Payment.objects.create(
            booking=job,
            amount_npr=20000,
            method="cash",
            paid_on=today,
            note="Second instalment",
            recorded_by=sita,
        )
        # The studio hires Kabita as a freelance videographer for this job.
        crew = Booking.objects.create(
            client=owner,
            creator=profiles["Kabita"],
            for_booking=job,
            event_date=job.event_date,
            event_district="Lalitpur",
            event_location=job.event_location,
            details="Second videographer for the reception day.",
            offered_price_npr=15000,
            agreed_price_npr=15000,
            status=Booking.Status.CONFIRMED,
            confirmed_at=now,
        )
        Payment.objects.create(
            booking=crew,
            amount_npr=5000,
            method="khalti",
            paid_on=today,
            note="Advance to freelancer",
            recorded_by=owner,
        )
        for title, days, status, assigned in [
            ("Pre-wedding teaser (60 s)", 10, "approved", None),
            ("400 edited photos", 35, "todo", None),
            ("Reception highlight film", 40, "todo", crew),
            ("Printed album (40 pages)", 60, "todo", None),
        ]:
            Deliverable.objects.create(
                booking=job,
                title=title,
                due_date=today + timedelta(days=days),
                status=status,
                assigned_to=assigned,
            )

        # A completed past job, so clients can see studio reviews.
        past = Booking.objects.create(
            client=anjali,
            creator=studio,
            package=main,
            event_date=today - timedelta(days=90),
            event_district="Kathmandu",
            event_location="Soaltee Hotel",
            offered_price_npr=180000,
            agreed_price_npr=170000,
            status=Booking.Status.COMPLETED,
            confirmed_at=now,
            delivered_at=now,
            completed_at=now,
            delivery_link="https://drive.google.com/drive/folders/demo-studio",
        )
        Payment.objects.create(
            booking=past,
            amount_npr=170000,
            method="bank",
            paid_on=today - timedelta(days=60),
            recorded_by=anjali,
            confirmed_at=now,
        )
        Review.objects.create(
            booking=past,
            creator=studio,
            client=anjali,
            rating=5,
            comment="The studio sent three people and we never had to worry. Film and album both arrived on the promised dates.",
        )
        self.stdout.write(f"  studio {owner.email}")

    def _bookings(self, clients: list[User], profiles: dict) -> None:
        """Bookings in every status, reviews, chats and one open report."""
        sita, bikash, anjali = clients
        today = timezone.localdate()
        now = timezone.now()

        def book(client, creator_name, days, status, review=None, **extra):
            profile = profiles[creator_name]
            # The first package listed in CREATORS is each creator's main one.
            package = profile.packages.order_by("id").first()
            booking = Booking.objects.create(
                client=client,
                creator=profile,
                package=package,
                event_date=today + timedelta(days=days),
                event_district=profile.district,
                event_location=extra.pop("location", f"{profile.city} venue"),
                details=extra.pop("details", ""),
                offered_price_npr=package.price_npr,
                status=status,
                **extra,
            )
            if status in (
                Booking.Status.CONFIRMED,
                Booking.Status.DELIVERED,
                Booking.Status.COMPLETED,
            ):
                booking.agreed_price_npr = booking.agreed_price_npr or package.price_npr
                booking.confirmed_at = now
            if status in (Booking.Status.DELIVERED, Booking.Status.COMPLETED):
                booking.delivery_link = (
                    "https://drive.google.com/drive/folders/demo-gallery"
                )
                booking.delivery_note = "All edited photos in full resolution."
                booking.delivered_at = now
            if status == Booking.Status.COMPLETED:
                booking.completed_at = now
            booking.save()
            if review:
                rating, comment = review
                Review.objects.create(
                    booking=booking,
                    creator=profile,
                    client=client,
                    rating=rating,
                    comment=comment,
                )
            return booking

        done = Booking.Status.COMPLETED
        book(
            sita,
            "Aarav",
            -60,
            done,
            (
                5,
                "Aarav captured every ritual of our wedding without getting in the way. Gallery arrived in two weeks.",
            ),
        )
        book(
            bikash,
            "Aarav",
            -120,
            done,
            (
                4,
                "Lovely photos and very professional. Delivery took a bit longer than promised, but worth it.",
            ),
        )
        book(
            sita,
            "Pema",
            -30,
            done,
            (
                5,
                "The Sarangkot sunrise shoot was magical. Pema planned the light perfectly and the drone shots are stunning.",
            ),
        )
        book(
            anjali,
            "Rohan",
            -45,
            done,
            (
                4,
                "Great wedding film with Maithili songs we chose. Audio in one part was a little low.",
            ),
        )
        book(
            anjali,
            "Suman",
            -20,
            done,
            (
                5,
                "Our cafe menu photos look amazing. Suman was quick, organised and the retouching is clean.",
            ),
        )
        book(
            sita,
            "Nisha",
            21,
            Booking.Status.REQUESTED,
            details="Pasni for our son, about 40 guests.",
            location="Home in Jawalakhel",
        )
        book(
            bikash,
            "Pema",
            35,
            Booking.Status.COUNTERED,
            counter_price_npr=45000,
            counter_note="Sunrise needs a 4am start and a second shooter, so the price is a little higher.",
        )
        book(
            anjali, "Aarav", -2, Booking.Status.CONFIRMED, details="Engagement at home."
        )
        book(
            bikash,
            "Suman",
            -5,
            Booking.Status.DELIVERED,
            location="Office in Durbarmarg",
        )
        book(
            bikash,
            "Kabita",
            50,
            Booking.Status.REQUESTED,
            details="Daughter's 10th birthday.",
        )

        conversation = Conversation.objects.create(
            client=sita, creator=profiles["Aarav"].user
        )
        for sender, body in [
            (sita, "Namaste! Are you free on 12 Mangsir for a wedding in Kathmandu?"),
            (
                profiles["Aarav"].user,
                "Namaste Sita! Yes, that date is open. Is it a full-day ceremony?",
            ),
            (sita, "Yes, from the morning puja to the evening reception."),
            (
                profiles["Aarav"].user,
                "Then the full-day package fits. Send a booking request when you're ready.",
            ),
        ]:
            Message.objects.create(
                conversation=conversation, sender=sender, body=body, is_read=True
            )
        conversation = Conversation.objects.create(
            client=bikash, creator=profiles["Pema"].user
        )
        Message.objects.create(
            conversation=conversation,
            sender=bikash,
            body="Hi Pema, I sent a booking request for a pre-wedding shoot. Can we discuss the time?",
        )

        Report.objects.create(
            reporter=anjali,
            creator=profiles["Kabita"],
            reason=Report.Reason.OTHER,
            details="Demo report: profile photo looks like a stock image.",
        )
