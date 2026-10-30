/**
 * The PhotoSathi logo (D-057), made from logo/photosathi logo.png.
 *
 * - `variant="compact"` (header): the camera-and-handshake mark plus the
 *   "PhotoSathi" lettering, without the tagline, which would be too small
 *   to read at header size.
 * - `variant="full"`: the whole logo with "Create · Connect · Capture",
 *   for the footer and the log-in and sign-up pages.
 *
 * The lettering "Photo" is navy, so on dark backgrounds a copy with white
 * lettering is shown instead: `onDark` for always-dark places such as the
 * footer, otherwise it follows the light/dark theme. The images are
 * decorative; the link around them carries the "PhotoSathi home" name.
 * Plain images, not <Photo>: a logo should appear at once, without the
 * shimmer and fade used for portfolio photos.
 */

const SRC = "/brand";

export function Logo({
  variant = "compact",
  onDark = false,
  className = "",
}: {
  variant?: "compact" | "full";
  onDark?: boolean;
  className?: string;
}) {
  if (variant === "full") {
    return (
      <span className={`block ${className}`}>
        {onDark ? (
          <img src={`${SRC}/logo-full-dark.webp`} alt="" className="h-full w-auto" />
        ) : (
          <>
            <img src={`${SRC}/logo-full.webp`} alt="" className="h-full w-auto dark:hidden" />
            <img
              src={`${SRC}/logo-full-dark.webp`}
              alt=""
              className="hidden h-full w-auto dark:block"
            />
          </>
        )}
      </span>
    );
  }
  return (
    <span className={`flex items-center gap-1.5 ${className}`}>
      <img
        src={`${SRC}/logo-mark.webp`}
        alt=""
        width={57}
        height={42}
        className="h-[42px] w-auto"
      />
      {/* Very narrow phones show the mark only. */}
      <span className="max-[359px]:hidden">
        <img
          src={`${SRC}/logo-word${onDark ? "-dark" : ""}.webp`}
          alt=""
          width={118}
          height={20}
          className={`h-5 w-auto ${onDark ? "" : "dark:hidden"}`}
        />
        {!onDark && (
          <img
            src={`${SRC}/logo-word-dark.webp`}
            alt=""
            width={118}
            height={20}
            className="hidden h-5 w-auto dark:block"
          />
        )}
      </span>
    </span>
  );
}
