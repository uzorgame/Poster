import type { IControl, Map as MapLibreMap } from 'maplibre-gl'

/**
 * Attribution as a square toggle instead of MapLibre's stock pill.
 *
 * The credit has to stay reachable — OpenStreetMap's licence requires it — but it does
 * not have to sit open across the map. A click opens it, a second click closes it.
 */
export class AttributionControl implements IControl {
  private container: HTMLElement | null = null

  onAdd(_map: MapLibreMap): HTMLElement {
    const container = document.createElement('div')
    container.className = 'maplibregl-ctrl attrib notranslate'
    container.setAttribute('translate', 'no')

    const toggle = document.createElement('button')
    toggle.type = 'button'
    toggle.className = 'attrib-toggle'
    toggle.textContent = '!'
    toggle.setAttribute('aria-label', 'Map data attribution')
    toggle.setAttribute('aria-expanded', 'false')

    const text = document.createElement('div')
    text.className = 'attrib-text'
    // The licence is satisfied by a link people can actually follow, not by the word
    // "contributors" sitting in a corner.
    text.innerHTML =
      '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>'

    toggle.addEventListener('click', () => {
      const open = container.classList.toggle('open')
      toggle.setAttribute('aria-expanded', String(open))
    })

    container.append(toggle, text)
    this.container = container
    return container
  }

  onRemove(): void {
    this.container?.remove()
    this.container = null
  }
}
