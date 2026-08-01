import type { LatLon } from '../data/geometry'

export interface Place {
  name: string
  /** Short label used as the poster title — usually just the city. */
  title: string
  center: LatLon
}

/**
 * Place search via Nominatim. Kept deliberately thin: one request, no autocomplete
 * spam. Nominatim's usage policy asks for at most one call per second, so the caller
 * searches on submit rather than on every keystroke.
 */
export async function searchPlace(query: string, signal?: AbortSignal): Promise<Place[]> {
  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('q', query)
  url.searchParams.set('format', 'jsonv2')
  url.searchParams.set('limit', '6')
  url.searchParams.set('addressdetails', '1')
  // Without this Nominatim answers in the browser's language, so a Ukrainian browser gets
  // Ukrainian place names on an English poster. The user retypes the title in whatever
  // language they want; the default should be neutral, not accidental.
  url.searchParams.set('accept-language', 'en')

  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error('Search failed')

  const results = (await response.json()) as NominatimResult[]
  return results.map((r) => ({
    name: r.display_name,
    title: shortTitle(r),
    center: { lat: Number(r.lat), lon: Number(r.lon) },
  }))
}

interface NominatimResult {
  display_name: string
  name?: string
  lat: string
  lon: string
  address?: Record<string, string>
}

function shortTitle(result: NominatimResult): string {
  const address = result.address ?? {}
  return (
    result.name ||
    address.city ||
    address.town ||
    address.village ||
    address.municipality ||
    address.county ||
    result.display_name.split(',')[0]
  )
}
