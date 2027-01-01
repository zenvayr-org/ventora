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
      src: "/images/ventora/venues/rivermere-concert-hall.webp",
      alt: "Rivermere Concert Hall at dusk, glass facade glowing violet (venue image)",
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
    image: { src: "/images/ventora/venues/grand-city-arena.webp", alt: "Modern illuminated sports arena exterior at twilight." },
  },
  {
    id: "venue-lantern-house",
    slug: "the-lantern-house",
    name: "The Lantern House",
    city: "Lakeview",
    address: "88 Lantern Lane, Lakeview",
    countryCode: "US",
    timeZone: TZ,
    image: { src: "/images/ventora/venues/the-lantern-house.webp", alt: "Warm brick performance venue entrance, illuminated at evening." },
  },
  {
    id: "venue-summit",
    slug: "summit-convention-center",
    name: "Summit Convention Center",
    city: "Northgate",
    address: "400 Summit Blvd, Northgate",
    countryCode: "US",
    timeZone: TZ,
    image: { src: "/images/ventora/venues/summit-convention-center.webp", alt: "Contemporary glass convention center exterior at blue hour." },
  },
  {
    id: "venue-velvet-room",
    slug: "the-velvet-room",
    name: "The Velvet Room",
    city: "Lakeview",
    address: "12 Velvet Court, Lakeview",
    countryCode: "US",
    timeZone: TZ,
    image: { src: "/images/ventora/venues/venue-alternate.webp", alt: "Venue exterior at dusk" },
  },
  {
    id: "venue-aurora-gallery",
    slug: "aurora-gallery",
    name: "Aurora Gallery",
    city: "Northgate",
    address: "7 Aurora Square, Northgate",
    countryCode: "US",
    timeZone: TZ,
    image: { src: "/images/ventora/venues/aurora-gallery.webp", alt: "Contemporary art gallery exterior with glowing windows and geometric facade." },
  },
  {
    id: "venue-blue-note-theater",
    slug: "the-blue-note-theater",
    name: "The Blue Note Theater",
    city: "Lakeview",
    address: "210 Blue Note Ave, Lakeview",
    countryCode: "US",
    timeZone: TZ,
    image: { src: "/images/ventora/venues/the-blue-note-theater.webp", alt: "Elegant Art Deco theater exterior, warm lights against a blue evening sky." },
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
      src: "/images/ventora/events/after-hours-live.webp",
      alt: "Singer performing under violet stage lights (event image)",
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
      src: "/images/ventora/events/city-arena-finals.webp",
      alt: "Floodlit stadium pitch at night with crowd in the foreground (event image)",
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
      src: "/images/ventora/events/the-comedy-room.webp",
      alt: "Stand-up comedian with a microphone against a brick wall (event image)",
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
      src: "/images/ventora/events/design-forward.webp",
      alt: "Conference speaker presenting on a violet-lit stage (event image)",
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
      src: "/images/ventora/events/midnight-jazz.webp",
      alt: "Jazz saxophonist performing in a warm, dim club (event image)",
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
      src: "/images/ventora/events/aurora-art-week.webp",
      alt: "Visitor viewing large colourful abstract paintings in a gallery (event image)",
      focalPoint: "45% 45%",
    },
    trendingRank: 6,
  },
  {
    id: "evt-canvas-after-dark", slug: "canvas-after-dark", title: "Canvas After Dark",
    categoryId: "arts", organizerId: "org-aurora-arts",
    image: { src: "/images/ventora/events/canvas-after-dark.webp", alt: "Audience silhouettes inside a luminous blue digital art installation.", focalPoint: "50% 40%" },
    trendingRank: 7,
  },
  {
    id: "evt-modern-forms-exhibition", slug: "modern-forms-exhibition", title: "Modern Forms Exhibition",
    categoryId: "arts", organizerId: "org-aurora-arts",
    image: { src: "/images/ventora/events/modern-forms-exhibition.webp", alt: "Abstract ceramic and stone sculptures displayed in a warm museum gallery.", focalPoint: "50% 40%" },
    trendingRank: 8,
  },
  {
    id: "evt-city-dance-festival", slug: "city-dance-festival", title: "City Dance Festival",
    categoryId: "arts", organizerId: "org-aurora-arts",
    image: { src: "/images/ventora/events/city-dance-festival.webp", alt: "Contemporary dancers performing on a theatrical purple-lit stage.", focalPoint: "50% 40%" },
    trendingRank: 9,
  },
  {
    id: "evt-heritage-makers-fair", slug: "heritage-makers-fair", title: "Heritage Makers Fair",
    categoryId: "arts", organizerId: "org-aurora-arts",
    image: { src: "/images/ventora/events/heritage-makers-fair.webp", alt: "Artisan presenting ceramic work at a warmly lit craft fair.", focalPoint: "50% 40%" },
    trendingRank: 10,
  },
  {
    id: "evt-laugh-lines-live", slug: "laugh-lines-live", title: "Laugh Lines Live",
    categoryId: "comedy", organizerId: "org-lantern-presents",
    image: { src: "/images/ventora/events/laugh-lines-live.webp", alt: "Smiling stand-up comedian performing in a small comedy venue.", focalPoint: "50% 40%" },
    trendingRank: 11,
  },
  {
    id: "evt-punchline-lab", slug: "punchline-lab", title: "Punchline Lab",
    categoryId: "comedy", organizerId: "org-lantern-presents",
    image: { src: "/images/ventora/events/punchline-lab.webp", alt: "Comedian holding a microphone under cool teal stage lighting.", focalPoint: "50% 40%" },
    trendingRank: 12,
  },
  {
    id: "evt-stand-up-after-hours", slug: "stand-up-after-hours", title: "Stand-Up After Hours",
    categoryId: "comedy", organizerId: "org-lantern-presents",
    image: { src: "/images/ventora/events/stand-up-after-hours.webp", alt: "Comedian performing before a lively audience under red and purple lights.", focalPoint: "50% 40%" },
    trendingRank: 13,
  },
  {
    id: "evt-improv-junction", slug: "improv-junction", title: "Improv Junction",
    categoryId: "comedy", organizerId: "org-lantern-presents",
    image: { src: "/images/ventora/events/improv-junction.webp", alt: "Comedy improv ensemble reacting to a funny moment on stage.", focalPoint: "50% 40%" },
    trendingRank: 14,
  },
  {
    id: "evt-futurestack-summit", slug: "futurestack-summit", title: "FutureStack Summit",
    categoryId: "conferences", organizerId: "org-design-forward",
    image: { src: "/images/ventora/events/futurestack-summit.webp", alt: "Technology conference auditorium with teal abstract screen graphics.", focalPoint: "50% 40%" },
    trendingRank: 15,
  },
  {
    id: "evt-founders-exchange", slug: "founders-exchange", title: "Founders Exchange",
    categoryId: "conferences", organizerId: "org-design-forward",
    image: { src: "/images/ventora/events/founders-exchange.webp", alt: "Entrepreneurs holding a panel conversation on a conference stage.", focalPoint: "50% 40%" },
    trendingRank: 16,
  },
  {
    id: "evt-creative-tech-forum", slug: "creative-tech-forum", title: "Creative Tech Forum",
    categoryId: "conferences", organizerId: "org-design-forward",
    image: { src: "/images/ventora/events/creative-tech-forum.webp", alt: "Attendees exploring a glowing interactive digital exhibit.", focalPoint: "50% 40%" },
    trendingRank: 17,
  },
  {
    id: "evt-sustainability-next", slug: "sustainability-next", title: "Sustainability Next",
    categoryId: "conferences", organizerId: "org-design-forward",
    image: { src: "/images/ventora/events/sustainability-next.webp", alt: "Conference speaker on a modern stage with green plants and warm materials.", focalPoint: "50% 40%" },
    trendingRank: 18,
  },
  {
    id: "evt-neon-vale-live", slug: "neon-vale-live", title: "Neon Vale Live",
    categoryId: "music", organizerId: "org-after-hours-touring",
    image: { src: "/images/ventora/events/neon-vale-live.webp", alt: "Indie band performing on a vivid magenta and blue stage.", focalPoint: "50% 40%" },
    trendingRank: 19,
  },
  {
    id: "evt-strings-at-dusk", slug: "strings-at-dusk", title: "Strings at Dusk",
    categoryId: "music", organizerId: "org-after-hours-touring",
    image: { src: "/images/ventora/events/strings-at-dusk.webp", alt: "String quartet performing in a golden-lit concert hall.", focalPoint: "50% 40%" },
    trendingRank: 20,
  },
  {
    id: "evt-rhythm-district", slug: "rhythm-district", title: "Rhythm District",
    categoryId: "music", organizerId: "org-after-hours-touring",
    image: { src: "/images/ventora/events/rhythm-district.webp", alt: "Percussionist and electronic musician performing before a crowd.", focalPoint: "50% 40%" },
    trendingRank: 21,
  },
  {
    id: "evt-riverside-classic", slug: "riverside-classic", title: "Riverside Classic",
    categoryId: "sports", organizerId: "org-city-sports",
    image: { src: "/images/ventora/events/riverside-classic.webp", alt: "Basketball players competing on an indoor arena court.", focalPoint: "50% 40%" },
    trendingRank: 22,
  },
  {
    id: "evt-metro-cup", slug: "metro-cup", title: "Metro Cup",
    categoryId: "sports", organizerId: "org-city-sports",
    image: { src: "/images/ventora/events/metro-cup.webp", alt: "Tennis player striking a ball on a sunlit court.", focalPoint: "50% 40%" },
    trendingRank: 23,
  },
  {
    id: "evt-grand-city-track-invitational", slug: "grand-city-track-invitational", title: "Grand City Track Invitational",
    categoryId: "sports", organizerId: "org-city-sports",
    image: { src: "/images/ventora/events/grand-city-track-invitational.webp", alt: "Track athletes racing beneath stadium floodlights.", focalPoint: "50% 40%" },
    trendingRank: 24,
  },
  {
    id: "evt-court-kings-open", slug: "court-kings-open", title: "Court Kings Open",
    categoryId: "sports", organizerId: "org-city-sports",
    image: { src: "/images/ventora/events/court-kings-open.webp", alt: "Volleyball athletes jumping at a net in a packed indoor arena.", focalPoint: "50% 40%" },
    trendingRank: 25,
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
  {
    id: "occ-canvas-after-dark", eventId: "evt-canvas-after-dark", venueId: "venue-aurora-gallery",
    layoutVersionId: null, startsAtUtc: "2027-03-06T03:00:00Z", endsAtUtc: "2027-03-06T05:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-canvas-after-dark-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(45), availableQuantity: null }, { id: "tier-canvas-after-dark-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(81), availableQuantity: null }],
  },
  {
    id: "occ-modern-forms-exhibition", eventId: "evt-modern-forms-exhibition", venueId: "venue-aurora-gallery",
    layoutVersionId: null, startsAtUtc: "2027-03-13T22:00:00Z", endsAtUtc: "2027-03-14T00:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-modern-forms-exhibition-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(28), availableQuantity: null }, { id: "tier-modern-forms-exhibition-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(50), availableQuantity: null }],
  },
  {
    id: "occ-city-dance-festival", eventId: "evt-city-dance-festival", venueId: "venue-blue-note-theater",
    layoutVersionId: null, startsAtUtc: "2027-03-22T01:30:00Z", endsAtUtc: "2027-03-22T03:30:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-city-dance-festival-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(55), availableQuantity: null }, { id: "tier-city-dance-festival-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(99), availableQuantity: null }],
  },
  {
    id: "occ-heritage-makers-fair", eventId: "evt-heritage-makers-fair", venueId: "venue-summit",
    layoutVersionId: null, startsAtUtc: "2027-04-04T18:00:00Z", endsAtUtc: "2027-04-04T22:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-heritage-makers-fair-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(24), availableQuantity: null }, { id: "tier-heritage-makers-fair-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(43), availableQuantity: null }],
  },
  {
    id: "occ-laugh-lines-live", eventId: "evt-laugh-lines-live", venueId: "venue-lantern-house",
    layoutVersionId: null, startsAtUtc: "2027-03-07T03:30:00Z", endsAtUtc: "2027-03-07T05:30:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-laugh-lines-live-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(35), availableQuantity: null }, { id: "tier-laugh-lines-live-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(63), availableQuantity: null }],
  },
  {
    id: "occ-punchline-lab", eventId: "evt-punchline-lab", venueId: "venue-lantern-house",
    layoutVersionId: null, startsAtUtc: "2027-03-15T03:00:00Z", endsAtUtc: "2027-03-15T05:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-punchline-lab-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(25), availableQuantity: null }, { id: "tier-punchline-lab-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(45), availableQuantity: null }],
  },
  {
    id: "occ-stand-up-after-hours", eventId: "evt-stand-up-after-hours", venueId: "venue-blue-note-theater",
    layoutVersionId: null, startsAtUtc: "2027-03-28T04:00:00Z", endsAtUtc: "2027-03-28T06:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-stand-up-after-hours-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(39), availableQuantity: null }, { id: "tier-stand-up-after-hours-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(70), availableQuantity: null }],
  },
  {
    id: "occ-improv-junction", eventId: "evt-improv-junction", venueId: "venue-lantern-house",
    layoutVersionId: null, startsAtUtc: "2027-04-11T02:00:00Z", endsAtUtc: "2027-04-11T04:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-improv-junction-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(32), availableQuantity: null }, { id: "tier-improv-junction-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(58), availableQuantity: null }],
  },
  {
    id: "occ-futurestack-summit", eventId: "evt-futurestack-summit", venueId: "venue-summit",
    layoutVersionId: null, startsAtUtc: "2027-03-12T17:00:00Z", endsAtUtc: "2027-03-13T00:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-futurestack-summit-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(189), availableQuantity: null }, { id: "tier-futurestack-summit-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(340), availableQuantity: null }],
  },
  {
    id: "occ-founders-exchange", eventId: "evt-founders-exchange", venueId: "venue-summit",
    layoutVersionId: null, startsAtUtc: "2027-03-20T17:00:00Z", endsAtUtc: "2027-03-20T22:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-founders-exchange-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(99), availableQuantity: null }, { id: "tier-founders-exchange-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(178), availableQuantity: null }],
  },
  {
    id: "occ-creative-tech-forum", eventId: "evt-creative-tech-forum", venueId: "venue-summit",
    layoutVersionId: null, startsAtUtc: "2027-04-02T17:00:00Z", endsAtUtc: "2027-04-02T23:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-creative-tech-forum-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(119), availableQuantity: null }, { id: "tier-creative-tech-forum-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(214), availableQuantity: null }],
  },
  {
    id: "occ-sustainability-next", eventId: "evt-sustainability-next", venueId: "venue-summit",
    layoutVersionId: null, startsAtUtc: "2027-04-16T16:30:00Z", endsAtUtc: "2027-04-16T22:30:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-sustainability-next-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(129), availableQuantity: null }, { id: "tier-sustainability-next-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(232), availableQuantity: null }],
  },
  {
    id: "occ-neon-vale-live", eventId: "evt-neon-vale-live", venueId: "venue-rivermere",
    layoutVersionId: "layout-rivermere-v1", startsAtUtc: "2027-03-20T02:30:00Z", endsAtUtc: "2027-03-20T04:30:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-neon-vale-live-standard", name: "Standard", kind: "RESERVED", unitPrice: usd(69), availableQuantity: null }, { id: "tier-neon-vale-live-vip", name: "VIP", kind: "RESERVED", unitPrice: usd(124), availableQuantity: null }],
  },
  {
    id: "occ-strings-at-dusk", eventId: "evt-strings-at-dusk", venueId: "venue-rivermere",
    layoutVersionId: "layout-rivermere-v1", startsAtUtc: "2027-03-29T01:00:00Z", endsAtUtc: "2027-03-29T03:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-strings-at-dusk-standard", name: "Standard", kind: "RESERVED", unitPrice: usd(49), availableQuantity: null }, { id: "tier-strings-at-dusk-vip", name: "VIP", kind: "RESERVED", unitPrice: usd(88), availableQuantity: null }],
  },
  {
    id: "occ-rhythm-district", eventId: "evt-rhythm-district", venueId: "venue-rivermere",
    layoutVersionId: "layout-rivermere-v1", startsAtUtc: "2027-04-10T04:00:00Z", endsAtUtc: "2027-04-10T07:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-rhythm-district-standard", name: "Standard", kind: "RESERVED", unitPrice: usd(75), availableQuantity: null }, { id: "tier-rhythm-district-vip", name: "VIP", kind: "RESERVED", unitPrice: usd(135), availableQuantity: null }],
  },
  {
    id: "occ-riverside-classic", eventId: "evt-riverside-classic", venueId: "venue-grand-city-arena",
    layoutVersionId: null, startsAtUtc: "2027-03-08T01:00:00Z", endsAtUtc: "2027-03-08T03:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-riverside-classic-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(79), availableQuantity: null }, { id: "tier-riverside-classic-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(142), availableQuantity: null }],
  },
  {
    id: "occ-metro-cup", eventId: "evt-metro-cup", venueId: "venue-grand-city-arena",
    layoutVersionId: null, startsAtUtc: "2027-03-22T21:00:00Z", endsAtUtc: "2027-03-23T00:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-metro-cup-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(55), availableQuantity: null }, { id: "tier-metro-cup-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(99), availableQuantity: null }],
  },
  {
    id: "occ-grand-city-track-invitational", eventId: "evt-grand-city-track-invitational", venueId: "venue-grand-city-arena",
    layoutVersionId: null, startsAtUtc: "2027-04-03T22:00:00Z", endsAtUtc: "2027-04-04T01:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-grand-city-track-invitational-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(35), availableQuantity: null }, { id: "tier-grand-city-track-invitational-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(63), availableQuantity: null }],
  },
  {
    id: "occ-court-kings-open", eventId: "evt-court-kings-open", venueId: "venue-grand-city-arena",
    layoutVersionId: null, startsAtUtc: "2027-04-18T23:00:00Z", endsAtUtc: "2027-04-19T01:00:00Z",
    timeZone: TZ, currency: "USD", salesStatus: "ON_SALE", availability: "available",
    ticketTypes: [{ id: "tier-court-kings-open-general", name: "General admission", kind: "GENERAL_ADMISSION", unitPrice: usd(49), availableQuantity: null }, { id: "tier-court-kings-open-premium", name: "Premium", kind: "GENERAL_ADMISSION", unitPrice: usd(88), availableQuantity: null }],
  },
];

