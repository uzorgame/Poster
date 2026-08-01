/**
 * The value ladder.
 *
 * A map drawn with one ink and eight widths reads as hatching, not as a city: the eye
 * groups by lightness first and width second, so every class lands on the same visual
 * plane. Real prints in this genre move width AND value together — arterials at full ink,
 * the residential fabric as a pale texture — and that separation is what produces
 * figure/ground.
 *
 * Value is applied as opacity on a group per class, never per stroke. Two segments of the
 * same road overlap at every junction, and per-stroke alpha would paint a darker dot at
 * each one, dirtying exactly the places the eye looks.
 */

export type Tier =
  | 'motorway'
  | 'trunk'
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'residential'
  | 'service'
  | 'path'

export const TIER_ORDER: Tier[] = [
  'path',
  'service',
  'residential',
  'tertiary',
  'secondary',
  'primary',
  'trunk',
  'motorway',
]

const BASE_WIDTH: Record<Tier, number> = {
  motorway: 2.2,
  trunk: 1.9,
  primary: 1.55,
  secondary: 1.15,
  tertiary: 0.9,
  residential: 0.62,
  service: 0.4,
  path: 0.3,
}

const ALPHA_LIGHT: Record<Tier, number> = {
  motorway: 1.0,
  trunk: 0.95,
  primary: 0.88,
  secondary: 0.72,
  tertiary: 0.58,
  residential: 0.45,
  service: 0.3,
  path: 0.22,
}

/** Dark grounds bloom, so the ladder is steeper and every stroke a little thinner. */
const ALPHA_DARK: Record<Tier, number> = {
  motorway: 1.0,
  trunk: 0.94,
  primary: 0.84,
  secondary: 0.66,
  tertiary: 0.5,
  residential: 0.36,
  service: 0.24,
  path: 0.18,
}

export type Contrast = 'soft' | 'balanced' | 'graphic' | 'extreme'
export type SecondaryRole = 'arterial' | 'mid' | 'fabric'
export type ServiceLevel = 'hidden' | 'faint' | 'normal' | 'prominent'
export type FabricWeight = 'whisper' | 'light' | 'normal' | 'bold'
export type Halo = 'off' | 'subtle' | 'strong'

export interface RoadOptions {
  contrast: Contrast
  secondary: SecondaryRole
  service: ServiceLevel
  paths: boolean
  fabric: FabricWeight
  halo: Halo
}

export const DEFAULT_ROAD_OPTIONS: RoadOptions = {
  contrast: 'graphic',
  secondary: 'mid',
  service: 'normal',
  paths: false,
  fabric: 'normal',
  halo: 'subtle',
}

const CONTRAST_GAMMA: Record<Contrast, number> = {
  soft: 0.65,
  balanced: 0.85,
  graphic: 1.0,
  extreme: 1.45,
}

const SECONDARY: Record<SecondaryRole, { alpha: number; width: number }> = {
  arterial: { alpha: 0.88, width: 1.3 },
  mid: { alpha: 0.72, width: 1.15 },
  fabric: { alpha: 0.5, width: 0.98 },
}

const SERVICE_MULTIPLIER: Record<ServiceLevel, number> = {
  hidden: 0,
  faint: 0.55,
  normal: 1,
  prominent: 1.35,
}

const FABRIC_MULTIPLIER: Record<FabricWeight, number> = {
  whisper: 0.6,
  light: 0.8,
  normal: 1,
  bold: 1.25,
}

const HALO_UNITS: Record<Halo, number> = { off: 0, subtle: 0.45, strong: 0.85 }

const MAJORS: Tier[] = ['motorway', 'trunk', 'primary']
const MID: Tier[] = ['secondary', 'tertiary']
const FABRIC: Tier[] = ['tertiary', 'residential', 'service', 'path']

export interface TierStyle {
  tier: Tier
  width: number
  alpha: number
  linecap: 'round' | 'butt'
}

export interface ResolvedRoadStyle {
  tiers: TierStyle[]
  /** Extra width of the background-coloured casing under arterials; 0 disables it. */
  haloWidth: number
  haloTiers: Tier[]
}

/**
 * @param widthKm  ground width of the poster
 * @param printWidthMm  physical print width, which sets the thinnest line a press can hold
 */
export function resolveRoadStyle(
  options: RoadOptions,
  widthKm: number,
  printWidthMm: number,
  dark: boolean,
): ResolvedRoadStyle {
  const gamma = CONTRAST_GAMMA[options.contrast]
  const baseAlpha = dark ? ALPHA_DARK : ALPHA_LIGHT
  const density = clamp((8 / Math.max(widthKm, 0.3)) ** 0.35, 0.5, 1.4)
  // A press cannot hold a line thinner than about 0.12 mm; below that, width stops being
  // a channel and the difference has to be paid for in value instead.
  const floor = (0.12 * 1000) / printWidthMm
  const widthScale = dark ? 0.88 : 1

  const tiers: TierStyle[] = []
  for (const tier of TIER_ORDER) {
    if (tier === 'path' && !options.paths) continue
    if (tier === 'service' && options.service === 'hidden') continue

    let width = BASE_WIDTH[tier]
    let alpha = baseAlpha[tier]

    if (tier === 'secondary') {
      width = SECONDARY[options.secondary].width
      alpha = dark ? SECONDARY[options.secondary].alpha * 0.92 : SECONDARY[options.secondary].alpha
    }
    // A secondary promoted to the arterial network would otherwise collide with tertiary.
    if (tier === 'tertiary' && options.secondary === 'arterial') alpha *= 0.85

    // Minor classes must thin out faster than arterials as the crop widens, or a metro
    // view fills in solid.
    const exponent = MAJORS.includes(tier) ? 0.55 : MID.includes(tier) ? 0.85 : 1.45
    const wanted = width * widthScale * density ** exponent

    if (FABRIC.includes(tier)) alpha *= FABRIC_MULTIPLIER[options.fabric]
    if (tier === 'service' || tier === 'path') alpha *= SERVICE_MULTIPLIER[options.service]

    // Anchored at 1.0, so gamma never touches the black arterial network.
    alpha = alpha ** gamma
    // Width lost to the print floor is repaid as tint, which keeps the ink mass honest.
    const effectiveWidth = Math.max(wanted, floor)
    if (wanted < floor) alpha *= wanted / floor

    if (alpha < 0.05) continue
    tiers.push({
      tier,
      width: round(effectiveWidth, 3),
      alpha: round(clamp(alpha, 0, 1), 3),
      // Round caps add a half-disc of ink at both ends of every polyline; harmless on
      // long arterials, a visible bead on short residential stubs.
      linecap: MAJORS.includes(tier) || tier === 'secondary' ? 'round' : 'butt',
    })
  }

  return {
    tiers,
    haloWidth: round(HALO_UNITS[options.halo] * density, 3),
    haloTiers: MAJORS,
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}
