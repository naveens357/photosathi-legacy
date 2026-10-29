"""
Data migration: add a shoot type for content creators and influencers
(D-043), so businesses can search for social media work.
"""

from django.db import migrations

NAME = "Social Media Content"
SLUG = "social-media-content"


def add_category(apps, schema_editor):
    """Create the category unless it exists."""
    Category = apps.get_model("creators", "Category")
    Category.objects.get_or_create(slug=SLUG, defaults={"name": NAME})


def remove_category(apps, schema_editor):
    """Undo: delete it again."""
    Category = apps.get_model("creators", "Category")
    Category.objects.filter(slug=SLUG).delete()


class Migration(migrations.Migration):
    dependencies = [("creators", "0006_creatorprofile_followers_and_more")]

    operations = [migrations.RunPython(add_category, remove_category)]
