"use client";
/**
 * The floating chat box, the compare bar and the first-visit sign-up
 * invitation (D-069), loaded after the page (D-054).
 *
 * Both appear on every page but are never needed for the first paint, and
 * the chat box carries the Helper's answers. Loading them separately keeps
 * each page's own code small, so pages appear sooner.
 */
import dynamic from "next/dynamic";

const ChatDock = dynamic(() => import("./ChatDock").then((m) => m.ChatDock), { ssr: false });
const CompareBar = dynamic(() => import("./Compare").then((m) => m.CompareBar), { ssr: false });
// D-069: the first-visit sign-up invitation.
const WelcomeModal = dynamic(() => import("./WelcomeModal").then((m) => m.WelcomeModal), {
  ssr: false,
});

export function LazyExtras() {
  return (
    <>
      <CompareBar />
      <ChatDock />
      <WelcomeModal />
    </>
  );
}
