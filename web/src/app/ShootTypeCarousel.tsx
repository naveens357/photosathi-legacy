"use client";
/**
 * "Popular shoot types" row (D-028): image tiles that scroll sideways,
 * each showing real portfolio work for that shoot type and how many
 * creators offer it. Arrow buttons for mouse users; swipe on touch;
 * the list stays a normal list for keyboards and screen readers.
 */
import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";

import { mediaUrl } from "@/lib/api";
import { focusStyle } from "@/lib/format";
import { Photo } from "@/components/Photo";

export interface ShowcaseCategory {
  id: number;
  name: string;
  slug: string;
  creator_count: number;
  cover: string | null;
  cover_image: string | null;
  /** The album's 2nd photo, for the home hero (D-058). */
  hero_image: string | null;
  /** The album's 3rd photo, for the "How it works" scenes (D-058). */
  story: string | null;
  /** Where each photo's subject is, [x%, y%] (D-075). */
  cover_focus: [number, number];
  hero_focus: [number, number];
  story_focus: [number, number];
}

export function ShootTypeCarousel({ categories }: { categories: ShowcaseCategory[] }) {
  const list = useRef<HTMLUListElement>(null);

  function scroll(direction: 1 | -1) {
    const element = list.current;
    if (element)
      element.scrollBy({ left: direction * element.clientWidth * 0.8, behavior: "smooth" });
  }

  return (
    <div className="relative">
      <ul
        ref={list}
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:thin]"
      >
        {categories.map((category) => (
          <li key={category.id} className="w-56 shrink-0 snap-start sm:w-60">
            <Link
              href={`/creators?category=${category.slug}`}
              className="group block overflow-hidden rounded-md border border-line bg-surface"
            >
              <div className="aspect-[4/5] overflow-hidden bg-sunken">
                {category.cover ? (
                  <Photo
                    src={mediaUrl(category.cover) ?? ""}
                    alt=""
                    loading="lazy"
                    width={240}
                    height={300}
                    style={focusStyle(category.cover_focus)}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="type-body-sm flex h-full flex-col items-center justify-center gap-2 text-muted">
                    <ImageOff className="h-6 w-6" aria-hidden />
                    No work yet
                  </div>
                )}
              </div>
              <div className="p-4">
                <h3 className="type-h4 group-hover:text-brand-text">{category.name}</h3>
                <p className="type-body-sm text-muted">
                  {category.creator_count === 0
                    ? "Be the first creator"
                    : `${category.creator_count} creator${category.creator_count === 1 ? "" : "s"}`}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-3 hidden justify-end gap-2 sm:flex">
        <button
          onClick={() => scroll(-1)}
          aria-label="Scroll shoot types left"
          className="grid h-10 w-10 place-items-center rounded-full border border-line-strong bg-surface hover:bg-sunken"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <button
          onClick={() => scroll(1)}
          aria-label="Scroll shoot types right"
          className="grid h-10 w-10 place-items-center rounded-full border border-line-strong bg-surface hover:bg-sunken"
        >
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
