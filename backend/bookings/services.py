"""
The booking state machine: who may move a booking to which status (D-018).

All status changes go through `perform_action`, so the rules exist in one
place and both the web and mobile apps get exactly the same behaviour
(Guardrail 3).
"""

from dataclasses import dataclass
from urllib.parse import urlparse

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from config.limits import check_npr
from notifications import events

from .availability import check_all_available
from .models import Booking

Status = Booking.Status

CLIENT = "client"
CREATOR = "creator"
EITHER = "either"


@dataclass(frozen=True)
class Transition:
    """
    One allowed move in the booking flow.

    Attributes:
        from_statuses: statuses the booking must be in.
        actor: who may do it: the booking's client, its creator, or either.
        to_status: the status after the move.
        label: button text shown by the front ends.
    """

    from_statuses: frozenset
    actor: str
    to_status: str
    label: str


TRANSITIONS: dict[str, Transition] = {
    "accept": Transition(
        frozenset({Status.REQUESTED}), CREATOR, Status.CONFIRMED, "Accept"
    ),
    "decline": Transition(
        frozenset({Status.REQUESTED}), CREATOR, Status.DECLINED, "Decline"
    ),
    "counter": Transition(
        frozenset({Status.REQUESTED}), CREATOR, Status.COUNTERED, "Counter-offer"
    ),
    "accept_counter": Transition(
        frozenset({Status.COUNTERED}), CLIENT, Status.CONFIRMED, "Accept offer"
    ),
    "decline_counter": Transition(
        frozenset({Status.COUNTERED}), CLIENT, Status.DECLINED, "Decline offer"
    ),
    "cancel": Transition(
        frozenset({Status.REQUESTED, Status.COUNTERED, Status.CONFIRMED}),
        EITHER,
        Status.CANCELLED,
        "Cancel booking",
    ),
    "deliver": Transition(
        frozenset({Status.CONFIRMED}), CREATOR, Status.DELIVERED, "Deliver work"
    ),
    "complete": Transition(
        frozenset({Status.DELIVERED}), CLIENT, Status.COMPLETED, "Confirm received"
    ),
}

# D-007: only these cloud services are accepted for delivery links, so a
# client is never sent to a look-alike phishing page.
DELIVERY_HOSTS = (
    "drive.google.com",
    "docs.google.com",
    "dropbox.com",
    "www.dropbox.com",
    "onedrive.live.com",
    "1drv.ms",
)
DELIVERY_HOST_SUFFIXES = (".sharepoint.com",)


def role_in_booking(booking: Booking, user) -> str | None:
    """
    Say how `user` is involved in `booking`.

    Returns:
        "client", "creator", or None if the user is not a party to it.
    """
    if booking.client_id == user.pk:
        return CLIENT
    if booking.creator.user_id == user.pk:
        return CREATOR
    return None


def allowed_actions(booking: Booking, user) -> list[dict]:
    """
    List the actions `user` can take on `booking` right now.

    The front ends draw one button per entry, so they never need their own
    copy of the rules.

    Returns:
        A list of {"action": name, "label": button text}.
    """
    role = role_in_booking(booking, user)
    if role is None:
        return []
    actions = []
    for name, transition in TRANSITIONS.items():
        if booking.status in transition.from_statuses and transition.actor in (
            role,
            EITHER,
        ):
            # Don't offer a button that perform_action would refuse.
            if name == "deliver" and booking.last_date > timezone.localdate():
                continue
            if name == "accept" and booking.quote_id:
                continue  # D-063: quotes are answered with a price.
            actions.append({"action": name, "label": transition.label})
    return actions


def validate_delivery_link(link: str) -> str:
    """
    Check a delivery link points to Google Drive, Dropbox or OneDrive (D-007).

    Args:
        link: the URL the creator pasted.

    Returns:
        The trimmed link.

    Raises:
        ValidationError: not https, or not one of the accepted services.
    """
    link = (link or "").strip()
    parsed = urlparse(link)
    host = (parsed.hostname or "").lower()
    if parsed.scheme != "https" or not (
        host in DELIVERY_HOSTS or host.endswith(DELIVERY_HOST_SUFFIXES)
    ):
        raise ValidationError(
            {"delivery_link": "Share an https Google Drive, Dropbox or OneDrive link."}
        )
    return link


