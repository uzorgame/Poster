/**
 * Web Mercator projection and the bounding box maths.
 *
 * Everything is done in normalised Mercator space (0..1 over the whole world) because
 * that keeps the poster's aspect ratio honest: a degree of longitude and a degree of
 * latitude are not the same distance on the ground, and ignoring that is exactly what
 * makes amateur map posters look subtly squashed.
 */

export interface LatLon {
  lat: number
  lon: number
}

export interface Bbox {
  south: number
  west: number
  north: number
  east: number
}

const MAX_LAT = 85.05112878

export function lonToX(lon: number): number {
  return (lon + 180) / 360
}

export function latToY(lat: number): number {
  const clamped = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat))
  const rad = (clamped * Math.PI) / 180
  return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2
}

export function xToLon(x: number): number {
  return x * 360 - 180
}

export function yToLat(y: number): number {
  const n = Math.PI * (1 - 2 * y)
  return (180 / Math.PI) * Math.atan(Math.sinh(n))
}

/**
 * Builds the bbox for a poster: [widthKm] of ground across the centre, with the height
 * following from the poster's aspect ratio so the map is never stretched.
 */
export function bboxFor(center: LatLon, widthKm: number, aspect: number): Bbox {
  const worldWidthKm = 40075.017 * Math.cos((center.lat * Math.PI) / 180)
  const spanX = widthKm / worldWidthKm
  // In Mercator, vertical distance is scaled by the same factor at a given latitude,
  // so an aspect-correct box is simply the horizontal span divided by the ratio.
  const spanY = spanX / aspect

  const cx = lonToX(center.lon)
  const cy = latToY(center.lat)

  return {
    west: xToLon(cx - spanX / 2),
    east: xToLon(cx + spanX / 2),
    north: yToLat(cy - spanY / 2),
    south: yToLat(cy + spanY / 2),
  }
}

/** Maps a coordinate into poster-local units, where the map area is [0..w] × [0..h]. */
export function projector(bbox: Bbox, width: number, height: number) {
  const x0 = lonToX(bbox.west)
  const x1 = lonToX(bbox.east)
  const y0 = latToY(bbox.north)
  const y1 = latToY(bbox.south)
  const sx = width / (x1 - x0)
  const sy = height / (y1 - y0)

  return (lat: number, lon: number): [number, number] => [
    (lonToX(lon) - x0) * sx,
    (latToY(lat) - y0) * sy,
  ]
}

/** Degrees-minutes-seconds, the way it is printed on the poster. */
export function formatCoordinates({ lat, lon }: LatLon): string {
  const dms = (value: number, positive: string, negative: string): string => {
    const hemisphere = value >= 0 ? positive : negative
    const abs = Math.abs(value)
    const degrees = Math.floor(abs)
    const minutesFloat = (abs - degrees) * 60
    const minutes = Math.floor(minutesFloat)
    const seconds = Math.round((minutesFloat - minutes) * 60)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${pad(degrees)}°${pad(minutes)}'${pad(seconds)}"${hemisphere}`
  }
  return `${dms(lat, 'N', 'S')} ${dms(lon, 'E', 'W')}`
}
