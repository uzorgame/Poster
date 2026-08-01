import type { MapData } from '../data/tiles'
import { formatCoordinates, projector, type Bbox, type LatLon } from '../data/geometry'
import { layoutFor, type Composition, type Layout } from './layout'
import { resolveRoadStyle, type RoadOptions, type Tier } from './roadStyle'
import { greenFill, mix, waterFill, type GreenStyle, type Theme, type WaterStyle } from './style'

export interface PosterSpec {
  data: MapData
  bbox: Bbox
  center: LatLon
  widthKm: number
  aspect: number
  printWidthMm: number
  theme: Theme
  roads: RoadOptions
  water: WaterStyle
  green: GreenStyle
  composition: Composition
  mapFrame: boolean
  title: string
  subtitle: string
  showCoordinates: boolean
}

export const MAP_BODY_ID = 'poster-map-body'
export const CHROME_ID = 'poster-chrome'

/**
 * The document is split into two halves that change at very different rates: the map body
 * walks tens of thousands of coordinates, while the chrome is a handful of elements. The
 * view swaps them independently, so typing a title does not re-project a whole city.
 */
export function renderPoster(spec: PosterSpec): string {
  const layout = layoutFor(spec.aspect, spec.composition, spec.mapFrame)
  const { theme } = spec
  const fading = spec.composition === 'fade'

  const defs: string[] = [
    `<clipPath id="poster-clip"><rect x="${r(layout.map.x)}" y="${r(layout.map.y)}" width="${r(layout.map.w)}" height="${r(layout.map.h)}"/></clipPath>`,
  ]
  if (fading) {
    // White keeps ink, black removes it. The dissolve starts past halfway so the city
    // core stays solid and only the lower edge melts into the paper.
    defs.push(
      `<linearGradient id="poster-fade-grad" x1="0" y1="${layout.fadeStart}" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>`,
      `<mask id="poster-fade" maskUnits="userSpaceOnUse" x="0" y="0" width="${r(layout.width)}" height="${r(layout.height)}">` +
        `<rect x="${r(layout.mapFrame.x)}" y="${r(layout.mapFrame.y)}" width="${r(layout.mapFrame.w)}" height="${r(layout.mapFrame.h)}" fill="url(#poster-fade-grad)"/></mask>`,
    )
  }

  const mapFrameRect = spec.mapFrame
    ? `<rect x="${r(layout.mapFrame.x)}" y="${r(layout.mapFrame.y)}" width="${r(layout.mapFrame.w)}" height="${r(layout.mapFrame.h)}" fill="none" stroke="${mix(theme.ink, theme.background, 0.12)}" stroke-width="${r(layout.width * 0.0018, 2)}"/>`
    : ''

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r(layout.width)} ${r(layout.height)}" width="${r(layout.width)}" height="${r(layout.height)}">` +
    `<defs>${defs.join('')}</defs>` +
    `<rect width="100%" height="100%" fill="${theme.background}"/>` +
    // Both the map and its own frame live inside the mask, so the frame dissolves with it.
    `<g${fading ? ' mask="url(#poster-fade)"' : ''}>` +
    // The clip and the translation must sit on separate groups: an element's own
    // transform also moves its userSpaceOnUse clip path, which would offset the clip a
    // second time and slide the map off its frame.
    `<g clip-path="url(#poster-clip)">` +
    `<g transform="translate(${r(layout.map.x)} ${r(layout.map.y)})" id="${MAP_BODY_ID}">${renderMapBody(spec, layout)}</g>` +
    `</g>${mapFrameRect}</g>` +
    `<g id="${CHROME_ID}">${renderChrome(spec, layout)}</g>` +
    `</svg>`
  )
}

interface ProjectedGeometry {
  roads: Map<Tier, string>
  ocean: string
  inland: string
  green: string
  waterways: string
}

/**
 * Projection is by far the most expensive step and depends only on geography, never on
 * styling. Caching it per (data, frame) means changing contrast or line weight re-emits a
 * few attributes instead of walking a hundred thousand coordinates again.
 */
