import type {
  Category,
  Event,
  Occurrence,
  Organization,
  Venue,
} from "@/services/contracts";

/**
 * Canonical VENTORA demo fixture — the single source of truth for DEMO data.
 * Isolated under src/services/demo/: production data will come from the API
 * via an HTTP adapter implementing the same contracts. Nothing outside the
 * demo adapter (and tests) may import this file.
 *
 * All events, people, dates, prices and addresses are fictional.
 * Written spec wins over mockups: After Hours Live, 20 Feb 2027, 8:00 PM,
 * Rivermere Concert Hall, Standard $60 / VIP $120.
 */

export const demoCategories: Category[] = [
  { id: "music", slug: "music", label: "Music" },
  { id: "sports", slug: "sports", label: "Sports" },
  { id: "comedy", slug: "comedy", label: "Comedy" },
  { id: "arts", slug: "arts", label: "Arts & culture" },
  { id: "conferences", slug: "conferences", label: "Conferences" },
];

const TZ = "America/Los_Angeles";

const demoVenueBase: Omit<Venue, "description" | "capacityLabel" | "accessibilityNotes">[] = [
  {
    id: "venue-rivermere",
    slug: "rivermere-concert-hall",
    name: "Rivermere Concert Hall",
    city: "Lakeview",
    address: "245 Rivermere Ave, Lakeview",
    countryCode: "US",
    timeZone: TZ,
    image: {
      src: "/images/venues/rivermere-concert-hall-1024.webp",
      alt: "Rivermere Concert Hall at dusk, glass facade glowing violet (demo venue image)",
    },
  },
  {
    id: "venue-grand-city-arena",
    slug: "grand-city-arena",
    name: "Grand City Arena",
    city: "Lakeview",
    address: "1 Arena Way, Lakeview",
    countryCode: "US",
    timeZone: TZ,
  },
  {
    id: "venue-lantern-house",
    slug: "the-lantern-house",
    name: "The Lantern House",
    city: "Lakeview",
    address: "88 Lantern Lane, Lakeview",
    countryCode: "US",
    timeZone: TZ,
  },
  {
    id: "venue-summit",
    slug: "summit-convention-center",
    name: "Summit Convention Center",
    city: "Northgate",
    address: "400 Summit Blvd, Northgate",
    countryCode: "US",
    timeZone: TZ,
  },
  {
    id: "venue-velvet-room",
    slug: "the-velvet-room",
    name: "The Velvet Room",
    city: "Lakeview",
    address: "12 Velvet Court, Lakeview",
    countryCode: "US",
    timeZone: TZ,
  },
  {
    id: "venue-aurora-gallery",
    slug: "aurora-gallery",
    name: "Aurora Gallery",
    city: "Northgate",
    address: "7 Aurora Square, Northgate",
    countryCode: "US",
    timeZone: TZ,
  },
];

const demoOrganizerBase: Omit<Organization, "description" | "contactEmail" | "city">[] = [
  { id: "org-after-hours-touring", slug: "after-hours-touring", name: "After Hours Touring", status: "ACTIVE" },
  { id: "org-city-sports", slug: "city-sports-group", name: "City Sports Group", status: "ACTIVE" },
  { id: "org-lantern-presents", slug: "lantern-presents", name: "Lantern Presents", status: "ACTIVE" },
  { id: "org-design-forward", slug: "design-forward-collective", name: "Design Forward Collective", status: "ACTIVE" },
  { id: "org-aurora-arts", slug: "aurora-arts-trust", name: "Aurora Arts Trust", status: "ACTIVE" },
];

const usd = (dollars: number) => ({ amountMinor: dollars * 100, currency: "USD" });

/**
 * Event listings only. Date, venue and prices live on the occurrence below
 * (01_ARCHITECTURE.md: inventory is per occurrence). Each demo event has a
 * single occurrence for now; the model already supports several.
 */
