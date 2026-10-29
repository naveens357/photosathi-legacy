"""
Portfolio media processing: photo compression (D-006) and video links (D-008).

Kept apart from views and serializers so the rules can be tested directly
and explained on their own in the viva.
"""

import uuid
from io import BytesIO
from urllib.parse import parse_qs, urlparse

from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError

# D-006 limits.
MAX_UPLOAD_BYTES = 25 * 1024 * 1024
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
DISPLAY_LONG_EDGE = 2048
THUMBNAIL_LONG_EDGE = 400
WEBP_QUALITY = 82

# SECURITY: refuse "decompression bombs", small files that expand into a
# huge image and exhaust server memory. 60 MP covers any real camera.
Image.MAX_IMAGE_PIXELS = 60_000_000


def _to_webp(image: Image.Image, long_edge: int) -> tuple[ContentFile, int, int]:
    """
    Shrink an image to fit `long_edge` and encode it as WebP.

    Args:
        image: an already-rotated Pillow image.
        long_edge: maximum width or height in pixels.

    Returns:
        (file, width, height) of the encoded copy.
    """
    copy = image.copy()
    copy.thumbnail((long_edge, long_edge), Image.Resampling.LANCZOS)
    buffer = BytesIO()
    # No `exif=` argument, so no metadata is written: this is what strips
    # GPS location from the file (D-006).
    copy.save(buffer, format="WEBP", quality=WEBP_QUALITY, method=6)
    return ContentFile(buffer.getvalue()), copy.width, copy.height


def compress_portfolio_image(upload) -> dict:
    """
    Turn a creator's uploaded photo into web-ready versions.

    Why: portfolios must load fast on mobile data but still look
    professional (D-006).

    Args:
        upload: the uploaded file from the request.

    Returns:
        dict with `image` and `thumbnail` (named ContentFiles ready to save
        on a Photo) and the display copy's `width` and `height`.

    Raises:
        ValidationError: the file is over 25 MB, not an image, or not
            JPEG/PNG/WebP.
    """
    if upload.size > MAX_UPLOAD_BYTES:
        raise ValidationError("Photos must be 25 MB or smaller.")
    try:
        image = Image.open(upload)
        image_format = image.format
        image.load()
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as error:
        raise ValidationError("This file is not a readable image.") from error
    if image_format not in ALLOWED_FORMATS:
        raise ValidationError("Upload a JPEG, PNG or WebP photo.")

    # Phones save portrait photos sideways plus an EXIF "rotate" flag. Apply
    # the flag now, because the flag itself is stripped below (D-006).
    image = ImageOps.exif_transpose(image)
    # WebP handles RGB and RGBA; other modes (CMYK, palette) are converted.
    if image.mode not in ("RGB", "RGBA"):
        image = image.convert("RGBA" if "transparency" in image.info else "RGB")

    display, width, height = _to_webp(image, DISPLAY_LONG_EDGE)
    thumbnail, _, _ = _to_webp(image, THUMBNAIL_LONG_EDGE)
    # Random names: the creator's original file name can contain personal
    # details, and random names can't be guessed.
    stem = uuid.uuid4().hex
    display.name = f"{stem}.webp"
    thumbnail.name = f"{stem}_thumb.webp"
    return {"image": display, "thumbnail": thumbnail, "width": width, "height": height}


def video_embed_url(url: str) -> str:
    """
    Convert a YouTube, Vimeo or Google Drive video link into its
    embeddable player link.

    Accepts the common shapes creators paste: youtube.com/watch?v=ID,
    youtu.be/ID, youtube.com/shorts/ID, vimeo.com/ID and
    drive.google.com/file/d/ID/view (D-049; the file must be shared with
    "anyone with the link").

    Args:
        url: the link as pasted.

    Returns:
        The `https://www.youtube-nocookie.com/embed/ID`,
        `https://player.vimeo.com/video/ID` or
        `https://drive.google.com/file/d/ID/preview` link.

    Raises:
        ValidationError: the link is not a recognisable video link.
    """
    parsed = urlparse(url.strip())
    host = (parsed.hostname or "").lower().removeprefix("www.").removeprefix("m.")
    path_parts = [part for part in parsed.path.split("/") if part]
    video_id = ""

    if host == "youtu.be" and path_parts:
        video_id = path_parts[0]
    elif host == "youtube.com":
        if parsed.path == "/watch":
            video_id = parse_qs(parsed.query).get("v", [""])[0]
        elif len(path_parts) == 2 and path_parts[0] in ("shorts", "embed", "live"):
            video_id = path_parts[1]
    elif host == "vimeo.com" and path_parts and path_parts[0].isdigit():
        return f"https://player.vimeo.com/video/{path_parts[0]}"
    elif (
        host == "drive.google.com"
        and len(path_parts) >= 3
        and path_parts[:2] == ["file", "d"]
    ):
        # Many filmmakers in Nepal share finished films from Drive (D-049).
        file_id = path_parts[2]
        if len(file_id) >= 20 and all(c.isalnum() or c in "-_" for c in file_id):
            return f"https://drive.google.com/file/d/{file_id}/preview"

    # YouTube ids are 11 characters of letters, digits, "-" and "_".
    if len(video_id) == 11 and all(c.isalnum() or c in "-_" for c in video_id):
        # The no-cookie domain avoids tracking visitors until they press play.
        return f"https://www.youtube-nocookie.com/embed/{video_id}"
    raise ValidationError("Paste a YouTube, Vimeo or Google Drive video link.")


AVATAR_SIZE = 400  # Square profile pictures and studio logos, in pixels.


def compress_avatar(upload) -> ContentFile:
    """
    Turn an uploaded profile picture or studio logo into a square WebP
    (D-041), using the same checks and metadata stripping as portfolio
    photos (D-006).

    The centre is cropped to a square because avatars are shown in
    circles; a logo with transparency keeps it.

    Args:
        upload: an uploaded file, or any file-like object with `size`.

    Returns:
        A ContentFile with a random `.webp` name, ready to save.

    Raises:
        ValidationError: over 25 MB, not an image, or not JPEG/PNG/WebP.
    """
    if upload.size > MAX_UPLOAD_BYTES:
        raise ValidationError("Pictures must be 25 MB or smaller.")
    try:
        image = Image.open(upload)
        image_format = image.format
        image.load()
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as error:
        raise ValidationError("This file is not a readable image.") from error
    if image_format not in ALLOWED_FORMATS:
        raise ValidationError("Upload a JPEG, PNG or WebP picture.")
    image = ImageOps.exif_transpose(image)
    if image.mode not in ("RGB", "RGBA"):
        image = image.convert("RGBA" if "transparency" in image.info else "RGB")
    square = ImageOps.fit(
        image,
        (AVATAR_SIZE, AVATAR_SIZE),
        Image.Resampling.LANCZOS,
        centering=(0.5, 0.5),
    )
    buffer = BytesIO()
    square.save(buffer, format="WEBP", quality=WEBP_QUALITY, method=6)
    picture = ContentFile(buffer.getvalue())
    picture.name = f"{uuid.uuid4().hex}.webp"
    return picture
