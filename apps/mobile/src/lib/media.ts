import { config } from './config';

// Venue fallback mapping mirrored from the web adapter (src/services/api-adapter.ts).
const VENUE_FALLBACK: Record<string, string> = {
  'aurora-gallery': '/images/ventora/venues/aurora-gallery.webp',
  'grand-city-arena': '/images/ventora/venues/grand-city-arena.webp',
  'rivermere-concert-hall': '/images/ventora/venues/rivermere-concert-hall.webp',
  'the-lantern-house': '/images/ventora/venues/the-lantern-house.webp',
  'summit-conference-centre': '/images/ventora/venues/summit-conference-centre.webp',
  'the-blue-note-theater': '/images/ventora/venues/the-blue-note-theater.webp',
  'the-velvet-room': '/images/ventora/venues/venue-alternate.webp',
};
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function resolveMedia(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('/')) return `${config.webOrigin}${url}`;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    const webHost = new URL(config.webOrigin).hostname;
    if (u.hostname !== webHost && !u.hostname.endsWith('.vercel.app')) return null;
    return url;
  } catch { return null; }
}
export function eventCover(e: { slug: string; cover_url: string | null }): string | null {
  return resolveMedia(e.cover_url)
    ?? (SLUG_RE.test(e.slug) ? `${config.webOrigin}/images/ventora/events/${e.slug}.webp` : null);
}
export function venueImage(v: { slug: string; media_url: string | null }): string | null {
  return resolveMedia(v.media_url)
    ?? (VENUE_FALLBACK[v.slug] ? `${config.webOrigin}${VENUE_FALLBACK[v.slug]}` : null);
}
export function formatMoney(minor: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(minor / 100);
  } catch { return `${currency} ${(minor / 100).toFixed(2)}`; }
}
export function formatWhen(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
      hour: 'numeric', minute: '2-digit', timeZone, timeZoneName: 'short',
    }).format(new Date(iso));
  } catch { return new Date(iso).toLocaleString(); }
}
