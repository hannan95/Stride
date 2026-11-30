/** Dates on admin screens, in the staff member's own locale-time. */
export function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

/** Date only — for "joined on" style columns. */
export function formatDay(value: Date): string {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(value);
}
