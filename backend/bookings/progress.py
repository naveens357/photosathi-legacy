"""
Rules for payment records and deliverables on a booking (D-026).

Kept next to the booking state machine (services.py) but in its own
module: services.py decides *whether* a booking goes ahead; this module
tracks *how the work and money are going* once it has.

PhotoSathi moves no money (D-010). Payments here are shared records, like
a receipt book both sides can see: one side records, the other confirms.
"""

from datetime import date, timedelta

from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from config.limits import MAX_DAYS_BACK, MAX_NPR
from notifications import events

from .models import Booking, Deliverable, Payment
from .services import CLIENT, CREATOR, role_in_booking

Status = Booking.Status
DeliverableStatus = Deliverable.Status

# Money can be recorded once a price is agreed.
MONEY_STATUSES = frozenset({Status.CONFIRMED, Status.DELIVERED, Status.COMPLETED})
# Deliverables can change while the work is under way.
WORK_STATUSES = frozenset({Status.CONFIRMED, Status.DELIVERED})


# ---------------------------------------------------------------------------
# Payments
# ---------------------------------------------------------------------------


def payment_totals(booking: Booking) -> dict:
    """
    Money summary for one booking.

    Returns:
        {"agreed", "paid", "confirmed", "balance"}: the agreed price, all
        recorded payments, the part the other side has confirmed, and what
        is left to pay (None while no price is agreed).
    """
    payments = list(booking.payments.all())
    paid = sum(payment.amount_npr for payment in payments)
    confirmed = sum(p.amount_npr for p in payments if p.confirmed_at is not None)
    agreed = booking.agreed_price_npr
    return {
        "agreed": agreed,
        "paid": paid,
        "confirmed": confirmed,
        "balance": None if agreed is None else agreed - paid,
    }


def record_payment(booking: Booking, user, data: dict) -> Payment:
    """
    Record a payment made on a booking.

    Args:
        booking: the booking it was paid for.
        user: the hirer or creator recording it.
        data: `amount_npr`, `method`, `paid_on` (YYYY-MM-DD), optional `note`.

    Returns:
        The saved, not-yet-confirmed Payment.

    Raises:
        PermissionDenied: the user isn't part of the booking.
        ValidationError: booking not confirmed yet, bad input, or the
            total would go over the agreed price.
    """
    if role_in_booking(booking, user) is None:
        raise PermissionDenied("You can't record payments on this booking.")
    if booking.status not in MONEY_STATUSES:
        raise ValidationError(
            {"status": "Payments can be recorded once the booking is confirmed."}
        )

    errors = {}
    try:
        amount = int(data.get("amount_npr"))
    except (TypeError, ValueError):
        amount = 0
    if amount < 1:
        errors["amount_npr"] = "Enter the amount in whole NPR."
    elif amount > MAX_NPR:  # D-050.
        errors["amount_npr"] = f"Amounts can't be over NPR {MAX_NPR:,}."
    method = data.get("method")
    if method not in Payment.Method.values:
        errors["method"] = "Choose how it was paid."
    paid_on = None
    try:
        paid_on = date.fromisoformat(str(data.get("paid_on")))
        if paid_on > timezone.localdate():
            errors["paid_on"] = "The payment date can't be in the future."
        elif paid_on < timezone.localdate() - timedelta(days=MAX_DAYS_BACK):
            errors["paid_on"] = "That date is too long ago. Check the year."
    except ValueError:
        errors["paid_on"] = "Enter the date it was paid."
    if errors:
        raise ValidationError(errors)

    balance = payment_totals(booking)["balance"]
    if balance is not None and amount > balance:
        raise ValidationError(
            {
                "amount_npr": (
                    f"That's more than the NPR {balance:,} left of the agreed price."
                )
            }
        )
    payment = Payment.objects.create(
        booking=booking,
        amount_npr=amount,
        method=method,
        paid_on=paid_on,
        note=str(data.get("note", ""))[:200],
        recorded_by=user,
    )
    events.payment_recorded(payment)  # D-060: the other side confirms it.
    return payment


