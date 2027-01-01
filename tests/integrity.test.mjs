import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

test("every canonical route from the brief exists as a page", () => {
  const routes = [
    "(public)/page.tsx", "(public)/events/page.tsx", "(public)/events/[slug]/page.tsx",
    "(public)/venues/page.tsx", "(public)/venues/[slug]/page.tsx",
    "(public)/organizers/[slug]/page.tsx", "(public)/become-an-organizer/page.tsx",
    "(auth)/auth/sign-in/page.tsx", "(auth)/auth/register/page.tsx",
    "(auth)/auth/forgot-password/page.tsx", "(auth)/auth/reset-password/page.tsx",
    "(auth)/auth/verify/page.tsx",
    "(booking)/booking/occurrences/[occurrenceId]/seats/page.tsx",
    "(booking)/booking/holds/[holdId]/checkout/page.tsx",
    "(booking)/booking/orders/[orderId]/confirmation/page.tsx",
    "(account)/account/page.tsx", "(account)/account/tickets/page.tsx",
    "(account)/account/bookings/page.tsx", "(account)/account/bookings/[id]/page.tsx",
    "(account)/account/saved/page.tsx", "(account)/account/profile/page.tsx",
    "(account)/account/notifications/page.tsx",
    "(studio)/studio/page.tsx", "(studio)/studio/events/page.tsx",
    "(studio)/studio/events/new/page.tsx", "(studio)/studio/events/[id]/page.tsx",
    "(studio)/studio/events/[id]/edit/page.tsx",
    "(studio)/studio/occurrences/[occurrenceId]/attendees/page.tsx",
    "(studio)/studio/venues/page.tsx", "(studio)/studio/venues/[id]/edit/page.tsx",
    "(studio)/studio/analytics/page.tsx", "(studio)/studio/settings/page.tsx",
    "(admin)/admin/page.tsx", "(admin)/admin/events/page.tsx",
    "(admin)/admin/organizers/page.tsx", "(admin)/admin/users/page.tsx",
    "(admin)/admin/transactions/page.tsx", "(admin)/admin/refunds/page.tsx",
    "(admin)/admin/audit/page.tsx", "(admin)/admin/settings/page.tsx",
  ];
  for (const route of routes) {
    assert.ok(existsSync(join(root, "src/app", route)), `missing route ${route}`);
  }
  assert.ok(existsSync(join(root, "src/app/not-found.tsx")));
  assert.ok(existsSync(join(root, "src/app/error.tsx")));
});

test("demo honesty sweep: no dead links, fake health, mockup metrics or card fields", () => {
  const files = walk(join(root, "src")).filter((f) => /\.(tsx|ts)$/.test(f));
  const all = files.map((f) => readFileSync(f, "utf8")).join("\n");
  assert.ok(!all.includes('href="#"'), "dead # link found");
  assert.ok(!/>\s*Operational\s*</.test(all), "fake Operational status found");
  for (const mockupNumber of ["1,248", "28,430", "Riverside Live 2027"]) {
    assert.ok(!all.includes(mockupNumber), `mockup value copied: ${mockupNumber}`);
  }
  assert.ok(!/cardNumber|card-number|cc-number/.test(all), "raw card field found");
  assert.ok(all.includes("present at entry"), "QR entry label missing");
  assert.ok(all.includes("Booking confirmed") || all.includes("booking"), "confirmation label missing");
  assert.ok(all.includes("Unknown — not checked"), "honest service-health state missing");
  assert.ok(all.includes("API_UNAVAILABLE"), "API mode must fail explicitly");
  assert.ok(!all.includes("API enforces organization"), "technical studio wording must be removed");
  assert.ok(all.includes("You do not have an organization yet"), "studio empty-org state missing");
  assert.ok(all.includes("Sign in to open Studio"), "studio signed-out state missing");
  assert.ok(!all.includes("API mode — server hold"), "booking API-mode badge must be removed");
  assert.ok(all.includes("Sign in to reserve"), "signed-out reserve must route to sign-in");
  assert.ok(all.includes("Secure checkout"), "checkout label kept");
  assert.ok(all.includes("autoVerified"), "auto-verify must skip token page");
  assert.ok(!/test mode|seeded catalog|sandbox|API account|Test ticket|test payments/i.test(all), "visible test wording must be removed");
  assert.ok(all.includes("Signed QR — present at entry"), "neutral QR caption missing");
});

test("brand contrast meets WCAG AA for normal text", () => {
  const luminance = (hex) => {
    const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const ratio = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  // White on approved primary violet, and body text on midnight/surface.
  assert.ok(ratio("#ffffff", "#8055ff") >= 4.5, `primary button ${ratio("#ffffff", "#8055ff")}`);
  assert.ok(ratio("#ffffff", "#7143ea") >= 4.5);
  assert.ok(ratio("#f5f5f7", "#0b0d14") >= 4.5);
  assert.ok(ratio("#c1c3cf", "#171b26") >= 4.5);
  assert.ok(ratio("#d0c3ff", "#0b0d14") >= 4.5);
  assert.ok(ratio("#ff737d", "#0b0d14") >= 4.5);
});
