"""
Cut the PhotoSathi logo into website and app assets (D-057).

Run from the repo root, inside the backend image (it has Pillow):
    docker run --rm -v "$PWD:/work" photoapp-backend python /work/logo/make_logo.py

Makes: the header mark and lettering, the full logo, white-lettering
copies for dark backgrounds, the browser tab icon, and the app icon,
Android adaptive icon layers, splash image and logo.
"""

from PIL import Image

SRC = "/work/logo/photosathi logo.png"
TEXT_X = 790  # Where the camera mark ends and the lettering starts (source px).
TAGLINE_Y = 470  # Where "PhotoSathi" ends and the tagline starts.

logo = Image.open(SRC).convert("RGBA")
W, H = logo.size


def trim(im: Image.Image, pad: int = 0) -> Image.Image:
    box = im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    im = im.crop(box)
    if pad:
        out = Image.new("RGBA", (im.width + 2 * pad, im.height + 2 * pad), (0, 0, 0, 0))
        out.paste(im, (pad, pad))
        im = out
    return im


def on_dark(im: Image.Image, x0: int = 0) -> Image.Image:
    """Navy lettering becomes white so it reads on dark backgrounds."""
    im = im.copy()
    px = im.load()
    for y in range(im.height):
        for x in range(x0, im.width):
            r, g, b, a = px[x, y]
            if a and (0.299 * r + 0.587 * g + 0.114 * b) < 95 and b >= r:
                px[x, y] = (255, 255, 255, a)
    return im


def fit(im: Image.Image, width: int) -> Image.Image:
    return im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)


def square(im: Image.Image, size: int, fill, scale: float) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), fill)
    side = round(size * scale)
    im = im.copy()
    im.thumbnail((side, side), Image.LANCZOS)
    canvas.alpha_composite(im, ((size - im.width) // 2, (size - im.height) // 2))
    return canvas


full = trim(logo)
mark = trim(logo.crop((0, 0, TEXT_X, H)))
word = trim(logo.crop((TEXT_X, 0, W, TAGLINE_Y)))
full_dark = trim(on_dark(logo, TEXT_X))
word_dark = trim(on_dark(logo.crop((TEXT_X, 0, W, TAGLINE_Y))))

# Website (WebP keeps transparency at a fraction of the PNG size).
web = "/work/web/public/brand"
for name, im, width in [
    ("logo-full", full, 1000),
    ("logo-full-dark", full_dark, 1000),
    ("logo-mark", mark, 240),
    ("logo-word", word, 560),
    ("logo-word-dark", word_dark, 560),
]:
    fit(im, width).save(f"{web}/{name}.webp", "WEBP", quality=90, method=6)
square(mark, 192, (0, 0, 0, 0), 0.96).save("/work/web/src/app/icon.png", optimize=True)
square(mark, 180, (255, 255, 255, 255), 0.82).convert("RGB").save(
    "/work/web/src/app/apple-icon.png", optimize=True
)

# App icons and splash (Expo).
app = "/work/mobile/assets/images"
square(mark, 1024, (255, 255, 255, 255), 0.8).convert("RGB").save(f"{app}/icon.png", optimize=True)
# Android crops adaptive icons to a circle or squircle: keep the mark in
# the middle 60 % (the safe zone).
square(mark, 1024, (0, 0, 0, 0), 0.6).save(f"{app}/android-icon-foreground.png", optimize=True)
Image.new("RGB", (1024, 1024), (255, 255, 255)).save(f"{app}/android-icon-background.png")
mono = square(mark, 1024, (0, 0, 0, 0), 0.6)
mono = Image.merge("RGBA", (*[Image.new("L", mono.size, 255)] * 3, mono.getchannel("A")))
mono.save(f"{app}/android-icon-monochrome.png", optimize=True)
square(mark, 1024, (0, 0, 0, 0), 1.0).save(f"{app}/splash-icon.png", optimize=True)
square(mark, 48, (0, 0, 0, 0), 0.96).save(f"{app}/favicon.png", optimize=True)
fit(full, 900).save(f"{app}/logo-full.png", optimize=True)

print("full", full.size, "mark", mark.size, "word", word.size)
