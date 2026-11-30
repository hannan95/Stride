import type { Category, Product } from "@/modules/catalog";

/**
 * The fields shared by "new product" and "edit product".
 *
 * A server component: it holds no state, it just lays out inputs with their
 * current values so the browser form posts them back. Prices are typed as
 * dollars ("120.00") and converted to cents by the action that receives them.
 */

export function ProductFields({
  categories,
  product,
}: {
  categories: Category[];
  product?: Product;
}) {
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" name="name" defaultValue={product?.name} required />
        <Field
          label="Slug (URL)"
          name="slug"
          defaultValue={product?.slug}
          placeholder="derived from the name"
        />
        <Field label="Colorway" name="colorway" defaultValue={product?.colorway} />
        <label className="block">
          <span className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">
            Category
          </span>
          <select
            name="categoryId"
            defaultValue={product?.categoryId ?? ""}
            required
            className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm outline-none focus:border-ink"
          >
            <option value="" disabled>
              Choose a category
            </option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <Field
          label="Price (USD)"
          name="price"
          defaultValue={product ? (product.priceCents / 100).toFixed(2) : ""}
          placeholder="120.00"
          inputMode="decimal"
          required
        />
        <Field
          label="Compare at (optional)"
          name="compareAt"
          defaultValue={product?.compareAtCents ? (product.compareAtCents / 100).toFixed(2) : ""}
          placeholder="140.00"
          inputMode="decimal"
        />
      </div>

      <Field
        label="Main image (URL or key)"
        name="imageKey"
        defaultValue={product?.imageKey}
        placeholder="https://… or products/aero-runner-1.jpg"
        required
      />

      <label className="block">
        <span className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">
          Description
        </span>
        <textarea
          name="description"
          rows={4}
          defaultValue={product?.description}
          required
          className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm outline-none focus:border-ink"
        />
      </label>

      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="isFeatured" defaultChecked={product?.isFeatured ?? false} />
        Feature on the home page
      </label>
    </div>
  );
}

export function ErrorNote({ message }: { message?: string }) {
  if (!message) return null;

  return (
    <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
      {message}
    </p>
  );
}

export function SavedNote({ show }: { show: boolean }) {
  if (!show) return null;

  return (
    <p className="rounded-xl bg-volt/30 px-4 py-3 text-sm font-medium" role="status">
      Saved.
    </p>
  );
}

function Field({
  label,
  name,
  defaultValue,
  placeholder,
  required,
  inputMode,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
  inputMode?: "text" | "decimal";
}) {
  return (
    <label className="block">
      <span className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">{label}</span>
      <input
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        required={required}
        inputMode={inputMode}
        className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm outline-none focus:border-ink"
      />
    </label>
  );
}
