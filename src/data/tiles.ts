import { VectorTile } from '@mapbox/vector-tile'
// pbf 5 dropped its default export and splits reading from writing; decoding a tile
// only ever needs the reader.
import { PbfReader } from 'pbf'
import { latToY, lonToX, xToLon, yToLat, type Bbox } from './geometry'

/**
 * Map data from vector tiles.
 *
 * Tiles rather than a live Overpass query, for three reasons that all matter here: they
 * come off a CDN in milliseconds instead of queueing on a shared free server, they are
 * already generalised per zoom level so a wide poster does not drown in driveways, and
 * they cannot rate-limit a user mid-edit. The cost is that detail is whatever the tile
 * schema decided — which, for something meant to be looked at rather than navigated by,
 * is the right trade.
 */

const TILE_BASE = 'https://tiles.openfreemap.org/planet/20250122_001001_pt'
const MAX_ZOOM = 14
const MAX_TILES = 160

export type RoadClass =
  | 'motorway'
  | 'trunk'
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'residential'
  | 'service'
  | 'path'

export interface Line {
  cls: RoadClass
  points: [number, number][] // [lat, lon]
}

export interface Area {
  kind: 'water' | 'green'
  /** Open sea reads differently from a river or a lake, so they are kept apart. */
  water?: 'ocean' | 'inland'
  rings: [number, number][][]
}

export interface MapData {
  lines: Line[]
  areas: Area[]
  waterways: Line[]
}

export const EMPTY_MAP_DATA: MapData = { lines: [], areas: [], waterways: [] }

/** OpenMapTiles `transportation.class` → our drawing classes. */
const ROAD_CLASS: Record<string, RoadClass> = {
  motorway: 'motorway',
  trunk: 'trunk',
  primary: 'primary',
  secondary: 'secondary',
  tertiary: 'tertiary',
  minor: 'residential',
  service: 'service',
  path: 'path',
  track: 'path',
}

/**
 * Picks the highest zoom whose tile count stays reasonable. Detail therefore follows
 * scale automatically: a neighbourhood poster gets every footpath, a metro-wide one gets
 * the arterial skeleton, and neither has to be special-cased.
 */
export function zoomFor(bbox: Bbox): number {
  for (let z = MAX_ZOOM; z >= 8; z--) {
    if (tileRange(bbox, z).count <= MAX_TILES) return z
  }
  return 8
}

interface TileRange {
  z: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  count: number
}

function tileRange(bbox: Bbox, z: number): TileRange {
  const scale = 2 ** z
  const minX = Math.floor(lonToX(bbox.west) * scale)
  const maxX = Math.floor(lonToX(bbox.east) * scale)
  const minY = Math.floor(latToY(bbox.north) * scale)
  const maxY = Math.floor(latToY(bbox.south) * scale)
  return {
    z,
    minX,
    maxX,
    minY,
    maxY,
    count: (maxX - minX + 1) * (maxY - minY + 1),
  }
}

export async function fetchMapData(bbox: Bbox, signal?: AbortSignal): Promise<MapData> {
  const z = zoomFor(bbox)
  const range = tileRange(bbox, z)

  const jobs: Promise<VectorTile | null>[] = []
  for (let x = range.minX; x <= range.maxX; x++) {
    for (let y = range.minY; y <= range.maxY; y++) {
      jobs.push(fetchTile(z, x, y, signal))
    }
  }
  const tiles = await Promise.all(jobs)

  const data: MapData = { lines: [], areas: [], waterways: [] }
  let index = 0
  for (let x = range.minX; x <= range.maxX; x++) {
    for (let y = range.minY; y <= range.maxY; y++) {
      const tile = tiles[index++]
      if (tile) collect(tile, z, x, y, bbox, data)
    }
  }
  return data
}

async function fetchTile(
  z: number,
  x: number,
  y: number,
  signal?: AbortSignal,
): Promise<VectorTile | null> {
  const scale = 2 ** z
  if (x < 0 || y < 0 || x >= scale || y >= scale) return null
  try {
    const response = await fetch(`${TILE_BASE}/${z}/${x}/${y}.pbf`, { signal })
    // Missing tiles are normal over sea and at the edges of coverage.
    if (!response.ok) return null
    const buffer = await response.arrayBuffer()
    if (buffer.byteLength === 0) return null
    return new VectorTile(new PbfReader(buffer) as never)
  } catch (error) {
    if (signal?.aborted) throw error
    return null
  }
}

function collect(
  tile: VectorTile,
  z: number,
  x: number,
  y: number,
  bbox: Bbox,
  out: MapData,
): void {
  const transportation = tile.layers['transportation']
  if (transportation) {
    for (let i = 0; i < transportation.length; i++) {
      const feature = transportation.feature(i)
      const cls = ROAD_CLASS[String(feature.properties['class'] ?? '')]
      if (!cls) continue
      for (const points of toLatLonLines(feature, z, x, y)) {
        if (points.length > 1) out.lines.push({ cls, points })
      }
    }
  }

  const water = tile.layers['water']
  if (water) {
    for (let i = 0; i < water.length; i++) {
      const feature = water.feature(i)
      const cls = String(feature.properties['class'] ?? '')
      const rings = toLatLonLines(feature, z, x, y).filter((r) => r.length > 2)
      if (rings.length) {
        out.areas.push({
          kind: 'water',
          water: cls === 'ocean' ? 'ocean' : 'inland',
          rings,
        })
      }
    }
  }

  const waterway = tile.layers['waterway']
  if (waterway) {
    for (let i = 0; i < waterway.length; i++) {
      for (const points of toLatLonLines(waterway.feature(i), z, x, y)) {
        if (points.length > 1) out.waterways.push({ cls: 'primary', points })
      }
    }
  }

  for (const layerName of ['park', 'landcover']) {
    const layer = tile.layers[layerName]
    if (!layer) continue
    for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i)
      const cls = String(feature.properties['class'] ?? '')
      if (layerName === 'landcover' && !['wood', 'grass', 'forest'].includes(cls)) continue
      const rings = toLatLonLines(feature, z, x, y).filter((r) => r.length > 2)
      if (rings.length) out.areas.push({ kind: 'green', rings })
    }
  }

  void bbox
}

/**
 * Tile-local coordinates to [lat, lon]. Values outside 0..extent are normal — tiles carry
 * a buffer of neighbouring geometry so lines join cleanly across tile seams — and are
 * kept for exactly that reason.
 */
function toLatLonLines(
  feature: { loadGeometry: () => { x: number; y: number }[][]; extent: number },
  z: number,
  tileX: number,
  tileY: number,
): [number, number][][] {
  const extent = feature.extent
  const scale = 2 ** z
  return feature.loadGeometry().map((ring) =>
    ring.map(({ x, y }) => {
      const worldX = (tileX + x / extent) / scale
      const worldY = (tileY + y / extent) / scale
      return [yToLat(worldY), xToLon(worldX)] as [number, number]
    }),
  )
}