const geometryCache = new WeakMap<MapData, Map<string, ProjectedGeometry>>()

function projectGeometry(spec: PosterSpec, layout: Layout): ProjectedGeometry {
  const key = [
    spec.bbox.south,
    spec.bbox.west,
    spec.bbox.north,
    spec.bbox.east,
    layout.map.w,
    layout.map.h,
  ].join('|')

  let perData = geometryCache.get(spec.data)
  if (!perData) {
    perData = new Map()
    geometryCache.set(spec.data, perData)
  }
  const hit = perData.get(key)
  if (hit) return hit

  const project = projector(spec.bbox, layout.map.w, layout.map.h)
  const roads = new Map<Tier, string>()
  const byTier = new Map<string, [number, number][][]>()
  for (const line of spec.data.lines) {
    const bucket = byTier.get(line.cls)
    if (bucket) bucket.push(line.points)
    else byTier.set(line.cls, [line.points])
  }
  for (const [tier, points] of byTier) {
    const d = linesToPath(points, project)
    if (d) roads.set(tier as Tier, d)
  }

  const projected: ProjectedGeometry = {
    roads,
    ocean: areaPathData(spec.data, project, 'water', 'ocean'),
    inland: areaPathData(spec.data, project, 'water', 'inland'),
    green: areaPathData(spec.data, project, 'green'),
    waterways: linesToPath(spec.data.waterways.map((w) => w.points), project),
  }
  perData.set(key, projected)
  return projected
}

