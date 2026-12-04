/**
 * Finding places for geotags: what the user typed, or the point they
 * clicked, asked of OpenStreetMap's Nominatim through the backend
 * (geocode.rs), which identifies Magnolia and keeps to the usage policy.
 */
import { i18n } from '../i18n'
import type { GeoLocation } from '../models/types'
import { locationFromNominatim, pointLocation, type NominatimPlace } from './geo'

/** The backend's word for "Nominatim can't be reached". */
export const OFFLINE = 'geocode-offline'

export function isOfflineError(e: unknown): boolean {
  return String((e as { message?: string })?.message ?? e).includes(OFFLINE) || (typeof navigator !== 'undefined' && navigator.onLine === false)
}

const lang = (): string => i18n.language || 'en'

/** Places matching `query`, best first: regions with their outlines,
 *  addresses as points. */
export async function searchPlaces(query: string): Promise<GeoLocation[]> {
  const body = await window.api.geocodeSearch(query, lang())
  const places = JSON.parse(body) as NominatimPlace[]
  if (!Array.isArray(places)) return []
  const out: GeoLocation[] = []
  for (const p of places) {
    const loc = locationFromNominatim(p)
    if (loc && !out.some((o) => o.name === loc.name)) out.push(loc)
  }
  return out
}

/** A clicked point, named after the address (or place) there. Unnamed
 *  (its coordinates) when Nominatim has nothing there or can't be
 *  reached. */
export async function placeAt(lat: number, lon: number): Promise<GeoLocation> {
  try {
    const body = await window.api.geocodeReverse(lat, lon, 18, lang())
    const p = JSON.parse(body) as NominatimPlace & { error?: string }
    return pointLocation(lat, lon, p.error ? undefined : p.display_name)
  } catch {
    return pointLocation(lat, lon)
  }
}
