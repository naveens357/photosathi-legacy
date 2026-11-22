"""
The wording of every notification, one function per kind of event (D-060).

Each function is called by the code that makes the change (the booking
state machine, payments, reviews...), after the change is saved. Keeping
the words here means the website and the app show the same text and a
reader finds every notification in one file.
"""

from bookings.models import Booking, Deliverable, Payment

from .models import Notification
from .services import notify, notify_messages

Target = Notification.Target

# Booking action -> (who hears about it, what they read). "{who}" is the
# person who acted. "client" is the hirer, "creator" the hired creator.
BOOKING_ACTIONS = {
    "accept": ("client", "{who} accepted your booking for {date}"),
    "decline": ("client", "{who} declined your booking for {date}"),
    "counter": ("client", "{who} sent a new price for {date}"),
    "accept_counter": ("creator", "{who} accepted your price for {date}"),
    "decline_counter": ("creator", "{who} declined your price for {date}"),
    "deliver": ("client", "{who} delivered the work for {date}"),
    "complete": ("creator", "{who} confirmed they received the work for {date}"),
}


def person_name(user) -> str:
    """
    A studio or creator by their profile name (D-025), anyone else by full
    name or the first part of their email. The same rule as on bookings;
    kept here so the apps that send events can import this module without
    an import loop through bookings.serializers.
    """
    profile = getattr(user, "creator_profile", None) if user.is_creator else None
    if profile is not None:
        return profile.display_name
    if user.business_name:  # D-070
        return user.business_name
    return user.get_full_name() or user.email.split("@")[0]


def _date(booking: Booking) -> str:
    """The shoot date as people say it, e.g. "12 Dec 2026"."""
    days = booking.event_dates or [booking.event_date]
    first = days[0]
    if len(days) == 1:
        return f"{first.day} {first:%b %Y}"
    # D-068: several days read as a span, e.g. "12 Dec 2026 + 2 more days".
    more = len(days) - 1
    return f"{first.day} {first:%b %Y} + {more} more day{'s' if more > 1 else ''}"


def _other_side(booking: Booking, user):
    """The booking's other party: the creator for the client, and back."""
    return booking.creator.user if user.pk == booking.client_id else booking.client


def booking_requested(booking: Booking) -> None:
    """A client or studio asked a creator for a booking."""
    notify(
        booking.creator.user,
        f"New booking request from {person_name(booking.client)} for {_date(booking)}",
        Target.BOOKING,
        booking.pk,
    )


def booking_action(booking: Booking, action: str, actor) -> None:
    """A booking moved on (accepted, countered, delivered...)."""
    if action == "cancel":
        notify(
            _other_side(booking, actor),
            f"{person_name(actor)} cancelled the booking for {_date(booking)}",
            Target.BOOKING,
            booking.pk,
        )
        return
    if action not in BOOKING_ACTIONS:
        return
    side, words = BOOKING_ACTIONS[action]
    recipient = booking.client if side == "client" else booking.creator.user
    who = person_name(actor)
    notify(
        recipient,
        words.format(who=who, date=_date(booking)),
        Target.BOOKING,
        booking.pk,
    )
    if action == "complete":
        # The review prompt the client needs is on the booking itself.
        notify(
            booking.client,
            f"How did it go? Leave a review for {booking.creator.display_name}",
            Target.BOOKING,
            booking.pk,
        )


def payment_recorded(payment: Payment) -> None:
    """One side recorded a payment; the other side should confirm it."""
    booking = payment.booking
    notify(
        _other_side(booking, payment.recorded_by),
        f"{person_name(payment.recorded_by)} recorded a payment of "
        f"NPR {payment.amount_npr:,}. Please confirm it.",
        Target.BOOKING,
        booking.pk,
    )


def payment_confirmed(payment: Payment, confirmer) -> None:
    """The other side agreed a recorded payment was made."""
    notify(
        payment.recorded_by,
        f"{person_name(confirmer)} confirmed your payment of "
        f"NPR {payment.amount_npr:,}",
        Target.BOOKING,
        payment.booking_id,
    )


