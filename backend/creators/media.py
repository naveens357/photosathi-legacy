"""
Portfolio media processing: photo compression (D-006) and video links (D-008).

Kept apart from views and serializers so the rules can be tested directly
and explained on their own in the viva.
"""

import re
import uuid
from io import BytesIO
from urllib.parse import parse_qs, quote, urlparse

import requests
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError

from .focus import find_focus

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

    focus_x, focus_y = find_focus(image)  # D-075
    display, width, height = _to_webp(image, DISPLAY_LONG_EDGE)
    thumbnail, _, _ = _to_webp(image, THUMBNAIL_LONG_EDGE)
    # Random names: the creator's original file name can contain personal
    # details, and random names can't be guessed.
    stem = uuid.uuid4().hex
    display.name = f"{stem}.webp"
    thumbnail.name = f"{stem}_thumb.webp"
    return {
        "image": display,
        "thumbnail": thumbnail,
        "width": width,
        "height": height,
        "focus_x": focus_x,
        "focus_y": focus_y,
    }


def video_embed_url(url: str) -> str:
    """
    Convert a YouTube, Vimeo, Google Drive, Instagram or TikTok (D-070)
    video link into its embeddable player link.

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
    elif (
        host == "instagram.com"
        and len(path_parts) >= 2
        and path_parts[0] in ("p", "reel", "tv")
    ):
        # D-070: influencers' reels and posts.
        code = path_parts[1]
        if 5 <= len(code) <= 40 and all(c.isalnum() or c in "-_" for c in code):
            return f"https://www.instagram.com/{path_parts[0]}/{code}/embed"
    elif host == "tiktok.com" and len(path_parts) >= 3 and path_parts[1] == "video":
        # D-070: https://www.tiktok.com/@name/video/1234567890123456789
        if path_parts[2].isdigit() and len(path_parts[2]) <= 25:
            return f"https://www.tiktok.com/embed/v2/{path_parts[2]}"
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
    raise ValidationError(
        "Paste a YouTube, Vimeo, Google Drive, Instagram or TikTok video link."
    )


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


# D-070: hosts a pasted map link may come from.
MAP_HOSTS = ("google.com", "maps.google.com", "goo.gl", "maps.app.goo.gl")


def check_map_location(value: str) -> str:
    """
    Accept a studio's location as an address or a Google Maps link.

    SECURITY: links must point at Google Maps, so a profile can't send
    clients to a look-alike page.

    Raises:
        ValidationError: a link to anywhere else.
    """
    value = value.strip()
    if value.lower().startswith(("http://", "https://")):
        host = (urlparse(value).hostname or "").lower().removeprefix("www.")
        path = urlparse(value).path
        is_maps = host in ("maps.google.com", "maps.app.goo.gl") or (
            host in ("google.com", "goo.gl") and path.startswith("/maps")
        )
        if not is_maps:
            raise ValidationError("Paste a Google Maps link, or type the address.")
        if host in ("maps.app.goo.gl", "goo.gl"):
            value = resolve_short_map_link(value)
    return value


def resolve_short_map_link(link: str) -> str:
    """
    Turn a short Google Maps share link into the full one it points to.

    Share links (maps.app.goo.gl/...) hide the place, so no map can be
    drawn from them (D-075 follow-up). One request to Google, without
    following the redirect, reads the full address with its coordinates.

    SECURITY: only Google's short-link hosts are ever asked, the answer
    is used only if it is itself a Google Maps address, and a slow or
    failing request just keeps the short link (the profile then shows
    the "Open in Google Maps" button instead of a map).
    """
    try:
        response = requests.get(link, allow_redirects=False, timeout=5)
    except requests.RequestException:
        return link
    target = response.headers.get("Location", "")
    parsed = urlparse(target)
    host = (parsed.hostname or "").lower().removeprefix("www.")
    if response.status_code in (301, 302, 303, 307, 308) and (
        host == "maps.google.com"
        or (host == "google.com" and parsed.path.startswith("/maps"))
    ):
        return target[:300]
    return link


def map_urls(value: str) -> tuple[str | None, str | None]:
    """
    The embeddable map and the "open in Google Maps" link for a location.

    Full Google Maps links give their coordinates (`@27.71,85.32`) or
    search (`?q=`) to the embed; an address is searched as typed. Short
    share links (maps.app.goo.gl) can't be read without visiting them, so
    they get only the open link.

    Returns:
        (embed URL or None, link URL or None); both None when empty.
    """
    value = value.strip()
    if not value:
        return None, None
    if value.lower().startswith(("http://", "https://")):
        parsed = urlparse(value)
        coords = re.search(r"@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)", parsed.path)
        query = parse_qs(parsed.query).get("q", [""])[0]
        place = f"{coords.group(1)},{coords.group(2)}" if coords else query
        embed = (
            f"https://maps.google.com/maps?q={quote(place)}&z=15&output=embed"
            if place
            else None
        )
        return embed, value
    embed = f"https://maps.google.com/maps?q={quote(value)}&z=15&output=embed"
    link = f"https://www.google.com/maps/search/?api=1&query={quote(value)}"
    return embed, link
