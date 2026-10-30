"use client";
/**
 * The floating chat box and the compare bar, loaded after the page (D-054).
 *
 * Both appear on every page but are never needed for the first paint, and
 * the chat box carries the Helper's answers. Loading them separately keeps
 * each page's own code small, so pages appear sooner.
 */
import dynamic from "next/dynamic";

const ChatDock = dynamic(() => import("./ChatDock").then((m) => m.ChatDock), { ssr: false });
const CompareBar = dynamic(() => import("./Compare").then((m) => m.CompareBar), { ssr: false });

export function LazyExtras() {
  return (
    <>
      <CompareBar />
      <ChatDock />
    </>
  );
}
