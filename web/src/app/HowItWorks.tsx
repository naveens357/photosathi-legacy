"use client";
/**
 * "How it works" as a short story (D-055).
 *
 * The four booking steps follow one client, Asha, as she books a
 * photographer for her sister's wedding. On wide screens the steps sit
 * on the left and a tilted 3D screen stays in view on the right; as each
 * step reaches the middle of the window the screen flips to that step's
 * scene and plays it. On phones each scene plays under its own step.
 *
 * The scenes show real work from PhotoSathi creators (the shoot-type cover
 * photos the home page already loads), so the story looks like the product.
 *
 * Everything is CSS 3D (perspective, rotate, translateZ) in globals.css,
 * so no 3D library is downloaded. The scenes are decorative (aria-hidden):
 * the step text says everything they show. With "reduce motion" turned
 * on, the scenes appear finished and nothing moves or tilts.
 */
import {
  BadgeCheck,
  Camera,
  Check,
  Link2,
  MessageSquare,
  PackageCheck,
  Search,
  Star,
} from "lucide-react";
import Link from "next/link";

import { Photo } from "@/components/Photo";
import { focusStyle } from "@/lib/format";
import {
  createContext,
  type CSSProperties,
  type PointerEvent,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

const STEPS = [
  {
    icon: Search,
    title: "Compare creators",
    story: "Asha needs a photographer for her sister's wedding in Kathmandu.",
    text: "Filter by shoot type, district, budget in NPR and rating. Every price says what it covers.",
  },
  {
    icon: MessageSquare,
    title: "Message and request",
    story: "She asks Aarav about the date, then sends a booking request.",
    text: "Ask questions in chat, then send a booking request. The creator accepts, declines or suggests a price.",
  },
  {
    icon: PackageCheck,
    title: "Track and receive",
    story: "After the wedding, she follows the album until it arrives.",
    text: "Follow deliverables and payments on the booking. Finished files arrive as a Drive, Dropbox or OneDrive link.",
  },
  {
    icon: BadgeCheck,
    title: "Review honestly",
    story: "Happy with the photos, she tells the next couple why.",
    text: "Only clients with a completed booking can review, and every review explains its rating.",
  },
];

/** A delay for staggered animations, as the CSS variable the styles read. */
function delay(seconds: number): CSSProperties {
  return { "--d": `${seconds}s` } as CSSProperties;
}

/* ---------- The four scenes ---------- */

/** Photo number `i`, repeating when there are fewer; null if there are none. */
function pick(photos: string[], i: number): string | null {
  return photos.length ? photos[i % photos.length] : null;
}

/** A photo filling its box, or the soft gradient if there is no photo. */
/** Where each story photo's subject is (D-075), shared with every scene. */
const FocusContext = createContext<Record<string, [number, number]>>({});

function ScenePhoto({ src, className = "" }: { src: string | null; className?: string }) {
  const focus = useContext(FocusContext);
  return src ? (
    <Photo
      src={src}
      alt=""
      style={focusStyle(focus[src])}
      className={`h-full w-full object-cover ${className}`}
    />
  ) : (
    <div className={`story-photo h-full w-full ${className}`} />
  );
}

type SceneProps = { photos: string[] };

function CompareScene({ photos }: SceneProps) {
  const cards = [
    { side: "story-card-left", name: "Nisha", price: "NPR 60,000", d: 0.1, photo: 1 },
    { side: "story-card-mid", name: "Aarav", price: "NPR 75,000", d: 0.25, photo: 0 },
    { side: "story-card-right", name: "Pema", price: "NPR 90,000", d: 0.1, photo: 2 },
  ];
  return (
    <div className="flex h-full flex-col gap-4 p-5">
      <div className="flex flex-wrap gap-2">
        {["Wedding", "Kathmandu", "Under NPR 80k"].map((chip, i) => (
          <span
            key={chip}
            className="story-pop type-caption rounded-full border border-brand-text/40 bg-brand-soft px-3 py-1 font-semibold text-brand-text"
            style={delay(0.1 + i * 0.12)}
          >
            {chip}
          </span>
        ))}
      </div>
      <div className="story-3d relative flex-1">
        {cards.map((card) => (
          <div
            key={card.name}
            className={`story-card ${card.side} absolute inset-x-[22%] top-2 bottom-2 overflow-hidden rounded-md border border-line bg-surface shadow-md`}
            style={delay(card.d)}
          >
            <div className="h-[55%]">
              <ScenePhoto src={pick(photos, card.photo)} />
            </div>
            <div className="space-y-1 p-3">
              <p className="type-body-sm font-semibold text-ink">{card.name}</p>
              <p className="type-caption flex items-center gap-1 text-muted">
                <Star className="h-3 w-3 fill-current text-warning-text" aria-hidden /> 4.9 ·{" "}
                {card.price}
              </p>
            </div>
            {card.side === "story-card-mid" && (
              <span
                className="story-pop type-caption absolute right-2 top-2 flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 font-semibold text-on-brand"
                style={delay(1)}
              >
                <Check className="h-3 w-3" aria-hidden /> Best match
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function MessageScene({ photos }: SceneProps) {
  return (
    <div className="flex h-full flex-col justify-end gap-2.5 p-5">
      <p
        className="story-pop type-body-sm ml-auto max-w-[75%] rounded-md rounded-br-sm bg-brand px-3 py-2 text-on-brand"
        style={delay(0.1)}
      >
        Are you free on 14 February?
      </p>
      <p
        className="story-pop type-body-sm max-w-[75%] rounded-md rounded-bl-sm bg-sunken px-3 py-2 text-ink"
        style={delay(0.6)}
      >
        Yes! A full wedding day is NPR 75,000.
      </p>
      <div
        className="story-pop h-24 w-40 overflow-hidden rounded-md rounded-bl-sm border border-line"
        style={delay(0.85)}
      >
        <ScenePhoto src={pick(photos, 3)} />
      </div>
      <div
        className="story-pop rounded-md border border-line bg-surface p-3 shadow-sm"
        style={delay(1.1)}
      >
        <p className="type-caption font-semibold uppercase tracking-wide text-muted">
          Booking request
        </p>
        <p className="type-body-sm mt-1 font-semibold text-ink">
          Wedding · 14 Feb · offered NPR 70,000
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <span
            className="story-pop type-caption rounded-full bg-warning-bg px-2 py-0.5 font-semibold text-warning-text"
            style={delay(1.6)}
          >
            Counter-offer: NPR 72,000
          </span>
          <span
            className="story-pop type-caption flex items-center gap-1 rounded-full bg-success-bg px-2 py-0.5 font-semibold text-success-text"
            style={delay(2.1)}
          >
            <Check className="h-3 w-3" aria-hidden /> Accepted
          </span>
        </div>
      </div>
    </div>
  );
}

function TrackScene({ photos }: SceneProps) {
  const items = [
    { label: "Pre-wedding shoot", d: 0.2 },
    { label: "Wedding day", d: 0.6 },
    { label: "Edited album", d: 1.0 },
  ];
  return (
    <div className="flex h-full flex-col gap-3 p-5">
      <p className="type-caption font-semibold uppercase tracking-wide text-muted">Deliverables</p>
      {items.map((item) => (
        <div key={item.label} className="story-pop flex items-center gap-3" style={delay(item.d)}>
          <span
            className="story-tick grid h-6 w-6 shrink-0 place-items-center rounded-full bg-success-bg text-success-text"
            style={delay(item.d + 0.3)}
          >
            <Check className="h-3.5 w-3.5" aria-hidden />
          </span>
          <span className="type-body-sm flex-1 font-semibold text-ink">{item.label}</span>
        </div>
      ))}
      <div className="mt-1">
        <div className="type-caption mb-1 flex justify-between text-muted">
          <span>Paid</span>
          <span className="font-semibold text-ink">NPR 72,000 of 72,000</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-sunken">
          <div className="story-bar h-full rounded-full bg-brand" style={delay(0.4)} />
        </div>
      </div>
      <div className="mt-auto grid grid-cols-4 gap-1.5">
        {[4, 5, 6, 7].map((n, i) => (
          <div
            key={n}
            className="story-pop aspect-square overflow-hidden rounded-sm"
            style={delay(1.5 + i * 0.12)}
          >
            <ScenePhoto src={pick(photos, n)} />
          </div>
        ))}
      </div>
      <div
        className="story-pop flex items-center gap-3 rounded-md border border-line bg-surface p-3 shadow-md"
        style={delay(2.1)}
      >
        <span className="grid h-9 w-9 place-items-center rounded-md bg-brand-soft text-brand-text">
          <Link2 className="h-4 w-4" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="type-body-sm block font-semibold text-ink">Your album is ready</span>
          <span className="type-caption block truncate text-muted">
            drive.google.com/…/wedding-album
          </span>
        </span>
      </div>
    </div>
  );
}

function ReviewScene({ photos }: SceneProps) {
  return (
    <div className="flex h-full flex-col justify-center gap-4 p-6">
      <div className="story-pop h-36 overflow-hidden rounded-md" style={delay(0)}>
        <ScenePhoto src={pick(photos, 8)} />
      </div>
      <div className="flex gap-1.5">
        {[0, 1, 2, 3, 4].map((i) => (
          <Star
            key={i}
            className="story-star h-8 w-8 fill-current text-warning-text"
            style={delay(0.2 + i * 0.18)}
            aria-hidden
          />
        ))}
      </div>
      <p className="story-pop type-body text-ink" style={delay(1.2)}>
        &ldquo;Aarav caught every moment, even the ones we missed. The album came a week
        early.&rdquo;
      </p>
      <p
        className="story-pop type-caption flex items-center gap-1.5 font-semibold text-success-text"
        style={delay(1.6)}
      >
        <BadgeCheck className="h-4 w-4" aria-hidden /> From a completed booking
      </p>
    </div>
  );
}

const SCENES = [CompareScene, MessageScene, TrackScene, ReviewScene];

/** One scene in a tilted 3D frame; `playing` starts its animations. */
function SceneFrame({
  index,
  playing,
  photos,
  className = "",
}: {
  index: number;
  playing: boolean;
  photos: string[];
  className?: string;
}) {
  const Scene = SCENES[index];
  return (
    <div className={`story-frame ${playing ? "is-playing" : ""} ${className}`}>
      <Scene photos={photos} />
    </div>
  );
}

/* ---------- The section ---------- */

/** `photos`: image addresses of real work to show in the scenes. */
export function HowItWorks({
  photos,
  focus = {},
}: {
  photos: string[];
  focus?: Record<string, [number, number]>;
}) {
  const [active, setActive] = useState(0);
  const [seen, setSeen] = useState<boolean[]>(() => STEPS.map(() => false));
  const steps = useRef<(HTMLLIElement | null)[]>([]);
  const device = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // The step crossing the middle band of the window is the active one.
    const middle = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    // Phone scenes play once, when a third of the step is visible.
    const visible = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.step);
          setSeen((old) => (old[index] ? old : old.map((v, i) => v || i === index)));
        }
      },
      { threshold: 0.3 },
    );
    for (const step of steps.current) {
      if (step) {
        middle.observe(step);
        visible.observe(step);
      }
    }
    return () => {
      middle.disconnect();
      visible.disconnect();
    };
  }, []);

  // A gentle tilt towards the pointer (mouse only, and not with reduced motion).
  function tilt(event: PointerEvent<HTMLDivElement>) {
    const el = device.current;
    if (!el || event.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    el.style.setProperty("--ry", `${x * 14}deg`);
    el.style.setProperty("--rx", `${-y * 10}deg`);
  }
  function untilt() {
    device.current?.style.removeProperty("--rx");
    device.current?.style.removeProperty("--ry");
  }

  return (
    <FocusContext.Provider value={focus}>
      <section id="how-it-works" className="mt-14 overflow-x-clip bg-sunken">
        <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 lg:px-8">
          <p className="type-eyebrow mb-2 text-brand-text">How it works</p>
          <h2 className="type-h2">Booking, start to finish</h2>
          <p className="type-body mt-2 max-w-xl text-muted">
            Follow Asha as she books a photographer for her sister&apos;s wedding.
          </p>

          <div className="mt-10 lg:grid lg:grid-cols-[1fr_1.05fr] lg:gap-16">
            <div>
              <ol className="relative">
                {/* Progress rail: fills as the story moves on. */}
                <span
                  aria-hidden
                  className="absolute left-6 top-6 bottom-6 hidden w-0.5 bg-line lg:block"
                >
                  <span
                    className="story-rail block w-full rounded-full bg-brand"
                    style={{ height: `${(active / (STEPS.length - 1)) * 100}%` }}
                  />
                </span>
                {STEPS.map(({ icon: Icon, title, story, text }, index) => {
                  const reached = index <= active;
                  return (
                    <li
                      key={title}
                      ref={(el) => {
                        steps.current[index] = el;
                      }}
                      data-step={index}
                      aria-current={index === active ? "step" : undefined}
                      className={`story-step relative py-6 lg:flex lg:min-h-[52vh] lg:flex-col lg:justify-center lg:pl-20 ${
                        index === active ? "lg:opacity-100" : "lg:opacity-45"
                      }`}
                    >
                      <span className="flex items-center gap-3 lg:absolute lg:left-0 lg:top-1/2 lg:-translate-y-1/2">
                        <span
                          className={`relative z-10 grid h-12 w-12 place-items-center rounded-md shadow-sm transition-colors duration-300 ${
                            reached ? "bg-brand text-on-brand" : "bg-surface text-brand-text"
                          }`}
                        >
                          <Icon className="h-6 w-6" aria-hidden />
                        </span>
                        <span className="type-body-sm font-semibold text-muted lg:hidden">
                          Step {index + 1}
                        </span>
                      </span>
                      <span className="type-body-sm hidden font-semibold text-muted lg:block">
                        Step {index + 1}
                      </span>
                      <h3 className="type-h3 mt-3 lg:mt-1">{title}</h3>
                      <p className="type-body mt-2 font-medium text-ink">{story}</p>
                      <p className="type-body mt-1 text-muted">{text}</p>
                      <div aria-hidden className="story-stage mt-6 lg:hidden">
                        <SceneFrame
                          index={index}
                          playing={seen[index]}
                          photos={photos}
                          className="h-[380px]"
                        />
                      </div>
                    </li>
                  );
                })}
              </ol>
              <div className="pt-4 lg:pl-20">
                <p className="type-body text-muted">Your own story starts with step one.</p>
                <Link
                  href="/creators"
                  className="type-body mt-3 inline-flex h-12 items-center gap-2 rounded-md bg-brand px-5 font-bold text-on-brand transition-colors hover:bg-brand-hover"
                >
                  <Search className="h-5 w-5" aria-hidden />
                  Find your photographer
                </Link>
              </div>
            </div>

            {/* The 3D screen, kept in view while the steps scroll past. */}
            <div aria-hidden className="hidden lg:block">
              <div
                className="story-stage sticky top-[calc(50vh-230px)]"
                onPointerMove={tilt}
                onPointerLeave={untilt}
              >
                <div ref={device} className="story-device relative h-[460px]">
                  <div className="story-glow" />
                  {STEPS.map((step, index) => (
                    <SceneFrame
                      key={step.title}
                      index={index}
                      playing={index === active}
                      photos={photos}
                      className={`story-scene ${
                        index === active ? "is-current" : index < active ? "is-past" : ""
                      }`}
                    />
                  ))}
                  <span className="story-float story-float-camera grid h-14 w-14 place-items-center rounded-full bg-brand text-on-brand shadow-lg">
                    <Camera className="h-7 w-7" aria-hidden />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </FocusContext.Provider>
  );
}
