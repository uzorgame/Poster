import type { RoadClass } from '../data/tiles'

/**
 * Poster themes. Stroke widths are in poster units (the map area is 1000 wide), so a
 * theme looks the same whether it ends up on a postcard or on A1.
 */
export interface Theme {
  id: string
  label: string
  background: string
  ink: string
  water: string
  green: string
  /** Multiplies every stroke — some inks need more weight to read on paper. */
  weight: number
}

export const THEMES: Theme[] = [
  {
    id: 'paper',
    label: 'Paper',
    background: '#ffffff',
    ink: '#111111',
    water: '#e8eaec',
    green: '#f2f4f0',
    weight: 1,
  },
  {
    id: 'ink',
    label: 'Ink',
    background: '#0f1115',
    ink: '#f2f2f2',
    water: '#1c2029',
    green: '#161a20',
    weight: 1.08,
  },
  {
    id: 'blueprint',
    label: 'Blueprint',
    background: '#10243f',
    ink: '#cfe3ff',
    water: '#17325a',
    green: '#14294a',
    weight: 1.05,
  },
  {
    id: 'sand',
    label: 'Sand',
    background: '#f6f1e7',
    ink: '#2b2621',
    water: '#e2ddd0',
    green: '#eae5d6',
    weight: 1,
  },
]

/** Relative line weights. The hierarchy is what makes a map read as a city, not a mesh. */
const WIDTHS: Record<RoadClass, number> = {
  motorway: 2.2,
  trunk: 1.9,
  primary: 1.5,
  secondary: 1.1,
  tertiary: 0.8,
  residential: 0.5,
  service: 0.32,
  path: 0.24,
}

/**
 * Stroke width in poster units.
 *
 * The scale factor keeps a wide-area poster from turning into a solid block: when the
 * same 1000 units cover 60 km instead of 3 km, every road has to get thinner or the
 * ink merges.
 */
export function strokeWidth(cls: RoadClass, widthKm: number, theme: Theme): number {
  const density = Math.min(1.35, Math.max(0.45, 6 / widthKm ** 0.55))
  return WIDTHS[cls] * density * theme.weight
}

export function findTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]
}
