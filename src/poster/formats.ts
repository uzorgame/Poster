/**
 * Print formats. Everything downstream works from `ratio` (width / height), so the
 * poster geometry never has to know whether the user thinks in inches or centimetres.
 */
export interface Format {
  id: string
  label: string
  /** Short side x long side, in millimetres, portrait. */
  mm: [number, number]
  group: 'iso' | 'cm' | 'in'
}

export const FORMATS: Format[] = [
  { id: 'a4', label: 'A4', mm: [210, 297], group: 'iso' },
  { id: 'a3', label: 'A3', mm: [297, 420], group: 'iso' },
  { id: 'a2', label: 'A2', mm: [420, 594], group: 'iso' },
  { id: 'a1', label: 'A1', mm: [594, 841], group: 'iso' },
  { id: '30x40', label: '30×40', mm: [300, 400], group: 'cm' },
  { id: '50x70', label: '50×70', mm: [500, 700], group: 'cm' },
  { id: '60x90', label: '60×90', mm: [600, 900], group: 'cm' },
  { id: '4x6', label: '4×6″', mm: [101.6, 152.4], group: 'in' },
  { id: '5x7', label: '5×7″', mm: [127, 177.8], group: 'in' },
  { id: '8x10', label: '8×10″', mm: [203.2, 254], group: 'in' },
  { id: '11x14', label: '11×14″', mm: [279.4, 355.6], group: 'in' },
  { id: '18x24', label: '18×24″', mm: [457.2, 609.6], group: 'in' },
  { id: '24x36', label: '24×36″', mm: [609.6, 914.4], group: 'in' },
]

export type Orientation = 'portrait' | 'landscape'

/** Physical size in millimetres for the chosen orientation. */
export function sizeMm(format: Format, orientation: Orientation): [number, number] {
  const [shortSide, longSide] = format.mm
  return orientation === 'portrait' ? [shortSide, longSide] : [longSide, shortSide]
}

export function aspectRatio(format: Format, orientation: Orientation): number {
  const [w, h] = sizeMm(format, orientation)
  return w / h
}

export function findFormat(id: string): Format {
  return FORMATS.find((f) => f.id === id) ?? FORMATS[0]
}