const demoEventBase: Omit<Event, "description" | "policies">[] = [
  {
    id: "evt-after-hours-live",
    slug: "after-hours-live",
    title: "After Hours Live",
    categoryId: "music",
    organizerId: "org-after-hours-touring",
    image: {
      src: "/images/events/after-hours-live.webp",
      alt: "Singer performing under violet stage lights (demo event image)",
      focalPoint: "50% 35%",
    },
    trendingRank: 1,
  },
  {
    id: "evt-city-arena-finals",
    slug: "city-arena-finals",
    title: "City Arena Finals",
    categoryId: "sports",
    organizerId: "org-city-sports",
    image: {
      src: "/images/events/city-arena-finals.webp",
      alt: "Floodlit stadium pitch at night with crowd in the foreground (demo event image)",
      focalPoint: "50% 55%",
    },
    trendingRank: 2,
  },
  {
    id: "evt-the-comedy-room",
    slug: "the-comedy-room",
    title: "The Comedy Room",
    categoryId: "comedy",
    organizerId: "org-lantern-presents",
    image: {
      src: "/images/events/the-comedy-room.webp",
      alt: "Stand-up comedian with a microphone against a brick wall (demo event image)",
      focalPoint: "55% 30%",
    },
    trendingRank: 3,
  },
  {
    id: "evt-design-forward",
    slug: "design-forward",
    title: "Design Forward",
    categoryId: "conferences",
    organizerId: "org-design-forward",
    image: {
      src: "/images/events/design-forward.webp",
      alt: "Conference speaker presenting on a violet-lit stage (demo event image)",
      focalPoint: "45% 30%",
    },
    trendingRank: 4,
  },
  {
    id: "evt-midnight-jazz",
    slug: "midnight-jazz",
    title: "Midnight Jazz",
    categoryId: "music",
    organizerId: "org-lantern-presents",
    image: {
      src: "/images/events/midnight-jazz.webp",
      alt: "Jazz saxophonist performing in a warm, dim club (demo event image)",
      focalPoint: "50% 35%",
    },
    trendingRank: 5,
  },
  {
    id: "evt-aurora-art-week",
    slug: "aurora-art-week",
    title: "Aurora Art Week",
    categoryId: "arts",
    organizerId: "org-aurora-arts",
    image: {
      src: "/images/events/aurora-art-week.webp",
      alt: "Visitor viewing large colourful abstract paintings in a gallery (demo event image)",
      focalPoint: "45% 45%",
    },
    trendingRank: 6,
  },
];

