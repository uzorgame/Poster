import type { MapData, RoadClass } from '../data/tiles'
import { formatCoordinates, projector, type Bbox, type LatLon } from '../data/geometry'
import { layoutFor } from './layout'
import { strokeWidth, type Theme } from './style'

export interface PosterSpec {
  data: MapData
  bbox: Bbox
  center: LatLon
  widthKm: number
  aspect: number
  theme: Theme
  title: string
  subtitle: string
  showCoordinates: boolean
}

/**
 * Builds the poster as a standalone SVG string.
 *
 * Vector output is the whole point: a raster export is locked to the resolution it was
 * made at, while this file prints as sharply at A1 as at A5 and stays a few hundred
 * kilobytes either way.
 */
export function renderPoster(spec: PosterSpec): string {
  const { data, bbox, theme, aspect, widthKm } = spec
  const layout = layoutFor(aspect)
  const project = projector(bbox, layout.map.w, layout.map.h)

  const parts: string[] = []
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${round(layout.width)} ${round(layout.height)}" width="${round(layout.width)}" height="${round(layout.height)}">`,
  )
  parts.push(`<rect width="100%" height="100%" fill="${theme.background}"/>`)

  parts.push(
    `<clipPath id="mapClip"><rect x="${round(layout.map.x)}" y="${round(layout.map.y)}" width="${round(layout.map.w)}" height="${round(layout.map.h)}"/></clipPath>`,
  )
  parts.push(
    `<g clip-path="url(#mapClip)" transform="translate(${round(layout.map.x)} ${round(layout.map.y)})">`,
  )

  // Areas first so roads and rivers sit on top of parks and lakes.
  parts.push(areaPath(data, project, 'green', theme.green))
  parts.push(areaPath(data, project, 'water', theme.water))

  if (data.waterways.length) {
    const d = linesToPath(data.waterways.map((w) => w.points), project)
    if (d) {
      parts.push(
        `<path d="${d}" fill="none" stroke="${theme.water}" stroke-width="${round(1.6 * theme.weight, 2)}" stroke-linecap="round" stroke-linejoin="round"/>`,
      )
    }
  }

  // Thinnest classes first: bigger roads should overdraw the small ones at junctions.
  const order: RoadClass[] = [
    'path',
    'service',
    'residential',
    'tertiary',
    'secondary',
    'primary',
    'trunk',
    'motorway',
  ]
  for (const cls of order) {
    const points = data.lines.filter((l) => l.cls === cls).map((l) => l.points)
    if (!points.length) continue
    const d = linesToPath(points, project)
    if (!d) continue
    parts.push(
      `<path d="${d}" fill="none" stroke="${theme.ink}" stroke-width="${round(strokeWidth(cls, widthKm, theme), 2)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
  }
  parts.push('</g>')

  parts.push(
    `<rect x="${round(layout.frame.x)}" y="${round(layout.frame.y)}" width="${round(layout.frame.w)}" height="${round(layout.frame.h)}" fill="none" stroke="${theme.ink}" stroke-width="${round(layout.width * 0.0022, 2)}"/>`,
  )

  const title = escapeXml(spec.title.toUpperCase())
  parts.push(
    `<text x="${round(layout.title.x)}" y="${round(layout.title.y)}" fill="${theme.ink}" font-family="Inter, Helvetica, Arial, sans-serif" font-size="${round(layout.title.size, 1)}" font-weight="500" letter-spacing="${round(layout.title.tracking, 1)}" text-anchor="middle" dominant-baseline="alphabetic">${title}</text>`,
  )

  if (spec.showCoordinates && spec.subtitle) {
    const subtitle = escapeXml(spec.subtitle)
    parts.push(
      `<text x="${round(layout.subtitle.x)}" y="${round(layout.subtitle.y)}" fill="${theme.ink}" font-family="Inter, Helvetica, Arial, sans-serif" font-size="${round(layout.subtitle.size, 1)}" font-weight="400" letter-spacing="${round(layout.subtitle.tracking, 1)}" text-anchor="middle">${subtitle}</text>`,
    )
    const strokeW = round(layout.width * 0.0016, 2)
    const textHalf = layout.subtitle.size * subtitle.length * 0.33
    const left = layout.subtitle.x - textHalf - layout.rule.gap
    const right = layout.subtitle.x + textHalf + layout.rule.gap
    parts.push(
      `<line x1="${round(left - layout.rule.half)}" y1="${round(layout.rule.y)}" x2="${round(left)}" y2="${round(layout.rule.y)}" stroke="${theme.ink}" stroke-width="${strokeW}"/>`,
    )
    parts.push(
      `<line x1="${round(right)}" y1="${round(layout.rule.y)}" x2="${round(right + layout.rule.half)}" y2="${round(layout.rule.y)}" stroke="${theme.ink}" stroke-width="${strokeW}"/>`,
    )
  }

  parts.push('</svg>')
  return parts.join('')
}

export function coordinateLine(center: LatLon): string {
  return formatCoordinates(center)
}

type Project = (lat: number, lon: number) => [number, number]

function linesToPath(lines: [number, number][][], project: Project): string {
  const out: string[] = []
  for (const points of lines) {
    let previousX = NaN
    let previousY = NaN
    let started = false
    for (const [lat, lon] of points) {
      const [x, y] = project(lat, lon)
      // Drop points that would round to the same place — on a city-wide poster this
      // removes most of the file size and none of the detail.
      if (started && Math.abs(x - previousX) < 0.35 && Math.abs(y - previousY) < 0.35) continue
      out.push(`${started ? 'L' : 'M'}${round(x, 1)} ${round(y, 1)}`)
      previousX = x
      previousY = y
      started = true
    }
  }
  return out.join('')
}

function areaPath(
  data: MapData,
  project: Project,
  kind: 'water' | 'green',
  fill: string,
): string {
  const rings = data.areas.filter((a) => a.kind === kind).flatMap((a) => a.rings)
  if (!rings.length) return ''
  const d = rings
    .map((ring) => {
      const segments = ring.map(([lat, lon], index) => {
        const [x, y] = project(lat, lon)
        return `${index === 0 ? 'M' : 'L'}${round(x, 1)} ${round(y, 1)}`
      })
      return segments.join('') + 'Z'
    })
    .join('')
  return `<path d="${d}" fill="${fill}" fill-rule="evenodd" stroke="none"/>`
}

function round(value: number, decimals = 2): number {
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
