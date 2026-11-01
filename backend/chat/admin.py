"""
Django admin for chat. Read-only: admins look at a thread only when a
harassment or scam report needs checking.
"""

from django.contrib import admin

from .models import Block, Conversation, Message


class MessageInline(admin.TabularInline):
    """Messages inside their conversation page, read-only."""

    model = Message
    extra = 0
    can_delete = False
    readonly_fields = ["sender", "body", "is_read", "created_at"]


@admin.register(Conversation)
class ConversationAdmin(admin.ModelAdmin):
    """List of conversations with their messages inline."""

    list_display = ["id", "client", "creator", "updated_at"]
    search_fields = ["client__email", "creator__email"]
    readonly_fields = ["client", "creator", "created_at", "updated_at"]
    inlines = [MessageInline]


@admin.register(Block)
class BlockAdmin(admin.ModelAdmin):
    """Who blocked whom (D-059), to spot harassment alongside reports."""

    list_display = ["blocker", "blocked", "created_at"]
    search_fields = ["blocker__email", "blocked__email"]
    readonly_fields = ["blocker", "blocked", "created_at"]
