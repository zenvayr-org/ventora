import type {
  EventCategory,
  EventSummary,
  Organizer,
  Venue,
} from "@/services/contracts";

/**
 * Canonical VENTORA demo fixture — the single source of truth for demo data.
 * All events, people, dates, prices and addresses are fictional.
 * Written spec wins over mockups: After Hours Live, 20 Feb 2027, 8:00 PM,
 * Rivermere Concert Hall, Standard $60 / VIP $120.
 */

export const demoCategories: EventCategory[] = [
  { id: "music", label: "Music" },
  { id: "sports", label: "Sports" },
  { id: "comedy", label: "Comedy" },
  { id: "arts", label: "Arts & culture" },
  { id: "conferences", label: "Conferences" },
];

export const demoVenues: Venue[] = [
  {
    id: "venue-rivermere",
    slug: "rivermere-concert-hall",
    name: "Rivermere Concert Hall",
    city: "Lakeview",
    address: "245 Rivermere Ave, Lakeview",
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
  },
  {
    id: "venue-lantern-house",
    slug: "the-lantern-house",
    name: "The Lantern House",
    city: "Lakeview",
    address: "88 Lantern Lane, Lakeview",
  },
  {
    id: "venue-summit",
    slug: "summit-convention-center",
    name: "Summit Convention Center",
    city: "Northgate",
    address: "400 Summit Blvd, Northgate",
  },
  {
    id: "venue-velvet-room",
    slug: "the-velvet-room",
    name: "The Velvet Room",
    city: "Lakeview",
    address: "12 Velvet Court, Lakeview",
  },
  {
    id: "venue-aurora-gallery",
    slug: "aurora-gallery",
    name: "Aurora Gallery",
    city: "Northgate",
    address: "7 Aurora Square, Northgate",
  },
];

export const demoOrganizers: Organizer[] = [
  { id: "org-after-hours-touring", slug: "after-hours-touring", name: "After Hours Touring" },
  { id: "org-city-sports", slug: "city-sports-group", name: "City Sports Group" },
  { id: "org-lantern-presents", slug: "lantern-presents", name: "Lantern Presents" },
  { id: "org-design-forward", slug: "design-forward-collective", name: "Design Forward Collective" },
  { id: "org-aurora-arts", slug: "aurora-arts-trust", name: "Aurora Arts Trust" },
];

const usd = (dollars: number) => ({ amountMinor: dollars * 100, currency: "USD" });
const TZ = "America/Los_Angeles";

export const demoEvents: EventSummary[] = [
  {
    id: "evt-after-hours-live",
    slug: "after-hours-live",
    title: "After Hours Live",
    categoryId: "music",
    startsAtUtc: "2027-02-21T04:00:00Z", // Sat 20 Feb 2027, 8:00 PM America/Los_Angeles
    timeZone: TZ,
    venueId: "venue-rivermere",
    organizerId: "org-after-hours-touring",
    image: {
      src: "/images/events/after-hours-live.webp",
      alt: "Singer performing under violet stage lights (demo event image)",
      focalPoint: "50% 35%",
    },
    tiers: [
      { id: "tier-ahl-standard", name: "Standard", price: usd(60), kind: "reserved" },
      { id: "tier-ahl-vip", name: "VIP", price: usd(120), kind: "reserved" },
    ],
    trendingRank: 1,
    availability: "available",
  },
  {
    id: "evt-city-arena-finals",
    slug: "city-arena-finals",
    title: "City Arena Finals",
    categoryId: "sports",
    startsAtUtc: "2027-02-22T02:00:00Z", // Sun 21 Feb 2027, 6:00 PM local
    timeZone: TZ,
    venueId: "venue-grand-city-arena",
    organizerId: "org-city-sports",
    image: {
      src: "/images/events/city-arena-finals.webp",
      alt: "Floodlit stadium pitch at night with crowd in the foreground (demo event image)",
      focalPoint: "50% 55%",
    },
    tiers: [
      { id: "tier-caf-general", name: "General admission", price: usd(69), kind: "general-admission" },
      { id: "tier-caf-premium", name: "Premium", price: usd(129), kind: "general-admission" },
    ],
    trendingRank: 2,
    availability: "available",
  },
  {
    id: "evt-the-comedy-room",
    slug: "the-comedy-room",
    title: "The Comedy Room",
    categoryId: "comedy",
    startsAtUtc: "2027-02-27T04:30:00Z", // Fri 26 Feb 2027, 8:30 PM local
    timeZone: TZ,
    venueId: "venue-lantern-house",
    organizerId: "org-lantern-presents",
    image: {
      src: "/images/events/the-comedy-room.webp",
      alt: "Stand-up comedian with a microphone against a brick wall (demo event image)",
      focalPoint: "55% 30%",
    },
    tiers: [
      { id: "tier-tcr-general", name: "General admission", price: usd(29), kind: "general-admission" },
      { id: "tier-tcr-front", name: "Front row", price: usd(49), kind: "general-admission" },
    ],
    trendingRank: 3,
    availability: "available",
  },
  {
    id: "evt-design-forward",
    slug: "design-forward",
    title: "Design Forward",
    categoryId: "conferences",
    startsAtUtc: "2027-03-04T17:00:00Z", // Thu 4 Mar 2027, 9:00 AM local
    timeZone: TZ,
    venueId: "venue-summit",
    organizerId: "org-design-forward",
    image: {
      src: "/images/events/design-forward.webp",
      alt: "Conference speaker presenting on a violet-lit stage (demo event image)",
      focalPoint: "45% 30%",
    },
    tiers: [
      { id: "tier-df-standard", name: "Standard pass", price: usd(149), kind: "general-admission" },
      { id: "tier-df-pro", name: "Pro pass", price: usd(249), kind: "general-admission" },
    ],
    trendingRank: 4,
    availability: "available",
  },
  {
    id: "evt-midnight-jazz",
    slug: "midnight-jazz",
    title: "Midnight Jazz",
    categoryId: "music",
    startsAtUtc: "2027-02-28T05:00:00Z", // Sat 27 Feb 2027, 9:00 PM local
    timeZone: TZ,
    venueId: "venue-velvet-room",
    organizerId: "org-lantern-presents",
    image: {
      src: "/images/events/midnight-jazz.webp",
      alt: "Jazz saxophonist performing in a warm, dim club (demo event image)",
      focalPoint: "50% 35%",
    },
    tiers: [
      { id: "tier-mj-standard", name: "Standard", price: usd(45), kind: "reserved" },
      { id: "tier-mj-vip", name: "VIP table", price: usd(85), kind: "reserved" },
    ],
    trendingRank: 5,
    availability: "low",
  },
  {
    id: "evt-aurora-art-week",
    slug: "aurora-art-week",
    title: "Aurora Art Week",
    categoryId: "arts",
    startsAtUtc: "2027-03-06T18:00:00Z", // Sat 6 Mar 2027, 10:00 AM local
    timeZone: TZ,
    venueId: "venue-aurora-gallery",
    organizerId: "org-aurora-arts",
    image: {
      src: "/images/events/aurora-art-week.webp",
      alt: "Visitor viewing large colourful abstract paintings in a gallery (demo event image)",
      focalPoint: "45% 45%",
    },
    tiers: [
      { id: "tier-aaw-day", name: "Day pass", price: usd(25), kind: "general-admission" },
      { id: "tier-aaw-week", name: "Week pass", price: usd(40), kind: "general-admission" },
    ],
    trendingRank: 6,
    availability: "available",
  },
];
