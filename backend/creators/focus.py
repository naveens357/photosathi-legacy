"""
Where the subject of a photo is (D-075), so cropped previews (search
cards, home-page tiles, the hero) keep people in the frame instead of
cutting off heads.

Thumbnails are never cropped on the server; the website and app show
them with CSS "object-fit: cover", which crops around a point. By default
that point is the middle, which often cuts people out of tall or wide
shots. This module finds a better point when a photo is uploaded.

The method is a small version of "smart crop" (as used by image CDNs):
on a 96 px copy, each pixel scores for looking like skin, for colour
(saturated clothes, flowers), and for detail (edges), weighted towards
the upper middle where faces usually are. The point is the score-weighted
centre. It uses Pillow only, so no extra library or download is needed,
and takes a few milliseconds per photo.
"""

from PIL import Image, ImageFilter

SAMPLE_SIZE = 96
# How much each signal counts. Skin matters most: people are the subject.
SKIN_WEIGHT = 2.2
COLOUR_WEIGHT = 0.6
DETAIL_WEIGHT = 0.8


def _is_skin(r: int, g: int, b: int) -> bool:
    """A widely used RGB skin-tone rule (works across Nepali skin tones)."""
    return (
        r > 95
        and g > 40
        and b > 20
        and max(r, g, b) - min(r, g, b) > 15
        and abs(r - g) > 15
        and r > g
        and r > b
    )


def find_focus(image: Image.Image) -> tuple[float, float]:
    """
    The subject's position as percentages from the left and top.

    Args:
        image: the photo, already turned upright (EXIF applied).

    Returns:
        (x, y), each 5 to 95, ready for CSS "object-position: x% y%".
        (50, 40) when nothing stands out.
    """
    small = image.convert("RGB")
    small.thumbnail((SAMPLE_SIZE, SAMPLE_SIZE))
    width, height = small.size
    pixels = small.load()
    edges = small.convert("L").filter(ImageFilter.FIND_EDGES).load()

    total = sum_x = sum_y = 0.0
    for y in range(height):
        # Faces sit in the upper half more often than the lower, and hands
        # (also skin) lower down shouldn't pull the crop below the head.
        position_bias = 1.6 - 1.1 * (y / max(height - 1, 1))
        for x in range(width):
            r, g, b = pixels[x, y]
            high, low = max(r, g, b), min(r, g, b)
            saturation = (high - low) / high if high else 0.0
            score = (
                SKIN_WEIGHT * _is_skin(r, g, b)
                + COLOUR_WEIGHT * saturation * (high / 255)
                + DETAIL_WEIGHT * edges[x, y] / 255
            ) * position_bias
            # Squared, so strong areas win over a wash of weak ones.
            weight = score * score
            total += weight
            sum_x += weight * x
            sum_y += weight * y
    if total == 0:
        return 50.0, 40.0
    fx = 100 * (sum_x / total) / max(width - 1, 1)
    fy = 100 * (sum_y / total) / max(height - 1, 1)
    return round(min(max(fx, 5.0), 95.0), 1), round(min(max(fy, 5.0), 95.0), 1)
