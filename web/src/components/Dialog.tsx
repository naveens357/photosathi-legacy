"use client";
/**
 * Dialogs: a modal/side sheet on the native <dialog> element, and a
 * confirmation dialog for consequential actions (D-023, playbook §9).
 *
 * Kept apart from ui.tsx because they need React hooks (client-only),
 * while ui.tsx also renders inside server components.
 */
import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";

import { Button } from "./ui";

/**
 * Modal dialog built on the native <dialog> element, which traps focus,
 * closes on Escape and hides the page behind it from screen readers.
 * `variant="sheet"` slides in from the side (mobile filters).
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  variant = "center",
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  variant?: "center" | "sheet";
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const shape =
    variant === "sheet"
      ? "ml-auto mr-0 h-dvh max-h-dvh w-full max-w-sm rounded-none"
      : `m-auto w-[calc(100%-2rem)] rounded-lg ${wide ? "max-w-5xl" : "max-w-md"}`;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // A click on the backdrop (the dialog element itself) closes it.
        if (event.target === ref.current) onClose();
      }}
      className={`bg-surface p-0 text-ink shadow-md ${shape}`}
    >
      <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
        <h2 id={titleId} className="type-h4">
          {title}
        </h2>
        <button
          onClick={onClose}
          className="grid h-10 w-10 place-items-center rounded-sm hover:bg-sunken"
          aria-label="Close"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

/**
 * Confirmation for a consequential action. States the impact and offers a
 * safe way out (playbook §9) instead of a bare "Are you sure?".
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel = "Go back",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog open={open} onClose={onCancel} title={title}>
      <p className="type-body text-muted">{body}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
