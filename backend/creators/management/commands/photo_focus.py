"""
`python manage.py photo_focus`: work out the subject point (D-075) for
portfolio photos uploaded before it existed, so their cropped previews
centre on people too. New uploads get it automatically.

Reads each display image once; photos whose file is missing are skipped.
Run with `--all` to redo every photo, e.g. after tuning creators/focus.py.
"""

from django.core.management.base import BaseCommand
from PIL import Image

from creators.focus import find_focus
from creators.models import Photo


class Command(BaseCommand):
    """Fill in focus_x / focus_y for existing photos."""

    help = "Find the subject of existing portfolio photos (D-075)."

    def add_arguments(self, parser) -> None:
        """`--all` redoes photos that already have a point."""
        parser.add_argument("--all", action="store_true", help="Redo every photo.")

    def handle(self, *args, all: bool = False, **options) -> None:
        """Compute and save the points, then say how many were done."""
        photos = Photo.objects.all()
        if not all:
            # Untouched photos still have the defaults.
            photos = photos.filter(focus_x=50, focus_y=40)
        done = 0
        for photo in photos.iterator():
            try:
                with Image.open(photo.image.path) as image:
                    photo.focus_x, photo.focus_y = find_focus(image)
            except OSError:
                continue
            photo.save(update_fields=["focus_x", "focus_y"])
            done += 1
        self.stdout.write(f"Found the subject of {done} photo(s).")