def perform_action(booking_id: int, action: str, user, data: dict) -> Booking:
    """
    Apply one booking action, enforcing every rule in D-018.

    Args:
        booking_id: the booking to change.
        action: a key of TRANSITIONS, e.g. "accept".
        user: the signed-in user asking for the change.
        data: extra input: `counter_price_npr` and `counter_note` for
            "counter"; `delivery_link` and `delivery_note` for "deliver".

    Returns:
        The updated booking.

    Raises:
        ValidationError: unknown action, wrong status or missing input.
        PermissionDenied: the user is not allowed to take this action.
    """
    transition = TRANSITIONS.get(action)
    if transition is None:
        raise ValidationError({"action": f"Unknown action '{action}'."})

    # Lock the row so two clicks at once (e.g. accept and cancel) can't both
    # succeed and leave the booking in a mixed-up state. Joining the creator
    # makes Postgres lock their profile row too, so two *different*
    # bookings for one creator are confirmed one at a time and the second
    # sees the first in the calendar check (D-037, D-076).
    with transaction.atomic():
        booking = (
            Booking.objects.select_for_update()
            .select_related("creator")
            .get(pk=booking_id)
        )
        role = role_in_booking(booking, user)
        # SECURITY: only the booking's own client/creator may act, and only
        # in the role the transition names.
        if role is None or transition.actor not in (role, EITHER):
            raise PermissionDenied("You can't do this on this booking.")
        if booking.status not in transition.from_statuses:
            raise ValidationError(
                {"status": f"Not possible while the booking is {booking.status}."}
            )

        if action == "accept" and booking.quote_id:
            # D-063: the client is comparing prices, so a creator answers
            # with their own price (which may equal the budget) instead.
            raise ValidationError(
                {"status": "Send your price for this quote instead of accepting."}
            )

        now = timezone.now()
        if action == "counter":
            price = data.get("counter_price_npr")
            try:
                price = int(price)
            except (TypeError, ValueError):
                price = 0
            if price < 1:
                raise ValidationError(
                    {"counter_price_npr": "Give your price in whole NPR."}
                )
            check_npr(price, "counter_price_npr")  # D-050 cap.
            booking.counter_price_npr = price
            booking.counter_note = str(data.get("counter_note", ""))[:500]
        elif action == "accept":
            # No two confirmed jobs on one day (D-037), on any of its days.
            check_all_available(booking.creator, booking.event_dates, booking.pk)
            booking.agreed_price_npr = booking.offered_price_npr
        elif action == "accept_counter":
            check_all_available(booking.creator, booking.event_dates, booking.pk)
            booking.agreed_price_npr = booking.counter_price_npr
        elif action == "deliver":
            # Work can't be delivered for a shoot that hasn't happened yet.
            if booking.last_date > timezone.localdate():
                raise ValidationError(
                    {"status": "You can deliver once the last shoot day has passed."}
                )
            booking.delivery_link = validate_delivery_link(data.get("delivery_link"))
            booking.delivery_note = str(data.get("delivery_note", ""))[:500]
            booking.delivered_at = now
        elif action == "complete":
            booking.completed_at = now

        if transition.to_status == Status.CONFIRMED:
            booking.confirmed_at = now
        booking.status = transition.to_status
        booking.save()
    events.booking_action(booking, action, user)  # D-060
    if booking.status == Status.CONFIRMED and booking.quote_id:
        close_other_quotes(booking)
    return booking


def close_other_quotes(chosen: Booking) -> None:
    """
    D-063: once the client accepts one creator's price, cancel the other
    open answers to the same quote and tell those creators, so nobody
    keeps the day free for a job that went elsewhere.
    """
    others = Booking.objects.filter(
        quote_id=chosen.quote_id, status__in=(Status.REQUESTED, Status.COUNTERED)
    ).exclude(pk=chosen.pk)
    for booking in others.select_related("creator__user", "client"):
        booking.status = Status.CANCELLED
        booking.save(update_fields=["status", "updated_at"])
        events.quote_went_elsewhere(booking)