def deliverable_moved(deliverable: Deliverable, actor) -> None:
    """A deliverable is ready for review, approved, or needs changes."""
    booking = deliverable.booking
    Status = Deliverable.Status
    words = {
        Status.IN_REVIEW: "{who} says “{title}” is ready for your review",
        Status.APPROVED: "{who} approved “{title}”",
        Status.CHANGES: "{who} asked for changes to “{title}”",
    }.get(deliverable.status)
    if words is None:
        return  # "To do" and "In progress" are the creator's own planning.
    notify(
        _other_side(booking, actor),
        words.format(who=person_name(actor), title=deliverable.title),
        Target.BOOKING,
        booking.pk,
    )


def review_received(review) -> None:
    """A client reviewed a creator."""
    notify(
        review.creator.user,
        f"{person_name(review.client)} left you a {review.rating}-star review",
        Target.REVIEWS,
        review.creator_id,
    )


def studio_invited(member) -> None:
    """A studio invited a creator onto its team (D-025)."""
    if member.creator is None:
        return  # A listed person without an account.
    notify(
        member.creator.user,
        f"{member.studio.display_name} invited you to join their team",
        Target.INVITATION,
        member.pk,
    )


def studio_answered(member, accepted: bool) -> None:
    """The invited creator accepted or declined."""
    verb = "joined your team" if accepted else "declined your team invitation"
    notify(
        member.studio.user,
        f"{member.creator.display_name} {verb}",
        Target.TEAM,
        member.pk,
    )


def chat_message(conversation, sender) -> None:
    """A one-to-one chat message, merged per conversation while unread."""
    notify_messages(
        conversation.other_party(sender),
        person_name(sender),
        Target.CONVERSATION,
        conversation.pk,
    )


def project_message(project, sender, members) -> None:
    """A project group-chat message, for every other team member."""
    for member in members:
        if member.pk != sender.pk:
            notify_messages(member, person_name(sender), Target.PROJECT, project.pk)


def review_replied(review) -> None:
    """The creator answered a client's review (D-062)."""
    notify(
        review.client,
        f"{review.creator.display_name} replied to your review",
        Target.REVIEWS,
        review.creator_id,
    )


def shoot_tomorrow(booking: Booking) -> None:
    """Reminder to both sides the day before a confirmed shoot (D-062)."""
    place = booking.event_location or booking.event_district
    for user, other in (
        (booking.client, booking.creator.display_name),
        (booking.creator.user, person_name(booking.client)),
    ):
        notify(
            user,
            f"Reminder: shoot with {other} tomorrow, {place}",
            Target.BOOKING,
            booking.pk,
        )


def delivery_overdue(booking: Booking, days: int) -> None:
    """Nudge the creator when work is late, and tell the client (D-062)."""
    notify(
        booking.creator.user,
        f"Delivery for {person_name(booking.client)} is {days} days past the "
        "shoot. Share the files or message them about timing.",
        Target.BOOKING,
        booking.pk,
    )


def quote_went_elsewhere(booking: Booking) -> None:
    """The client of a quote request chose another creator (D-063)."""
    notify(
        booking.creator.user,
        f"{person_name(booking.client)} chose another creator for {_date(booking)}. "
        "Thanks for sending your price.",
        Target.BOOKING,
        booking.pk,
    )


def review_request(booking: Booking) -> None:
    """D-079: a client whose booking was completed hasn't reviewed it yet."""
    notify(
        booking.client,
        f"How was your shoot with {booking.creator.display_name}? "
        "Leave a review to help others choose",
        Target.BOOKING,
        booking.pk,
    )


def followup_due(user, task) -> None:
    """D-079: an automatic follow-up was added to the owner's tasks."""
    notify(user, f"Follow-up: {task.title}", Target.FOLLOWUP, task.pk)