/** Fictional descriptive copy merged into the base fixture records. */
const venueDetails: Record<string, Pick<Venue, "description" | "capacityLabel" | "accessibilityNotes">> = {
  "rivermere-concert-hall": { description: "A mid-size concert hall with a raked floor, centre aisle and violet-lit glass foyer, created for the VENTORA catalog.", capacityLabel: "160 seats in the layout (rows A–H × 20)", accessibilityNotes: ["Step-free foyer entry (venue)", "Accessible seating can be requested from the organizer "] },
  "grand-city-arena": { description: "A indoor arena used for the sports final, with general-admission zones rather than assigned seats.", capacityLabel: "General admission zones ", accessibilityNotes: ["Step-free concourse (venue)"] },
  "the-lantern-house": { description: "A intimate performance room for comedy and small gigs in the catalog.", capacityLabel: "General admission ", accessibilityNotes: ["Ground-floor entry (venue)"] },
  "summit-convention-center": { description: "A conference venue with a main stage and workshop rooms for the Design Forward event.", capacityLabel: "Conference passes ", accessibilityNotes: ["Lift access to all floors (venue)"] },
  "the-velvet-room": { description: "A late-night jazz club with reserved table seating in the catalog.", capacityLabel: "Reserved seating, layout rows A–H × 20", accessibilityNotes: ["Step-free entry via side door (venue)"] },
  "the-blue-note-theater": { description: "An Art Deco theater for dance, comedy and late-night music.", capacityLabel: "General admission ", accessibilityNotes: ["Step-free foyer entry (venue)"] },
  "aurora-gallery": { description: "A gallery space hosting the Aurora Art Week exhibition.", capacityLabel: "Timed day/week passes ", accessibilityNotes: ["Step-free galleries (venue)"] },
};
export const demoVenues: Venue[] = demoVenueBase.map((venue) => ({ ...venue, ...venueDetails[venue.slug] }));