export const demoOccurrences: Occurrence[] = [
  {
    id: "occ-after-hours-live",
    eventId: "evt-after-hours-live",
    venueId: "venue-rivermere",
    layoutVersionId: "layout-rivermere-v1",
    startsAtUtc: "2027-02-21T04:00:00Z", // Sat 20 Feb 2027, 8:00 PM America/Los_Angeles
    endsAtUtc: "2027-02-21T06:30:00Z",
    timeZone: TZ,
    currency: "USD",
    salesStatus: "ON_SALE",
    availability: "available",
    ticketTypes: [
      { id: "tier-ahl-standard", name: "Standard", kind: "RESERVED", unitPrice: usd(60), availableQuantity: null },
      { id: "tier-ahl-vip", name: "VIP", kind: "RESERVED", unitPrice: usd(120), availableQuantity: null },
    ],
  },
  {
    id: "occ-after-hours-live-2",
    eventId: "evt-after-hours-live",
    venueId: "venue-rivermere",
    layoutVersionId: "layout-rivermere-v1",
    startsAtUtc: "2027-02-22T03:00:00Z", // Sun 21 Feb 2027, 7:00 PM local (second demo date)
    endsAtUtc: "2027-02-22T05:30:00Z",
    timeZone: TZ,
    currency: "USD",
    salesStatus: "ON_SALE",
    availability: "low",
    ticketTypes: [
      { id: "tier-ahl2-standard", name: "Standard", kind: "RESERVED", unitPrice: usd(60), availableQuantity: null },
      { id: "tier-ahl2-vip", name: "VIP", kind: "RESERVED", unitPrice: usd(120), availableQuantity: null },
    ],
  },
  {
    id: "occ-city-arena-finals",
    eventId: "evt-city-arena-finals",
    venueId: "venue-grand-city-arena",
    layoutVersionId: null,
    startsAtUtc: "2027-02-22T02:00:00Z", // Sun 21 Feb 2027, 6:00 PM local
    endsAtUtc: "2027-02-22T05:00:00Z",
    timeZone: TZ,
    currency: "USD",
    salesStatus: "ON_SALE",
    availability: "available",
    ticketTypes: [
      { id: "tier-caf-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(69), availableQuantity: null },
      { id: "tier-caf-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(129), availableQuantity: null },
    ],
  },
  {
    id: "occ-the-comedy-room",
    eventId: "evt-the-comedy-room",
    venueId: "venue-lantern-house",
    layoutVersionId: null,
    startsAtUtc: "2027-02-27T04:30:00Z", // Fri 26 Feb 2027, 8:30 PM local
    endsAtUtc: "2027-02-27T06:00:00Z",
    timeZone: TZ,
    currency: "USD",
    salesStatus: "ON_SALE",
    availability: "available",
    ticketTypes: [
      { id: "tier-tcr-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(29), availableQuantity: null },
      { id: "tier-tcr-front", name: "Front row", kind: "GENERAL_ADMISSION", unitPrice: usd(49), availableQuantity: null },
    ],
  },
  {
    id: "occ-design-forward",
    eventId: "evt-design-forward",
    venueId: "venue-summit",
    layoutVersionId: null,
    startsAtUtc: "2027-03-04T17:00:00Z", // Thu 4 Mar 2027, 9:00 AM local
    endsAtUtc: "2027-03-05T01:00:00Z",
    timeZone: TZ,
    currency: "USD",
    salesStatus: "ON_SALE",
    availability: "available",
    ticketTypes: [
      { id: "tier-df-standard", name: "Standard pass", kind: "GENERAL_ADMISSION", unitPrice: usd(149), availableQuantity: null },
      { id: "tier-df-pro", name: "Pro pass", kind: "GENERAL_ADMISSION", unitPrice: usd(249), availableQuantity: null },
    ],
  },
  {
    id: "occ-midnight-jazz",
    eventId: "evt-midnight-jazz",
    venueId: "venue-velvet-room",
    layoutVersionId: "layout-velvet-room-v1",
    startsAtUtc: "2027-02-28T05:00:00Z", // Sat 27 Feb 2027, 9:00 PM local
    endsAtUtc: "2027-02-28T07:00:00Z",
    timeZone: TZ,
    currency: "USD",
    salesStatus: "ON_SALE",
    availability: "low",
    ticketTypes: [
      { id: "tier-mj-standard", name: "Standard", kind: "RESERVED", unitPrice: usd(45), availableQuantity: null },
      { id: "tier-mj-vip", name: "VIP table", kind: "RESERVED", unitPrice: usd(85), availableQuantity: null },
    ],
  },
  {
    id: "occ-aurora-art-week",
    eventId: "evt-aurora-art-week",
    venueId: "venue-aurora-gallery",
    layoutVersionId: null,
    startsAtUtc: "2027-03-06T18:00:00Z", // Sat 6 Mar 2027, 10:00 AM local
    endsAtUtc: "2027-03-07T02:00:00Z",
    timeZone: TZ,
    currency: "USD",
    salesStatus: "ON_SALE",
    availability: "available",
    ticketTypes: [
      { id: "tier-aaw-day", name: "Day pass", kind: "GENERAL_ADMISSION", unitPrice: usd(25), availableQuantity: null },
      { id: "tier-aaw-week", name: "Week pass", kind: "GENERAL_ADMISSION", unitPrice: usd(40), availableQuantity: null },
    ],
  },
];

/** Fictional descriptive copy merged into the base fixture records. */
const venueDetails: Record<string, Pick<Venue, "description" | "capacityLabel" | "accessibilityNotes">> = {
  "rivermere-concert-hall": { description: "A fictional mid-size concert hall with a raked floor, centre aisle and violet-lit glass foyer, created for the VENTORA demo catalog.", capacityLabel: "160 seats in the demo layout (rows A–H × 20)", accessibilityNotes: ["Step-free foyer entry (demo venue)", "Accessible seating can be requested from the organizer (demo)"] },
  "grand-city-arena": { description: "A fictional indoor arena used for the demo sports final, with general-admission zones rather than assigned seats.", capacityLabel: "General admission zones (demo)", accessibilityNotes: ["Step-free concourse (demo venue)"] },
  "the-lantern-house": { description: "A fictional intimate performance room for comedy and small gigs in the demo catalog.", capacityLabel: "General admission (demo)", accessibilityNotes: ["Ground-floor entry (demo venue)"] },
  "summit-convention-center": { description: "A fictional conference venue with a main stage and workshop rooms for the demo Design Forward event.", capacityLabel: "Conference passes (demo)", accessibilityNotes: ["Lift access to all floors (demo venue)"] },
  "the-velvet-room": { description: "A fictional late-night jazz club with reserved table seating in the demo catalog.", capacityLabel: "Reserved seating, demo layout rows A–H × 20", accessibilityNotes: ["Step-free entry via side door (demo venue)"] },
  "aurora-gallery": { description: "A fictional gallery space hosting the demo Aurora Art Week exhibition.", capacityLabel: "Timed day/week passes (demo)", accessibilityNotes: ["Step-free galleries (demo venue)"] },
};
export const demoVenues: Venue[] = demoVenueBase.map((venue) => ({ ...venue, ...venueDetails[venue.slug] }));

const organizerDetails: Record<string, Pick<Organization, "description" | "contactEmail" | "city">> = {
  "after-hours-touring": { description: "Fictional touring promoter behind the After Hours Live demo shows.", contactEmail: "hello@after-hours-touring.example.com", city: "Lakeview" },
  "city-sports-group": { description: "Fictional sports events group behind the City Arena Finals demo.", contactEmail: "events@city-sports.example.com", city: "Lakeview" },
  "lantern-presents": { description: "Fictional small-venue promoter for comedy and jazz demo nights.", contactEmail: "bookings@lantern-presents.example.com", city: "Lakeview" },
  "design-forward-collective": { description: "Fictional design conference collective behind Design Forward.", contactEmail: "team@design-forward.example.com", city: "Northgate" },
  "aurora-arts-trust": { description: "Fictional arts trust behind the Aurora Art Week demo exhibition.", contactEmail: "visit@aurora-arts.example.com", city: "Northgate" },
};
export const demoOrganizers: Organization[] = demoOrganizerBase.map((org) => ({ ...org, ...organizerDetails[org.slug] }));

const demoPolicies = {
  refund: "Demo policy: in a live deployment, refunds follow the organizer policy shown before payment. No real tickets or refunds exist in this demo.",
  transfer: "Demo policy: ticket transfer rules would be set by the organizer and enforced by the backend. Nothing can be transferred in this demo.",
  entry: "Demo policy: doors open one hour before the listed start time. Demo tickets are not valid for entry anywhere.",
};
const eventDescriptions: Record<string, string> = {
  "after-hours-live": "A captivating live performance blending indie, electronic and soul, as After Hours brings their signature sound to Rivermere for two demo nights. Reserved seating: VIP rows A–B, Standard rows C–H.",
  "city-arena-finals": "The fictional City Arena Finals: a championship night under the lights with general-admission zones and a premium viewing deck. No assigned seats for this demo event.",
  "the-comedy-room": "A fictional stand-up night at The Lantern House — four demo comedians, one brick wall, general admission with a front-row ticket type.",
  "design-forward": "A fictional one-day design conference on product, brand and AI-assisted workflows, with standard and pro demo passes.",
  "midnight-jazz": "A fictional late set at The Velvet Room: reserved seats, low light and a quartet that only exists in this demo catalog.",
  "aurora-art-week": "A fictional week of large-scale abstract painting at Aurora Gallery, with day and week demo passes.",
};
export const demoEvents: Event[] = demoEventBase.map((event) => ({
  ...event,
  description: eventDescriptions[event.slug],
  policies: demoPolicies,
}));
