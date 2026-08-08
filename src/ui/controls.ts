import { FORMATS, type Orientation } from '../poster/formats'
import { THEMES, type GreenStyle, type WaterStyle } from '../poster/style'
import type { Composition } from '../poster/layout'
import type {
  Contrast,
  FabricWeight,
  Halo,
  SecondaryRole,
  ServiceLevel,
} from '../poster/roadStyle'

export interface ControlState {
  query: string
  formatId: string
  orientation: Orientation
  themeId: string
  widthKm: number
  title: string
  showCoordinates: boolean
  composition: Composition
  mapFrame: boolean
  contrast: Contrast
  secondary: SecondaryRole
  service: ServiceLevel
  paths: boolean
  fabric: FabricWeight
  halo: Halo
  water: WaterStyle
  green: GreenStyle
}

export type Cause = 'search' | 'geometry' | 'style' | 'caption'

/**
 * The control panel. Plain DOM on purpose: the whole app is one screen, and a framework
 * here would be more ceremony than the problem deserves.
 *
 * Changes are reported with a cause so the caller knows how much work is warranted —
 * retyping a title must not trigger the same path as moving the map.
 */
export class Controls {
  readonly element: HTMLElement
  private state: ControlState
  private onChange: (state: ControlState, cause: Cause) => void

  constructor(initial: ControlState, onChange: (state: ControlState, cause: Cause) => void) {
    this.state = { ...initial }
    this.onChange = onChange
    this.element = document.createElement('aside')
    this.element.className = 'panel'
    this.element.innerHTML = template(this.state)
    this.wire()
  }

  get value(): ControlState {
    return { ...this.state }
  }

  setTitle(title: string): void {
    this.state.title = title
    this.q<HTMLInputElement>('#title').value = title
  }

  setBusy(busy: boolean, message?: string): void {
    const status = this.q<HTMLElement>('#status')
    status.textContent = message ?? ''
    status.dataset.busy = busy ? 'true' : 'false'
  }

  private wire(): void {
    this.q<HTMLFormElement>('#search-form').addEventListener('submit', (event) => {
      event.preventDefault()
      this.state.query = this.q<HTMLInputElement>('#query').value.trim()
      if (this.state.query) this.emit('search')
    })

    this.q<HTMLSelectElement>('#format').addEventListener('change', (event) => {
      this.state.formatId = (event.target as HTMLSelectElement).value
      this.emit('geometry')
    })

    const scale = this.q<HTMLInputElement>('#scale')
    scale.addEventListener('input', () => {
      this.state.widthKm = sliderToKm(Number(scale.value))
      this.q<HTMLElement>('#scale-value').textContent = formatKm(this.state.widthKm)
    })
    scale.addEventListener('change', () => this.emit('geometry'))

    // Every segmented group declares which state key it drives and how much work a change
    // to it costs, so adding a control never means touching this wiring again.
    this.element.querySelectorAll<HTMLElement>('[data-group]').forEach((group) => {
      const key = group.dataset.group as keyof ControlState
      const cause = (group.dataset.cause ?? 'style') as Cause
      group.querySelectorAll<HTMLButtonElement>('button[data-value]').forEach((button) => {
        button.addEventListener('click', () => {
          const raw = button.dataset.value!
          const parsed = raw === 'true' ? true : raw === 'false' ? false : raw
          ;(this.state[key] as unknown) = parsed
          group
            .querySelectorAll('button[data-value]')
            .forEach((b) => b.classList.toggle('active', b === button))
          this.emit(cause)
        })
      })
    })

    this.q<HTMLInputElement>('#title').addEventListener('input', (event) => {
      this.state.title = (event.target as HTMLInputElement).value
      this.emit('caption')
    })

    this.q<HTMLInputElement>('#coords').addEventListener('change', (event) => {
      this.state.showCoordinates = (event.target as HTMLInputElement).checked
      this.emit('style')
    })
  }

  private emit(cause: Cause): void {
    this.onChange(this.value, cause)
  }

  private q<T extends HTMLElement>(selector: string): T {
    const found = this.element.querySelector<T>(selector)
    if (!found) throw new Error(`Missing control: ${selector}`)
    return found
  }
}

/**
 * Logarithmic scale: the useful range runs from one neighbourhood to a whole metro area,
 * and a linear slider would spend most of its travel in sizes nobody prints.
 */
export function sliderToKm(value: number): number {
  const km = 0.8 * Math.pow(120 / 0.8, value / 100)
  return Math.round(km * 10) / 10
}

export function kmToSlider(km: number): number {
  return Math.round((Math.log(km / 0.8) / Math.log(120 / 0.8)) * 100)
}

