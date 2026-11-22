"""Admin for the business manager (D-078): read-mostly, for support."""

from django.contrib import admin

from .models import (
    Assignment,
    Client,
    Document,
    FollowUpSettings,
    Job,
    MemberPay,
    StockItem,
    StockMovement,
    Task,
    Transaction,
)


@admin.register(Job)
class JobAdmin(admin.ModelAdmin):
    """Jobs by owner and status."""

    list_display = ["title", "owner", "status", "price_npr", "created_at"]
    list_filter = ["status"]
    search_fields = ["title", "client_name", "owner__business_name"]
    raw_id_fields = ["owner", "booking"]


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    """Tasks by status."""

    list_display = ["title", "owner", "kind", "status", "due_date"]
    list_filter = ["kind", "status"]
    raw_id_fields = ["owner", "job", "assignee"]


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):
    """Money lines."""

    list_display = ["date", "owner", "kind", "category", "amount_npr"]
    list_filter = ["kind", "category"]
    raw_id_fields = ["owner", "job", "member", "created_by"]


@admin.register(StockItem)
class StockItemAdmin(admin.ModelAdmin):
    """Stock levels."""

    list_display = ["name", "owner", "category", "quantity", "low_at"]
    raw_id_fields = ["owner"]


admin.site.register(
    [Assignment, MemberPay, StockMovement, Client, Document, FollowUpSettings]
)
