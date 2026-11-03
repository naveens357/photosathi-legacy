"use client";
/**
 * Full-bleed hero background (D-028): a looping video when one is
 * configured (NEXT_PUBLIC_HERO_VIDEO_URL), otherwise a slow cross-fade of
 * real portfolio photos from PhotoSathi creators.
 *
 * Accessibility and slow connections (playbook §9, §12, §13):
 * - a visible Pause/Play button, so moving media can always be stopped;
 * - nothing moves for people who ask their device for reduced motion;
 * - the video is muted, has a poster image, and only the first photo
 *   loads eagerly.
 */
import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";

const SLIDE_MS = 6000;

export function HeroMedia({
  images,
}: {
  images: { src: string; credit: string; focus?: [number, number] }[];
}) {
  const video = process.env.NEXT_PUBLIC_HERO_VIDEO_URL;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);

  // Respect "reduce motion": start paused.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
  }, []);

  useEffect(() => {
    if (!playing || video || images.length < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % images.length), SLIDE_MS);
    return () => clearInterval(timer);
  }, [playing, video, images.length]);

  useEffect(() => {
    const element = document.getElementById("hero-video") as HTMLVideoElement | null;
    if (!element) return;
    if (playing) element.play().catch(() => setPlaying(false));
    else element.pause();
  }, [playing]);

  const current = images[index];

  return (
    <>
      <div className="absolute inset-0 overflow-hidden bg-[#0d1423]" aria-hidden>
        {video ? (
          <video
            id="hero-video"
            className="h-full w-full object-cover"
            src={video}
            poster={images[0]?.src}
            muted
            loop
            playsInline
            autoPlay
            preload="metadata"
          />
        ) : (
          images.map((image, i) => (
            <img
              key={image.src}
              src={image.src}
              alt=""
              loading={i === 0 ? "eager" : "lazy"}
              decoding="async"
              // D-075: wide crops keep the subject in view.
              style={
                image.focus
                  ? { objectPosition: `${image.focus[0]}% ${image.focus[1]}%` }
                  : undefined
              }
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[1200ms] ${
                i === index ? "opacity-100" : "opacity-0"
              }`}
            />
          ))
        )}
        {/* Darkens the media so the white headline keeps strong contrast. */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/55 to-black/25" />
      </div>
      {(video || images.length > 1) && (
        <div className="absolute bottom-4 right-4 z-10 flex items-center gap-3">
          {!video && current && (
            <span className="type-body-sm hidden rounded-sm bg-black/50 px-2 py-1 text-white sm:inline">
              Work by {current.credit}
            </span>
          )}
          <button
            onClick={() => setPlaying((value) => !value)}
            className="grid h-10 w-10 place-items-center rounded-full bg-black/55 text-white hover:bg-black/75"
            aria-label={playing ? "Pause background" : "Play background"}
          >
            {playing ? (
              <Pause className="h-4 w-4" aria-hidden />
            ) : (
              <Play className="h-4 w-4" aria-hidden />
            )}
          </button>
        </div>
      )}
    </>
  );
}
