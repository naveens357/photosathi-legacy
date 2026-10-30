/**
 * A round profile picture or studio logo (D-041), falling back to the
 * person's initials when there is no picture. Decorative by default: the
 * name is always written next to it, so screen readers skip the image.
 */
import { mediaUrl } from "@/lib/api";
import { initials } from "@/lib/format";
import { Photo } from "./Photo";

const SIZE = {
  sm: "h-8 w-8 type-caption",
  md: "h-10 w-10 type-body-sm",
  lg: "h-16 w-16 type-h4",
  xl: "h-24 w-24 type-h3",
};

export function Avatar({
  name,
  src,
  size = "md",
  className = "",
}: {
  name: string;
  src: string | null | undefined;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  const url = mediaUrl(src);
  return url ? (
    <Photo
      src={url}
      alt=""
      className={`shrink-0 rounded-full bg-sunken object-cover ${SIZE[size]} ${className}`}
    />
  ) : (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-sunken font-semibold text-ink ${SIZE[size]} ${className}`}
    >
      {initials(name)}
    </span>
  );
}
