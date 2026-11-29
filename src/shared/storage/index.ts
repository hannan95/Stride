/**
 * Shared / storage
 * ----------------
 * The database stores an image *key* ("products/aero-runner-1.jpg"), never a
 * full URL. This module is the only place that turns a key into something a
 * browser can fetch, so moving from local files to R2/S3 behind a CDN is a
 * one-line environment change and nothing else in the app knows about it.
 */

const LOCAL_MEDIA_BASE = "/images";

function mediaBase(): string {
  const configured = process.env.NEXT_PUBLIC_MEDIA_BASE_URL?.trim();
  const base = configured && configured.length > 0 ? configured : LOCAL_MEDIA_BASE;
  return base.endsWith("/") ? base.slice(0, -1) : base;
}

/**
 * Resolve a stored media key to a public URL.
 *
 * - Absolute URLs are returned untouched (seeded demo data sometimes points at
 *   an external CDN).
 * - Empty/missing keys return an empty string, so callers can fall back to a
 *   placeholder instead of rendering a broken `src`.
 */
export function imageUrl(key: string | null | undefined): string {
  if (!key) return "";
  if (/^(https?:)?\/\//.test(key) || key.startsWith("/")) return key;

  const normalised = key.replace(/^\/+/, "");
  return `${mediaBase()}/${normalised}`;
}