def confirm_payment(payment: Payment, user) -> Payment:
    """
    The other side confirms a recorded payment is correct.

    Raises:
        PermissionDenied: not part of the booking.
        ValidationError: confirming your own record, or already confirmed.
    """
    if role_in_booking(payment.booking, user) is None:
        raise PermissionDenied("You can't confirm payments on this booking.")
    # Trust: a record only counts as agreed when the *other* side confirms.
    if payment.recorded_by_id == user.pk:
        raise ValidationError("The other person confirms the payments you record.")
    if payment.confirmed_at is not None:
        raise ValidationError("This payment is already confirmed.")
    payment.confirmed_at = timezone.now()
    payment.save(update_fields=["confirmed_at"])
    events.payment_confirmed(payment, user)  # D-060
    return payment


def delete_payment(payment: Payment, user) -> None:
    """
    Remove a mistaken record.

    Raises:
        ValidationError: not your record, or already confirmed (confirmed
            records are part of both sides' history).
    """
    if payment.recorded_by_id != user.pk:
        raise ValidationError("Only the person who recorded a payment can remove it.")
    if payment.confirmed_at is not None:
        raise ValidationError("Confirmed payments can't be removed.")
    payment.delete()


# ---------------------------------------------------------------------------
# Deliverables
# ---------------------------------------------------------------------------

# Who may move a deliverable from which status to which. The creator does
# the work; the hirer approves it or asks for changes (playbook §8).
DELIVERABLE_MOVES = {
    CREATOR: {
        DeliverableStatus.TODO: {DeliverableStatus.IN_PROGRESS},
        DeliverableStatus.IN_PROGRESS: {
            DeliverableStatus.TODO,
            DeliverableStatus.IN_REVIEW,
        },
        DeliverableStatus.CHANGES: {
            DeliverableStatus.IN_PROGRESS,
            DeliverableStatus.IN_REVIEW,
        },
    },
    CLIENT: {
        DeliverableStatus.IN_REVIEW: {
            DeliverableStatus.APPROVED,
            DeliverableStatus.CHANGES,
        },
    },
}


def allowed_moves(deliverable: Deliverable, user) -> list[str]:
    """Statuses `user` may move this deliverable to right now."""
    role = role_in_booking(deliverable.booking, user)
    if role is None or deliverable.booking.status not in WORK_STATUSES:
        return []
    return sorted(DELIVERABLE_MOVES.get(role, {}).get(deliverable.status, set()))


def require_provider(booking: Booking, user) -> None:
    """
    Check `user` may add, edit or remove deliverables on `booking`.

    Raises:
        PermissionDenied: not the booking's creator.
        ValidationError: the booking isn't confirmed or delivered.
    """
    if role_in_booking(booking, user) != CREATOR:
        raise PermissionDenied(
            "Only the creator of this booking manages its deliverables."
        )
    if booking.status not in WORK_STATUSES:
        raise ValidationError(
            {"status": "Deliverables can be changed while the booking is confirmed."}
        )


def validate_assignment(booking: Booking, crew_booking: Booking | None) -> None:
    """
    Check a deliverable is assigned to one of this job's own crew bookings.

    Raises:
        ValidationError: not crew for this job, or declined/cancelled.
    """
    if crew_booking is None:
        return
    if crew_booking.for_booking_id != booking.pk or crew_booking.status in (
        Status.DECLINED,
        Status.CANCELLED,
    ):
        raise ValidationError(
            {"assigned_to": "Assign it to a freelancer hired for this job."}
        )


def move_deliverable(
    deliverable: Deliverable, user, status: str, feedback: str = ""
) -> Deliverable:
    """
    Move a deliverable to a new status, following DELIVERABLE_MOVES.

    Args:
        feedback: required when the hirer asks for changes.

    Raises:
        ValidationError: the move isn't allowed for this user right now,
            or changes were requested without saying what to change.
    """
    if status not in allowed_moves(deliverable, user):
        raise ValidationError(
            {"status": "You can't move this deliverable to that status."}
        )
    if status == DeliverableStatus.CHANGES and not feedback.strip():
        raise ValidationError({"feedback": "Say what needs to change."})
    deliverable.status = status
    if status == DeliverableStatus.CHANGES:
        deliverable.feedback = feedback.strip()[:500]
    deliverable.save(update_fields=["status", "feedback", "updated_at"])
    events.deliverable_moved(deliverable, user)  # D-060
    return deliverable
