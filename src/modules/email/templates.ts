import { formatPrice, formatSize, site } from "@/shared/site";

/**
 * Module / email — templates
 * --------------------------
 * Markdown-ish HTML written by hand, with inline styles only: email clients
 * strip <style> blocks and ignore most modern CSS, so a small table-free layout
 * with explicit colours is the version that actually renders in Gmail, Outlook
 * and Apple Mail.
 *
 * Every piece of dynamic text goes through `escape`. Product names and the name
 * a shopper typed are user input, and this is the one place they are rendered
 * into a document someone else opens.
 */

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export interface OrderEmailItem {
  productName: string;
  size: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

/** The subset of an order an email needs — a structural type, not an import. */
export interface OrderEmailData {
  reference: string;
  email: string;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  shippingName: string;
  shippingLine1: string;
  shippingLine2: string | null;
  shippingCity: string;
  shippingPostalCode: string;
  shippingCountry: string;
  items: OrderEmailItem[];
}

const INK = "#0b0b0c";
const PAPER = "#f4f4f1";
const MUTED = "#6b6b67";

function escape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function orderUrl(reference: string): string {
  return `${site.url}/orders/${reference}`;
}

/** Button + the same link as plain text, for clients that block buttons. */
function button(href: string, label: string): string {
  return [
    `<p style="margin:24px 0">`,
    `<a href="${escape(href)}" style="display:inline-block;background:${INK};color:#ffffff;padding:13px 22px;border-radius:999px;text-decoration:none;font-weight:700;font-size:14px">${escape(label)}</a>`,
    `</p>`,
    `<p style="margin:0;font-size:12px;color:${MUTED};word-break:break-all">${escape(href)}</p>`,
  ].join("");
}

function layout({
  heading,
  lead,
  body,
  footer,
}: {
  heading: string;
  lead?: string;
  body: string;
  footer?: string;
}): string {
  return [
    `<div style="margin:0;padding:32px 16px;background:${PAPER}">`,
    `<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${INK};line-height:1.6;font-size:15px">`,
    `<p style="margin:0 0 24px;font-size:13px;font-weight:800;letter-spacing:0.28em;text-transform:uppercase">${escape(site.name)}</p>`,
    `<h1 style="margin:0 0 12px;font-size:24px;line-height:1.2;font-weight:800">${escape(heading)}</h1>`,
    lead ? `<p style="margin:0 0 8px;color:#33332f">${lead}</p>` : "",
    body,
    footer
      ? `<p style="margin:28px 0 0;padding-top:20px;border-top:1px solid #e7e7e2;font-size:12px;color:${MUTED}">${footer}</p>`
      : "",
    `</div>`,
    `<p style="max-width:560px;margin:16px auto 0;text-align:center;font-size:11px;color:${MUTED}">${escape(site.name)} — ${escape(site.tagline)}</p>`,
    `</div>`,
  ].join("");
}

function itemLines(order: OrderEmailData): string {
  return order.items
    .map(
      (item) =>
        `<tr>` +
        `<td style="padding:8px 0;border-bottom:1px solid #f0f0ec">${escape(item.productName)}` +
        `<span style="color:${MUTED}"> · US ${escape(formatSize(Number(item.size)))}</span></td>` +
        `<td style="padding:8px 0;border-bottom:1px solid #f0f0ec;text-align:center;color:${MUTED}">×${item.quantity}</td>` +
        `<td style="padding:8px 0;border-bottom:1px solid #f0f0ec;text-align:right;font-variant-numeric:tabular-nums">${escape(formatPrice(item.lineTotalCents))}</td>` +
        `</tr>`,
    )
    .join("");
}

function totalsBlock(order: OrderEmailData): string {
  const row = (label: string, value: string, strong = false) =>
    `<tr>` +
    `<td style="padding:4px 0;color:${strong ? INK : MUTED};font-weight:${strong ? 700 : 400}">${escape(label)}</td>` +
    `<td style="padding:4px 0;text-align:right;font-variant-numeric:tabular-nums;font-weight:${strong ? 700 : 400}">${escape(value)}</td>` +
    `</tr>`;

  return [
    `<table role="presentation" width="100%" style="margin-top:8px;font-size:14px;border-collapse:collapse">`,
    row("Subtotal", formatPrice(order.subtotalCents)),
    row("Shipping", order.shippingCents === 0 ? "Free" : formatPrice(order.shippingCents)),
    row("Total", formatPrice(order.totalCents), true),
    `</table>`,
  ].join("");
}

function addressBlock(order: OrderEmailData): string {
  return [
    `<p style="margin:20px 0 4px;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${MUTED}">Shipping to</p>`,
    `<p style="margin:0">${escape(order.shippingName)}<br>`,
    `${escape(order.shippingLine1)}${order.shippingLine2 ? `<br>${escape(order.shippingLine2)}` : ""}<br>`,
    `${escape(order.shippingCity)} ${escape(order.shippingPostalCode)}<br>`,
    `${escape(order.shippingCountry)}</p>`,
  ].join("");
}

function itemsText(order: OrderEmailData): string[] {
  return order.items.map(
    (item) =>
      `  ${item.quantity} × ${item.productName} (US ${formatSize(Number(item.size))}) — ${formatPrice(item.lineTotalCents)}`,
  );
}

// --- Templates ---------------------------------------------------------------

export function verificationEmail({ url }: { url: string }): EmailContent {
  return {
    subject: `Verify your ${site.name} email`,
    html: layout({
      heading: "Confirm your email",
      lead: `Confirm this address for ${escape(site.name)}.`,
      body: button(url, "Verify my email"),
      footer: "The link expires in 24 hours. If you didn't ask for it, ignore this email.",
    }),
    text: [
      `Confirm this email address for ${site.name}.`,
      "",
      url,
      "",
      "The link expires in 24 hours. If you didn't ask for it, ignore this email.",
    ].join("\n"),
  };
}

export function passwordResetEmail({ url, name }: { url: string; name: string }): EmailContent {
  const greeting = name.trim().length > 0 ? `Hi ${name.trim()},` : "Hi,";

  return {
    subject: `Reset your ${site.name} password`,
    html: layout({
      heading: "Reset your password",
      lead: `${escape(greeting)} someone asked to reset the password for this address.`,
      body: button(url, "Choose a new password"),
      footer:
        "The link expires in 1 hour and works once. If this wasn't you, ignore the email — your current password still works and nothing has changed.",
    }),
    text: [
      greeting,
      "",
      `Someone asked to reset the password for this ${site.name} account.`,
      "",
      url,
      "",
      "The link expires in 1 hour and works once. If this wasn't you, ignore the email — your current password still works.",
    ].join("\n"),
  };
}

export function orderConfirmedEmail(order: OrderEmailData): EmailContent {
  return {
    subject: `Order ${order.reference} confirmed`,
    html: layout({
      heading: "Payment received — thank you",
      lead: `Order <strong>${escape(order.reference)}</strong> is confirmed and being packed.`,
      body: [
        `<table role="presentation" width="100%" style="margin:16px 0 0;font-size:14px;border-collapse:collapse">`,
        itemLines(order),
        `</table>`,
        totalsBlock(order),
        addressBlock(order),
        button(orderUrl(order.reference), "View your order"),
      ].join(""),
      footer:
        "All sales are final — no returns or exchanges, so keep the size you ordered. Questions? Reply to this email.",
    }),
    text: [
      `Payment received — order ${order.reference} is confirmed and being packed.`,
      "",
      ...itemsText(order),
      "",
      `  Subtotal: ${formatPrice(order.subtotalCents)}`,
      `  Shipping: ${order.shippingCents === 0 ? "Free" : formatPrice(order.shippingCents)}`,
      `  Total: ${formatPrice(order.totalCents)}`,
      "",
      "Shipping to:",
      `  ${order.shippingName}`,
      `  ${order.shippingLine1}${order.shippingLine2 ? `, ${order.shippingLine2}` : ""}`,
      `  ${order.shippingCity} ${order.shippingPostalCode}, ${order.shippingCountry}`,
      "",
      `View your order: ${orderUrl(order.reference)}`,
      "",
      "All sales are final — no returns or exchanges.",
    ].join("\n"),
  };
}

export function orderCancelledEmail(order: OrderEmailData): EmailContent {
  const released = order.items
    .map(
      (item) =>
        `<li style="margin:0 0 4px">${escape(item.productName)} — US ${escape(formatSize(Number(item.size)))}</li>`,
    )
    .join("");

  return {
    subject: `Order ${order.reference} was cancelled`,
    html: layout({
      heading: "This order was cancelled",
      lead: `Payment for <strong>${escape(order.reference)}</strong> was not completed, so nothing was charged.`,
      body: [
        `<p style="margin:16px 0 8px">These sizes have gone back on the shelf:</p>`,
        `<ul style="margin:0 0 4px;padding-left:20px">${released}</ul>`,
        button(`${site.url}/products`, "Shop again"),
      ].join(""),
      footer: "If your card shows a pending charge, it is an authorisation that drops off by itself.",
    }),
    text: [
      `Payment for order ${order.reference} was not completed, so nothing was charged.`,
      "",
      "These sizes have gone back on the shelf:",
      ...order.items.map((item) => `  - ${item.productName} — US ${formatSize(Number(item.size))}`),
      "",
      `Shop again: ${site.url}/products`,
    ].join("\n"),
  };
}

export function ownerNewOrderEmail(order: OrderEmailData): EmailContent {
  const lines = order.items
    .map(
      (item) =>
        `<li style="margin:0 0 4px">${escape(item.productName)} — US ${escape(formatSize(Number(item.size)))} × ${item.quantity}</li>`,
    )
    .join("");

  return {
    subject: `New paid order ${order.reference} · ${formatPrice(order.totalCents)}`,
    html: layout({
      heading: "You have a paid order",
      lead: `<strong>${escape(order.reference)}</strong> · ${escape(formatPrice(order.totalCents))} · ${escape(order.email)}`,
      body: [
        `<ul style="margin:16px 0;padding-left:20px">${lines}</ul>`,
        addressBlock(order),
        button(orderUrl(order.reference), "Open the order"),
      ].join(""),
      footer: "Sent because this address is listed in ADMIN_EMAILS.",
    }),
    text: [
      `New paid order ${order.reference} — ${formatPrice(order.totalCents)}`,
      `Customer: ${order.email}`,
      "",
      ...itemsText(order),
      "",
      "Shipping to:",
      `  ${order.shippingName}, ${order.shippingLine1}${order.shippingLine2 ? `, ${order.shippingLine2}` : ""}, ${order.shippingCity} ${order.shippingPostalCode}, ${order.shippingCountry}`,
      "",
      `Open the order: ${orderUrl(order.reference)}`,
    ].join("\n"),
  };
}
