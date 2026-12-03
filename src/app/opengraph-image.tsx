import { ImageResponse } from "next/og";
import { site } from "@/shared/site";

/**
 * Default link-preview card: what a shared link looks like in WhatsApp, Slack,
 * iMessage, X and search results.
 *
 * Drawn in code rather than a checked-in JPEG so the wordmark and tagline can
 * never drift from the site's own copy, and so it stays sharp at any size the
 * scraper asks for. Product pages override this with the shoe's own photograph,
 * which is what actually earns a click.
 */

export const alt = `${site.name} — ${site.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0b0b0c",
          padding: "72px 80px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ width: 18, height: 18, backgroundColor: "#d8ff3e" }} />
          <div
            style={{
              color: "#f4f4f1",
              fontSize: 34,
              fontWeight: 800,
              letterSpacing: 10,
            }}
          >
            {site.name}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 24,
          }}
        >
          <div
            style={{
              color: "#f4f4f1",
              fontSize: 82,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: -2,
              maxWidth: 940,
            }}
          >
            {site.tagline}
          </div>
          <div
            style={{
              color: "#d8ff3e",
              fontSize: 28,
              fontWeight: 600,
              letterSpacing: 4,
              textTransform: "uppercase",
            }}
          >
            Running · Trail · Training · Lifestyle
          </div>
        </div>

        <div style={{ color: "#f4f4f1", opacity: 0.6, fontSize: 26 }}>
          {site.url.replace(/^https?:\/\//, "")}
        </div>
      </div>
    ),
    size,
  );
}
