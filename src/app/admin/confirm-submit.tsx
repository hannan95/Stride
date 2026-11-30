"use client";

import type { ReactNode } from "react";

/**
 * Submit button for destructive forms (delete a product, a size, an image).
 *
 * Client-only because `window.confirm` is a browser API. Without JavaScript the
 * button still submits — the form is the source of truth — it just doesn't ask.
 */
export function ConfirmSubmit({
  children,
  message,
  className,
}: {
  children: ReactNode;
  message: string;
  className?: string;
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
