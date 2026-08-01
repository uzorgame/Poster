/**
 * Poster geometry in abstract units: the poster is always 1000 wide and its height
 * follows the aspect ratio. Physical size is applied only at export, which is why the
 * same layout works for a postcard and for A1.
 */

/**
 * How the sheet is composed.
 * - `caption`   map cropped square, title and coordinates below it
 * - `fade`      map dissolves into the paper behind the caption
 * - `mapOnly`   no type at all; the map fills the frame
 */
export type Composition = 'caption' | 'fade' | 'mapOnly'

export interface Layout {
  width: number
  height: number
  /** Outer printed border. */
  frame: { x: number; y: number; w: number; h: number }
  /** Inner border drawn tight around the map window. */
  mapFrame: { x: number; y: number; w: number; h: number }
  /** Where the map is drawn and clipped. */
  map: { x: number; y: number; w: number; h: number }
  title: { x: number; y: number; size: number; tracking: number }
  subtitle: { x: number; y: number; size: number; tracking: number }
  rule: { half: number; gap: number; y: number }
  /** Fraction of the map height where the dissolve begins. */
  fadeStart: number
}

export const POSTER_WIDTH = 1000

export function layoutFor(aspect: number, composition: Composition): Layout {
  const width = POSTER_WIDTH
  const height = width / aspect

  const margin = width * 0.055
  const frame = { x: margin, y: margin, w: width - margin * 2, h: height - margin * 2 }

  const inset = width * 0.022
  const innerX = frame.x + inset
  const innerY = frame.y + inset
  const innerW = frame.w - inset * 2
  // The caption needs a fixed share of the sheet; a map-only poster gives it back.
  // The asymmetry — a bottom margin several times the sides — is what makes a printed
  // poster read as composed rather than cropped.
  const textZone = composition === 'mapOnly' ? 0 : frame.h * 0.155
  const innerH = frame.h - inset * 2 - textZone

  // The keyline sits exactly on the map's edge rather than around it with a gap. A band
  // of paper between the map and its own border reads as a mistake — the line is meant to
  // be the map's edge, not a second frame floating outside it. Both rectangles are
  // therefore the same.
  const map = { x: innerX, y: innerY, w: innerW, h: innerH }

  const titleSize = Math.min(width * 0.088, innerW * 0.11)
  const subtitleSize = width * 0.018
  const titleY = innerY + innerH + textZone * 0.52
  const subtitleY = titleY + titleSize * 0.62

  return {
    width,
    height,
    frame,
    mapFrame: { x: innerX, y: innerY, w: innerW, h: innerH },
    map,
    title: { x: width / 2, y: titleY, size: titleSize, tracking: titleSize * 0.22 },
    subtitle: { x: width / 2, y: subtitleY, size: subtitleSize, tracking: subtitleSize * 0.28 },
    rule: { half: width * 0.09, gap: width * 0.028, y: subtitleY - subtitleSize * 0.33 },
    fadeStart: 0.52,
  }
}
