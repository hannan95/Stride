"use client";

import { useActionState, useState } from "react";
import { addToCart } from "@/modules/cart/actions";
import type { ActionResult } from "@/modules/cart/types";

/**
 * The one interactive part of the PDP.
 *
 * The form posts to a Server Action, so it still works with JavaScript disabled
 * if a size is preselected — the client component only exists to hold *which*
 * size is selected, which is UI state and belongs nowhere near the server.
 */

interface SizeOption {
  id: string;
  size: string;
  stock: number;
}

const initialState: ActionResult | null = null;

export function AddToBag({
  variants,
  productName,
  totalStock,
}: {
  variants: SizeOption[];
  productName: string;
  totalStock: number;
}) {
  const [state, formAction, pending] = useActionState(
    async (_previous: ActionResult | null, formData: FormData) => addToCart(formData),
    initialState,
  );
  const [selected, setSelected] = useState<string | null>(null);

  const selectedVariant = variants.find((variant) => variant.id === selected) ?? null;
  const soldOut = totalStock === 0;

  return (
    <form action={formAction} className="mt-8">
      <input type="hidden" name="variantId" value={selected ?? ""} />
      <input type="hidden" name="quantity" value="1" />

      <div className="flex items-baseline justify-between">
        <p className="text-sm font-semibold">Select size (US)</p>
        <span className="text-xs text-muted">
          {soldOut ? "Sold out" : `${totalStock} pairs available`}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-5 gap-2">
        {variants.map((variant) => {
          const isSoldOut = variant.stock <= 0;
          const isSelected = selected === variant.id;

          return (
            <button
              key={variant.id}
              type="button"
              disabled={isSoldOut}
              aria-pressed={isSelected}
              onClick={() => setSelected(variant.id)}
              className={[
                "tabular rounded-xl border py-3 text-sm font-semibold transition-colors",
                isSelected
                  ? "border-ink bg-ink text-paper"
                  : "border-ink/15 hover:border-ink/40",
                isSoldOut ? "cursor-not-allowed border-dashed text-muted line-through opacity-50" : "",
              ].join(" ")}
            >
              {variant.size}
            </button>
          );
        })}
      </div>

      {selectedVariant && selectedVariant.stock > 0 && selectedVariant.stock <= 3 ? (
        <p className="mt-3 text-xs font-semibold text-ink">
          Only {selectedVariant.stock} left in size {selectedVariant.size}.
        </p>
      ) : null}

      <button
        type="submit"
        disabled={!selected || pending || soldOut}
        className="mt-5 w-full rounded-full bg-ink px-6 py-4 text-sm font-bold text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {pending
          ? "Adding…"
          : soldOut
            ? "Sold out"
            : selected
              ? `Add ${productName} · Size ${selectedVariant?.size}`
              : "Select a size"}
      </button>

      {state && !state.ok ? (
        <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{state.error}</p>
      ) : null}

      {state?.ok ? (
        <p className="mt-3 rounded-xl bg-volt/30 px-4 py-3 text-sm font-medium">
          Added to your bag.{" "}
          <a href="/cart" className="underline underline-offset-4">
            View bag
          </a>
        </p>
      ) : null}

      <p className="mt-4 text-center text-xs text-muted">
        Free returns within 30 days. Ships in 1–2 business days.
      </p>
    </form>
  );
}
