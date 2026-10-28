"""
Data migration: add the starting set of shoot categories.

Why: creators need categories to pick from on day one. Admins can rename,
hide or add categories afterwards in the Django admin (D-015).
"""

from django.db import migrations
from django.utils.text import slugify

STARTING_CATEGORIES = [
    "Wedding",
    "Pre-wedding",
    "Engagement",
    "Bratabandha",
    "Pasni",
    "Birthday",
    "Portrait",
    "Event",
    "Corporate",
    "Product",
    "Fashion",
    "Real Estate",
    "Travel and Landscape",
    "Music Video",
]


def add_categories(apps, schema_editor):
    """Create each starting category unless one with that slug exists."""
    Category = apps.get_model("creators", "Category")
    for name in STARTING_CATEGORIES:
        Category.objects.get_or_create(slug=slugify(name), defaults={"name": name})


def remove_categories(apps, schema_editor):
    """Undo: delete the starting categories (used by `migrate creators 0001`)."""
    Category = apps.get_model("creators", "Category")
    slugs = [slugify(name) for name in STARTING_CATEGORIES]
    Category.objects.filter(slug__in=slugs).delete()


class Migration(migrations.Migration):
    """Seeds the category table after it is created in 0001."""

    dependencies = [("creators", "0001_initial")]

    operations = [migrations.RunPython(add_categories, remove_categories)]