/** The map layer: geometry from cache, styling applied fresh. */
export function renderMapBody(spec: PosterSpec, layout = layoutFor(spec.aspect, spec.composition, spec.mapFrame)): string {
  const { theme } = spec
  const style = resolveRoadStyle(spec.roads, spec.widthKm, spec.printWidthMm, theme.dark)
  const projected = projectGeometry(spec, layout)
  const parts: string[] = []

  const green = greenFill(theme, spec.green)
  if (green && projected.green) {
    parts.push(`<path d="${projected.green}" fill="${green}" stroke="none"/>`)
  }

  const ocean = waterFill(theme, spec.water, 'ocean')
  const inland = waterFill(theme, spec.water, 'inland')
  if (ocean && projected.ocean) {
    parts.push(`<path d="${projected.ocean}" fill="${ocean}" stroke="none"/>`)
  }
  if (inland && projected.inland) {
    parts.push(`<path d="${projected.inland}" fill="${inland}" stroke="none"/>`)
  }
  if (inland && projected.waterways) {
    parts.push(
      `<path d="${projected.waterways}" fill="none" stroke="${inland}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
  }

  const geometry = projected.roads

  // Arterials get a background-coloured casing so they cut through the fabric instead of
  // dissolving into it. Only the top classes: casing a dense class eats more paper than
  // it clears and visibly thins the texture.
  if (style.haloWidth > 0) {
    for (const tier of style.haloTiers) {
      const d = geometry.get(tier)
      const tierStyle = style.tiers.find((t) => t.tier === tier)
      if (!d || !tierStyle) continue
      parts.push(
        `<path d="${d}" fill="none" stroke="${theme.background}" stroke-width="${r(tierStyle.width + style.haloWidth * 2, 2)}" stroke-linecap="round" stroke-linejoin="round"/>`,
      )
    }
  }

  for (const tierStyle of style.tiers) {
    const d = geometry.get(tierStyle.tier)
    if (!d) continue
    // Opacity on the group, never on the stroke: segments of one class overlap at every
    // junction, and per-stroke alpha would stack into a dark blot at each of them.
    parts.push(
      `<g opacity="${tierStyle.alpha}"><path d="${d}" fill="none" stroke="${theme.ink}" stroke-width="${tierStyle.width}" stroke-linecap="${tierStyle.linecap}" stroke-linejoin="round"/></g>`,
    )
  }

  return parts.join('')
}

/** The cheap half: outer frame and the caption block. */
export function renderChrome(spec: PosterSpec, layout = layoutFor(spec.aspect, spec.composition, spec.mapFrame)): string {
  const { theme } = spec
  const parts: string[] = [
    `<rect x="${r(layout.frame.x)}" y="${r(layout.frame.y)}" width="${r(layout.frame.w)}" height="${r(layout.frame.h)}" fill="none" stroke="${theme.ink}" stroke-width="${r(layout.width * 0.0022, 2)}"/>`,
  ]
  if (spec.composition === 'mapOnly') return parts.join('')

  parts.push(
    `<text x="${r(layout.title.x)}" y="${r(layout.title.y)}" fill="${theme.ink}" font-family="Inter, Helvetica, Arial, sans-serif" font-size="${r(layout.title.size, 1)}" font-weight="500" letter-spacing="${r(layout.title.tracking, 1)}" text-anchor="middle">${escapeXml(spec.title.toUpperCase())}</text>`,
  )

  if (spec.showCoordinates && spec.subtitle) {
    const subtitle = escapeXml(spec.subtitle)
    parts.push(
      `<text x="${r(layout.subtitle.x)}" y="${r(layout.subtitle.y)}" fill="${theme.ink}" font-family="Inter, Helvetica, Arial, sans-serif" font-size="${r(layout.subtitle.size, 1)}" font-weight="400" letter-spacing="${r(layout.subtitle.tracking, 1)}" text-anchor="middle">${subtitle}</text>`,
    )
    const strokeW = r(layout.width * 0.0016, 2)
    const textHalf = layout.subtitle.size * subtitle.length * 0.33
    const left = layout.subtitle.x - textHalf - layout.rule.gap
    const right = layout.subtitle.x + textHalf + layout.rule.gap
    parts.push(
      `<line x1="${r(left - layout.rule.half)}" y1="${r(layout.rule.y)}" x2="${r(left)}" y2="${r(layout.rule.y)}" stroke="${theme.ink}" stroke-width="${strokeW}"/>`,
      `<line x1="${r(right)}" y1="${r(layout.rule.y)}" x2="${r(right + layout.rule.half)}" y2="${r(layout.rule.y)}" stroke="${theme.ink}" stroke-width="${strokeW}"/>`,
    )
  }
  return parts.join('')
}

export function coordinateLine(center: LatLon): string {
  return formatCoordinates(center)
}

export { layoutFor }
export type { Layout }

type Project = (lat: number, lon: number) => [number, number]

function linesToPath(lines: [number, number][][], project: Project): string {
  const out: string[] = []
  for (const points of lines) {
    let px = NaN
    let py = NaN
    let started = false
    for (const [lat, lon] of points) {
      const [x, y] = project(lat, lon)
      // Points that would round to the same place cost file size and buy no detail.
      if (started && Math.abs(x - px) < 0.5 && Math.abs(y - py) < 0.5) continue
      out.push(`${started ? 'L' : 'M'}${r(x, 1)} ${r(y, 1)}`)
      px = x
      py = y
      started = true
    }
  }
  return out.join('')
}

/**
 * Note the absence of fill-rule="evenodd". Water arrives as one polygon per tile, and
 * neighbouring tiles carry a buffer of each other's geometry, so their polygons overlap
 * along every seam. Under evenodd those overlaps cancel out and punch the map full of
 * rectangular holes — the grid pattern across the harbour. The default nonzero rule fills
 * them, and still cuts real holes correctly because vector-tile inner rings wind the
 * opposite way.
 */
function areaPathData(
  data: MapData,
  project: Project,
  kind: 'water' | 'green',
  water?: 'ocean' | 'inland',
): string {
  const rings = data.areas
    .filter((a) => a.kind === kind && (!water || a.water === water))
    .flatMap((a) => a.rings)
  if (!rings.length) return ''
  return rings
    .map((ring) =>
      ring
        .map(([lat, lon], index) => {
          const [x, y] = project(lat, lon)
          return `${index === 0 ? 'M' : 'L'}${r(x, 1)} ${r(y, 1)}`
        })
        .join('') + 'Z',
    )
    .join('')
}

function r(value: number, decimals = 2): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
