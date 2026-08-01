import {
  CHROME_ID,
  MAP_BODY_ID,
  renderChrome,
  renderMapBody,
  renderPoster,
  type PosterSpec,
} from '../poster/render'

/**
 * Keeps the poster on screen and updates as little of it as possible.
 *
 * Re-serialising the whole document on every keystroke means the browser re-parses a
 * multi-megabyte SVG for a one-character change, which is what made the tool feel slow.
 * The view therefore compares three keys — structure, map, caption — and touches only the
 * layer whose inputs actually moved.
 */
export class PosterView {
  private container: HTMLElement
  private structureKey = ''
  private mapKey = ''
  private chromeKey = ''

  constructor(container: HTMLElement) {
    this.container = container
  }

  update(spec: PosterSpec, dataVersion: number): void {
    const structure = [
      spec.aspect,
      spec.composition,
      spec.mapFrame,
      spec.theme.id,
      spec.showCoordinates,
    ].join('|')
    const map = [
      structure,
      dataVersion,
      spec.bbox.south,
      spec.bbox.west,
      spec.bbox.north,
      spec.bbox.east,
      spec.widthKm,
      spec.printWidthMm,
      spec.water,
      spec.green,
      JSON.stringify(spec.roads),
    ].join('|')
    const chrome = [structure, spec.title, spec.subtitle].join('|')

    if (structure !== this.structureKey) {
      this.container.innerHTML = renderPoster(spec)
      this.structureKey = structure
      this.mapKey = map
      this.chromeKey = chrome
      return
    }
    if (map !== this.mapKey) {
      this.byId(MAP_BODY_ID).innerHTML = renderMapBody(spec)
      this.mapKey = map
    }
    if (chrome !== this.chromeKey) {
      this.byId(CHROME_ID).innerHTML = renderChrome(spec)
      this.chromeKey = chrome
    }
  }

  /** Serialised copy for download. */
  markup(): string {
    return this.container.innerHTML
  }

  private byId(id: string): Element {
    const found = this.container.querySelector(`#${id}`)
    if (!found) throw new Error(`Poster layer missing: ${id}`)
    return found
  }
}