const organizerDetails: Record<string, Pick<Organization, "description" | "contactEmail" | "city">> = {
  "after-hours-touring": { description: "touring promoter behind the After Hours Live shows.", contactEmail: "hello@after-hours-touring.example.com", city: "Lakeview" },
  "city-sports-group": { description: "sports events group behind the City Arena Finals.", contactEmail: "events@city-sports.example.com", city: "Lakeview" },
  "lantern-presents": { description: "small-venue promoter for comedy and jazz nights.", contactEmail: "bookings@lantern-presents.example.com", city: "Lakeview" },
  "design-forward-collective": { description: "design conference collective behind Design Forward.", contactEmail: "team@design-forward.example.com", city: "Northgate" },
  "aurora-arts-trust": { description: "arts trust behind the Aurora Art Week exhibition.", contactEmail: "visit@aurora-arts.example.com", city: "Northgate" },
};
export const demoOrganizers: Organization[] = demoOrganizerBase.map((org) => ({ ...org, ...organizerDetails[org.slug] }));

const demoPolicies = {
  refund: "policy: in a live deployment, refunds follow the organizer policy shown before payment. No real tickets or refunds exist in this.",
  transfer: "policy: ticket transfer rules would be set by the organizer and enforced by the backend. Nothing can be transferred in this.",
  entry: "policy: doors open one hour before the listed start time. tickets are present at entry anywhere.",
};
const eventDescriptions: Record<string, string> = {
  "after-hours-live": "A captivating live performance blending indie, electronic and soul, as After Hours brings their signature sound to Rivermere for two nights. Reserved seating: VIP rows A–B, Standard rows C–H.",
  "city-arena-finals": "The City Arena Finals: a championship night under the lights with general-admission zones and a premium viewing deck. No assigned seats for this event.",
  "the-comedy-room": "A stand-up night at The Lantern House — four comedians, one brick wall, general admission with a front-row ticket type.",
  "design-forward": "A one-day design conference on product, brand and AI-assisted workflows, with standard and pro passes.",
  "midnight-jazz": "A late set at The Velvet Room: reserved seats, low light and a quartet that only exists in this catalog.",
  "aurora-art-week": "A week of large-scale abstract painting at Aurora Gallery, with day and week passes.",
  "canvas-after-dark": "Step inside an immersive digital art installation with light, color and atmospheric sound.",
  "modern-forms-exhibition": "Discover contemporary sculpture, ceramics and thoughtfully presented abstract forms.",
  "city-dance-festival": "An evening of expressive contemporary dance featuring a fictional ensemble and varied choreography.",
  "heritage-makers-fair": "Meet fictional artisan makers and explore ceramics, textiles and handmade design in a curated market.",
  "laugh-lines-live": "Enjoy observational comedy and storytelling in an intimate performance space.",
  "punchline-lab": "A showcase of experimental routines and new comedic voices in a cozy black-box stage.",
  "stand-up-after-hours": "A late-evening live comedy showcase with energetic performances and an intimate audience.",
  "improv-junction": "A playful ensemble performs improvised scenes inspired by audience suggestions.",
  "futurestack-summit": "Talks and demonstrations about software engineering, cloud technology and practical AI.",
  "founders-exchange": "Panel discussions and networking for fictional early-stage founders and product builders.",
  "creative-tech-forum": "Explore interactive experiences, digital media and creative technology through talks and demonstrations.",
  "sustainability-next": "A one-day forum on responsible design and practical sustainability initiatives.",
  "neon-vale-live": "An energetic fictional indie band brings layered guitars and atmospheric electronic textures to the stage.",
  "strings-at-dusk": "A refined string quartet program in a warm concert hall with classical and original arrangements.",
  "rhythm-district": "A fictional live percussion and electronic performance with energetic rhythms and immersive lighting.",
  "riverside-classic": "A lively fictional indoor basketball showcase featuring competitive teams.",
  "metro-cup": "A fictional tennis competition featuring exciting matches and a vibrant sporting atmosphere.",
  "grand-city-track-invitational": "A fictional athletics invitational with track races and an energetic stadium audience.",
  "court-kings-open": "A fictional indoor volleyball showcase with fast-paced rallies and enthusiastic spectators.",
};
export const demoEvents: Event[] = demoEventBase.map((event) => ({
  ...event,
  description: eventDescriptions[event.slug],
  policies: demoPolicies,
}));
