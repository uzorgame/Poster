import { FORMATS, type Orientation } from '../poster/formats'
import { THEMES } from '../poster/style'

export interface ControlState {
  query: string
  formatId: string
  orientation: Orientation
  themeId: string
  widthKm: number
  title: string
  showCoordinates: boolean
}

/**
 * Builds the control panel and reports changes. Deliberately a plain DOM module: the
 * whole app is one screen, and a framework here would be more ceremony than the
 * problem deserves.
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
    const input = this.q<HTMLInputElement>('#title')
    input.value = title
  }

  setBusy(busy: boolean, message?: string): void {
    const status = this.q<HTMLElement>('#status')
    status.textContent = message ?? ''
    status.dataset.busy = busy ? 'true' : 'false'
  }

  private wire(): void {
    const form = this.q<HTMLFormElement>('#search-form')
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      this.state.query = this.q<HTMLInputElement>('#query').value.trim()
      if (this.state.query) this.emit('search')
    })

    this.q<HTMLSelectElement>('#format').addEventListener('change', (event) => {
      this.state.formatId = (event.target as HTMLSelectElement).value
      this.emit('geometry')
    })

    this.element.querySelectorAll<HTMLButtonElement>('[data-orientation]').forEach((button) => {
      button.addEventListener('click', () => {
        this.state.orientation = button.dataset.orientation as Orientation
        this.element
          .querySelectorAll('[data-orientation]')
          .forEach((b) => b.classList.toggle('active', b === button))
        this.emit('geometry')
      })
    })

    const scale = this.q<HTMLInputElement>('#scale')
    scale.addEventListener('input', () => {
      this.state.widthKm = sliderToKm(Number(scale.value))
      this.q<HTMLElement>('#scale-value').textContent = formatKm(this.state.widthKm)
      this.emit('scale-preview')
    })
    scale.addEventListener('change', () => this.emit('geometry'))

    this.element.querySelectorAll<HTMLButtonElement>('[data-theme]').forEach((button) => {
      button.addEventListener('click', () => {
        this.state.themeId = button.dataset.theme!
        this.element
          .querySelectorAll('[data-theme]')
          .forEach((b) => b.classList.toggle('active', b === button))
        this.emit('style')
      })
    })

    this.q<HTMLInputElement>('#title').addEventListener('input', (event) => {
      this.state.title = (event.target as HTMLInputElement).value
      this.emit('style')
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

export type Cause = 'search' | 'geometry' | 'style' | 'scale-preview'

/**
 * Logarithmic scale: the interesting range runs from a single neighbourhood to a whole
 * metro area, and a linear slider would spend most of its travel in sizes nobody prints.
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

function template(state: ControlState): string {
  const formats = FORMATS.map(
    (f) =>
      `<option value="${f.id}" ${f.id === state.formatId ? 'selected' : ''}>${f.label}</option>`,
  ).join('')

  const themes = THEMES.map(
    (t) =>
      `<button type="button" data-theme="${t.id}" class="swatch ${t.id === state.themeId ? 'active' : ''}" title="${t.label}"><span style="background:${t.background};border-color:${t.ink}"></span>${t.label}</button>`,
  ).join('')

  return `
    <header class="panel-head">
      <div class="wordmark">POSTER</div>
      <p class="tagline">Any place on earth, print ready.</p>
    </header>

    <section class="group">
      <label class="label" for="query">01 / Place</label>
      <form id="search-form" class="search">
        <input id="query" type="search" placeholder="Vinnytsia, London, Madrid…" autocomplete="off" />
        <button type="submit">Find</button>
      </form>
      <p class="hint">Or just drag the map.</p>
    </section>

    <section class="group">
      <label class="label" for="scale">02 / Area</label>
      <input id="scale" type="range" min="0" max="100" value="${kmToSlider(state.widthKm)}" />
      <div class="readout"><span id="scale-value">${formatKm(state.widthKm)}</span> across</div>
    </section>

    <section class="group">
      <label class="label" for="format">03 / Format</label>
      <div class="row">
        <select id="format">${formats}</select>
        <div class="segmented">
          <button type="button" data-orientation="portrait" class="${state.orientation === 'portrait' ? 'active' : ''}">Portrait</button>
          <button type="button" data-orientation="landscape" class="${state.orientation === 'landscape' ? 'active' : ''}">Landscape</button>
        </div>
      </div>
    </section>

    <section class="group">
      <label class="label">04 / Style</label>
      <div class="swatches">${themes}</div>
    </section>

    <section class="group">
      <label class="label" for="title">05 / Text</label>
      <input id="title" type="text" value="${escapeAttr(state.title)}" placeholder="City name" />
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
      Map data © OpenStreetMap contributors. Open source.
    </footer>
  `
}

function escapeAttr(value: string): string {
  return value.replace(/"/g, '&quot;')
}