export function formatKm(km: number): string {
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`
}

interface Segment {
  value: string
  label: string
}

function segmented(
  key: keyof ControlState,
  current: unknown,
  segments: Segment[],
  cause: Cause = 'style',
): string {
  const buttons = segments
    .map(
      (s) =>
        `<button type="button" data-value="${s.value}" class="${String(current) === s.value ? 'active' : ''}">${s.label}</button>`,
    )
    .join('')
  return `<div class="segmented" data-group="${key}" data-cause="${cause}">${buttons}</div>`
}

function template(state: ControlState): string {
  const formats = FORMATS.map(
    (f) => `<option value="${f.id}" ${f.id === state.formatId ? 'selected' : ''}>${f.label}</option>`,
  ).join('')

  const themes = THEMES.map(
    (t) =>
      `<button type="button" data-value="${t.id}" class="swatch ${t.id === state.themeId ? 'active' : ''}"><span style="background:${t.background};border-color:${t.ink}"></span>${t.label}</button>`,
  ).join('')

  return `
    <header class="panel-head">
      <div class="wordmark">POSTER</div>
      <p class="tagline">Any place on earth, print ready.</p>
    </header>

    <section class="group">
      <label class="label" for="query">01 / Place</label>
      <form id="search-form" class="search">
        <input id="query" type="search" placeholder="New York" autocomplete="off" />
        <button type="submit">Find</button>
      </form>
      <p class="hint">Or click the map and confirm.</p>
    </section>

    <section class="group">
      <label class="label" for="scale">02 / Area</label>
      <input id="scale" type="range" min="0" max="100" value="${kmToSlider(state.widthKm)}" />
      <div class="readout"><span id="scale-value">${formatKm(state.widthKm)}</span> across</div>
    </section>

    <section class="group">
      <label class="label" for="format">03 / Format</label>
      <select id="format">${formats}</select>
      ${segmented('orientation', state.orientation, [
        { value: 'portrait', label: 'Portrait' },
        { value: 'landscape', label: 'Landscape' },
      ], 'geometry')}
    </section>

    <section class="group">
      <label class="label">04 / Paper</label>
      <div class="swatches" data-group="themeId" data-cause="style">${themes}</div>
    </section>

    <section class="group">
      <label class="label">05 / Composition</label>
      ${segmented('composition', state.composition, [
        { value: 'caption', label: 'Caption' },
        { value: 'fade', label: 'Fade' },
        { value: 'mapOnly', label: 'Map only' },
      ])}
      <div class="sub-label">Inner map frame</div>
      ${segmented('mapFrame', state.mapFrame, [
        { value: 'false', label: 'None' },
        { value: 'true', label: 'Keyline' },
      ])}
    </section>

    <details class="group advanced" open>
      <summary class="label">06 / Street detail</summary>

      <div class="sub-label">Contrast</div>
      ${segmented('contrast', state.contrast, [
        { value: 'soft', label: 'Soft' },
        { value: 'balanced', label: 'Balanced' },
        { value: 'graphic', label: 'Graphic' },
        { value: 'extreme', label: 'Extreme' },
      ])}

      <div class="sub-label">Secondary roads</div>
      ${segmented('secondary', state.secondary, [
        { value: 'arterial', label: 'Major' },
        { value: 'mid', label: 'Mid' },
        { value: 'fabric', label: 'Fabric' },
      ])}

      <div class="sub-label">Courtyard &amp; service roads</div>
      ${segmented('service', state.service, [
        { value: 'hidden', label: 'Off' },
        { value: 'faint', label: 'Faint' },
        { value: 'normal', label: 'Normal' },
        { value: 'prominent', label: 'Strong' },
      ])}

      <div class="sub-label">Street fabric weight</div>
      ${segmented('fabric', state.fabric, [
        { value: 'whisper', label: 'Whisper' },
        { value: 'light', label: 'Light' },
        { value: 'normal', label: 'Normal' },
        { value: 'bold', label: 'Bold' },
      ])}

      <div class="sub-label">Arterial halo</div>
      ${segmented('halo', state.halo, [
        { value: 'off', label: 'Off' },
        { value: 'subtle', label: 'Subtle' },
        { value: 'strong', label: 'Strong' },
      ])}

      <div class="sub-label">Footpaths &amp; tracks</div>
      ${segmented('paths', state.paths, [
        { value: 'false', label: 'Off' },
        { value: 'true', label: 'On' },
      ])}

      <div class="sub-label">Water</div>
      ${segmented('water', state.water, [
        { value: 'off', label: 'Off' },
        { value: 'tint', label: 'Tint' },
        { value: 'deep', label: 'Deep' },
      ])}

      <div class="sub-label">Parks &amp; green</div>
      ${segmented('green', state.green, [
        { value: 'off', label: 'Off' },
        { value: 'subtle', label: 'Subtle' },
        { value: 'visible', label: 'Visible' },
      ])}
    </details>

    <section class="group">
      <label class="label" for="title">07 / Text</label>
      <input id="title" type="text" value="${escapeAttr(state.title)}" placeholder="Any language" />
      <label class="checkbox">
        <input id="coords" type="checkbox" ${state.showCoordinates ? 'checked' : ''} />
        Show coordinates
      </label>
    </section>

    <section class="group actions">
      <button type="button" id="download-svg" class="primary">Download SVG</button>
      <button type="button" id="download-png">PNG · 300 dpi</button>
      <p id="status" class="status" data-busy="false"></p>
    </section>

    <footer class="panel-foot">
      <a class="author" href="https://uz-or.com/" target="_blank" rel="noopener">
        <span class="author-ico">
          <svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="#0a0a0a"/><polygon fill="#fff" points="12,52 12,12 24,12 40,36 40,12 52,12 52,52 40,52 24,28 24,52"/></svg>
        </span>
        <span class="author-txt">
          <b>Mykhailo Nahreba</b>
          <em>Author · see the portfolio</em>
        </span>
        <svg class="author-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8.5 7H17v8.5"/></svg>
      </a>
      <span>Map data © OpenStreetMap contributors. Open source.</span>
    </footer>
  `
}

function escapeAttr(value: string): string {
  return value.replace(/"/g, '&quot;')
}
