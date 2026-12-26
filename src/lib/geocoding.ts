import { Language, PlaceResult } from '../types/map';

interface NominatimItem {
  place_id: number;
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  category?: string;
  class?: string;
  type?: string;
  boundingbox?: [string, string, string, string]; // [south, north, west, east]
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    state?: string;
    region?: string;
    country?: string;
    country_code?: string;
    road?: string;
    suburb?: string;
  };
}

/**
 * Parses direct decimal coordinate inputs like "33.6844, 73.0479" or "24.8607 67.0011".
 */
export function parseCoordinates(input: string): { lat: number; lng: number } | null {
  const cleaned = input.trim().replace(/[°'"]/g, '');
  const match = cleaned.match(
    /^(-?\d{1,3}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/
  );
  if (!match) return null;
  const lat = parseFloat(match[1]);
  const lng = parseFloat(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function buildShortAddress(item: NominatimItem): string {
  const addr = item.address;
  if (!addr) {
    const parts = item.display_name.split(',').map((s) => s.trim());
    return parts.slice(1, 4).join(', ');
  }
  const city = addr.city || addr.town || addr.village || addr.municipality;
  const state = addr.state || addr.region;
  const country = addr.country;
  const unique = Array.from(
    new Set([addr.suburb, city, state, country].filter(Boolean))
  );
  return unique.join(', ');
}

function mapNominatimItem(item: NominatimItem): PlaceResult {
  const primaryName =
    item.name?.trim() ||
    item.display_name.split(',')[0]?.trim() ||
    item.display_name;

  let bbox: [number, number, number, number] | undefined;
  if (item.boundingbox && item.boundingbox.length === 4) {
    const south = parseFloat(item.boundingbox[0]);
    const north = parseFloat(item.boundingbox[1]);
    const west = parseFloat(item.boundingbox[2]);
    const east = parseFloat(item.boundingbox[3]);
    if ([south, north, west, east].every(Number.isFinite)) {
      bbox = [west, south, east, north];
    }
  }

  return {
    id: `nom-${item.place_id}`,
    name: primaryName,
    displayName: item.display_name,
    shortAddress: buildShortAddress(item),
    lat: parseFloat(item.lat),
    lng: parseFloat(item.lon),
    category: item.category || item.class,
    type: item.type?.replace(/_/g, ' '),
    country: item.address?.country,
    countryCode: item.address?.country_code?.toUpperCase(),
    bbox,
    timestamp: Date.now(),
  };
}

export async function searchPlaces(
  query: string,
  lang: Language,
  signal?: AbortSignal
): Promise<PlaceResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const coords = parseCoordinates(trimmed);
  if (coords) {
    return [
      {
        id: `coord-${coords.lat.toFixed(5)}-${coords.lng.toFixed(5)}`,
        name: formatCoordsShort(coords.lat, coords.lng),
        displayName: `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
        shortAddress: lang === 'ur' ? 'براہ راست نقاط' : 'Direct coordinates',
        lat: coords.lat,
        lng: coords.lng,
        category: 'coordinates',
        type: 'coordinates',
        timestamp: Date.now(),
      },
    ];
  }

  const acceptLang = lang === 'ur' ? 'ur,en' : 'en,ur';
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8&dedupe=1&q=${encodeURIComponent(
    trimmed
  )}&accept-language=${encodeURIComponent(acceptLang)}`;

  const res = await fetch(url, {
    signal,
    headers: {
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`Search failed (${res.status})`);
  }

  const data = (await res.json()) as NominatimItem[];
  if (!Array.isArray(data)) return [];
  return data.map(mapNominatimItem);
}

export async function reverseGeocode(
  lat: number,
  lng: number,
  lang: Language,
  signal?: AbortSignal
): Promise<PlaceResult> {
  const acceptLang = lang === 'ur' ? 'ur,en' : 'en,ur';
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=16&lat=${lat.toFixed(
    6
  )}&lon=${lng.toFixed(6)}&accept-language=${encodeURIComponent(acceptLang)}`;

  const res = await fetch(url, {
    signal,
    headers: {
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`Reverse geocode failed (${res.status})`);
  }

  const item = (await res.json()) as NominatimItem & { error?: string };
  if (!item || item.error || !item.display_name) {
    return {
      id: `pt-${lat.toFixed(5)}-${lng.toFixed(5)}`,
      name: formatCoordsShort(lat, lng),
      displayName: formatCoordsShort(lat, lng),
      shortAddress: lang === 'ur' ? 'کھلا سمندر یا غیر نامزد مقام' : 'Open water or unnamed area',
      lat,
      lng,
      category: 'point',
      type: 'location',
      timestamp: Date.now(),
    };
  }

  return mapNominatimItem(item);
}

export function formatCoordsShort(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371.0088;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistance(
  km: number,
  labels: { km: string; meters: string; miles: string }
): string {
  const miles = km * 0.621371;
  if (km < 1) {
    return `${Math.round(km * 1000)} ${labels.meters}`;
  }
  const kmText = km >= 100 ? Math.round(km).toLocaleString() : km.toFixed(1);
  const miText = miles >= 100 ? Math.round(miles).toLocaleString() : miles.toFixed(1);
  return `${kmText} ${labels.km} (${miText} ${labels.miles})`;
}
