/**
 * Poster geometry in abstract units: the poster is always 1000 wide and its height
 * follows the aspect ratio. Physical size is applied only at export, which is why the
 * same layout works for a postcard and for A1.
 */
export interface Layout {
  width: number
  height: number
  /** Thin printed border. */
  frame: { x: number; y: number; w: number; h: number }
  /** Where the map is drawn and clipped. */
  map: { x: number; y: number; w: number; h: number }
  title: { x: number; y: number; size: number; tracking: number }
  subtitle: { x: number; y: number; size: number; tracking: number }
  rule: { half: number; gap: number; y: number }
}

export const POSTER_WIDTH = 1000

export function layoutFor(aspect: number): Layout {
  const width = POSTER_WIDTH
  const height = width / aspect

  const margin = width * 0.055
  const frame = { x: margin, y: margin, w: width - margin * 2, h: height - margin * 2 }

  const inset = width * 0.022
  const mapX = frame.x + inset
  const mapY = frame.y + inset
  const mapW = frame.w - inset * 2
  // The text block gets a fixed share of the frame; the map takes the rest. Anything
  // less than this and the title crowds the map, anything more and the poster looks
  // bottom-heavy.
  const textZone = frame.h * 0.155
  const mapH = frame.h - inset * 2 - textZone

  const titleSize = Math.min(width * 0.088, mapW * 0.11)
  const subtitleSize = width * 0.018

  const titleY = mapY + mapH + textZone * 0.52
  const subtitleY = titleY + titleSize * 0.62

  return {
    width,
    height,
    frame,
    map: { x: mapX, y: mapY, w: mapW, h: mapH },
    title: { x: width / 2, y: titleY, size: titleSize, tracking: titleSize * 0.22 },
    subtitle: { x: width / 2, y: subtitleY, size: subtitleSize, tracking: subtitleSize * 0.28 },
    rule: { half: width * 0.09, gap: width * 0.028, y: subtitleY - subtitleSize * 0.33 },
  }
}
