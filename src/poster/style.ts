/**
 * Poster themes.
 *
 * Water carries far more contrast than a first attempt suggests: at the same lightness as
 * the street fabric, land and water simply do not separate. The areal ladder that works
 * on a light ground is paper > green > street fabric > water, with water clearly the
 * darkest area fill on the sheet.
 */
export interface Theme {
  id: string
  label: string
  background: string
  ink: string
  /** Open sea. */
  ocean: string
  /** Rivers, bays, lakes — a step lighter so a river reads against the sea it flows into. */
  water: string
  green: string
  dark: boolean
}

export const THEMES: Theme[] = [
  {
    id: 'paper',
    label: 'Paper',
    background: '#ffffff',
    ink: '#111111',
    ocean: '#c2c9cf',
    water: '#d5dade',
    green: '#edf0e8',
    dark: false,
  },
  {
    id: 'sand',
    label: 'Sand',
    background: '#f4efe6',
    ink: '#23201c',
    ocean: '#c6bfaf',
    water: '#d8d2c4',
    green: '#ebe6d8',
    dark: false,
  },
  {
    id: 'ink',
    label: 'Ink',
    background: '#12151a',
    ink: '#f2f3f5',
    ocean: '#1d232b',
    water: '#2a323d',
    green: '#1a1f26',
    dark: true,
  },
  {
    id: 'blueprint',
    label: 'Blueprint',
    background: '#0f2740',
    ink: '#eaf1f8',
    ocean: '#143050',
    water: '#1c3f66',
    green: '#14304f',
    dark: true,
  },
]

export type WaterStyle = 'off' | 'tint' | 'deep'
export type GreenStyle = 'off' | 'subtle' | 'visible'

export function findTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]
}

/** Water at `deep` moves up to the tertiary-road value — the strongest move in the genre. */
export function waterFill(
  theme: Theme,
  style: WaterStyle,
  kind: 'ocean' | 'inland',
): string | null {
  if (style === 'off') return null
  if (style === 'tint') return kind === 'ocean' ? theme.ocean : theme.water
  const base = mix(theme.ink, theme.background, theme.dark ? 0.72 : 0.52)
  return kind === 'ocean' ? base : mix(base, theme.background, 0.22)
}

export function greenFill(theme: Theme, style: GreenStyle): string | null {
  if (style === 'off') return null
  return style === 'subtle' ? mix(theme.green, theme.background, 0.45) : theme.green
}

/** Linear blend in sRGB; good enough for tints this close together. */
export function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a)
  const [br, bg, bb] = hexToRgb(b)
  const c = (x: number, y: number) => Math.round(x + (y - x) * t)
  return rgbToHex(c(ar, br), c(ag, bg), c(ab, bb))
}

function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
}
