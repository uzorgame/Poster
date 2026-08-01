import 'maplibre-gl/dist/maplibre-gl.css'
import './styles.css'

import { bboxFor, type LatLon } from './data/geometry'
import { EMPTY_MAP_DATA, fetchMapData, type MapData } from './data/tiles'
import { aspectRatio, findFormat, sizeMm } from './poster/formats'
import { downloadPng, downloadSvg } from './poster/export'
import { coordinateLine, renderPoster } from './poster/render'
import { findTheme } from './poster/style'
import { Controls, type Cause, type ControlState } from './ui/controls'
import { searchPlace } from './ui/geocode'
import { Picker } from './ui/picker'

const app = document.querySelector<HTMLDivElement>('#app')!

const state: ControlState = {
  query: '',
  formatId: '50x70',
  orientation: 'portrait',
  themeId: 'paper',
  widthKm: 12,
  title: 'Vinnytsia',
  showCoordinates: true,
}

let center: LatLon = { lat: 49.2331, lon: 28.4682 }
let data: MapData = EMPTY_MAP_DATA
let inFlight: AbortController | null = null
let fetchTimer: number | undefined
let lastFetchKey = ''

const controls = new Controls(state, onControlChange)

const stage = document.createElement('main')
stage.className = 'stage'
stage.innerHTML = `
  <div class="map-wrap"><div id="map"></div></div>
  <div class="preview-wrap"><div id="preview" class="preview"></div></div>
`
app.append(controls.element, stage)

// Panning the map is browsing; only an explicit pick moves the poster.
const picker = new Picker(document.querySelector<HTMLElement>('#map')!, center, (next) => {
  center = next
  redraw()
  scheduleFetch()
})

const preview = document.querySelector<HTMLElement>('#preview')!

/** Everything that does not need new map data: layout, theme, text. */
function redraw(): void {
  const s = controls.value
  const format = findFormat(s.formatId)
  const aspect = aspectRatio(format, s.orientation)
  const bbox = bboxFor(center, s.widthKm, aspect)
  picker.showBbox(bbox)

  const svg = renderPoster({
    data,
    bbox,
    center,
    widthKm: s.widthKm,
    aspect,
    theme: findTheme(s.themeId),
    title: s.title,
    subtitle: coordinateLine(center),
    showCoordinates: s.showCoordinates,
  })
  preview.innerHTML = svg
  preview.style.aspectRatio = String(aspect)
}

function scheduleFetch(): void {
  window.clearTimeout(fetchTimer)
  fetchTimer = window.setTimeout(runFetch, 350)
}

async function runFetch(): Promise<void> {
  const s = controls.value
  const aspect = aspectRatio(findFormat(s.formatId), s.orientation)
  const bbox = bboxFor(center, s.widthKm, aspect)
  const key = [bbox.south, bbox.west, bbox.north, bbox.east]
    .map((v) => v.toFixed(4))
    .join(',')
  if (key === lastFetchKey) return

  inFlight?.abort()
  const controller = new AbortController()
  inFlight = controller
  controls.setBusy(true, 'Reading the map…')

  try {
    data = await fetchMapData(bbox, controller.signal)
    lastFetchKey = key
    controls.setBusy(false, `${data.lines.length.toLocaleString()} lines`)
    redraw()
  } catch (error) {
    if (controller.signal.aborted) return
    controls.setBusy(false, 'Could not load map data.')
    console.error(error)
  } finally {
    if (inFlight === controller) inFlight = null
  }
}

function onControlChange(_next: ControlState, cause: Cause): void {
  if (cause === 'search') {
    void runSearch()
    return
  }
  redraw()
  if (cause === 'geometry') scheduleFetch()
}

async function runSearch(): Promise<void> {
  const query = controls.value.query
  controls.setBusy(true, 'Searching…')
  try {
    const [best] = await searchPlace(query)
    if (!best) {
      controls.setBusy(false, 'Nothing found.')
      return
    }
    center = best.center
    controls.setTitle(best.title)
    picker.flyTo(center)
    controls.setBusy(false, '')
    redraw()
    lastFetchKey = ''
    scheduleFetch()
  } catch (error) {
    controls.setBusy(false, 'Search failed.')
    console.error(error)
  }
}

controls.element.querySelector('#download-svg')!.addEventListener('click', () => {
  downloadSvg(preview.innerHTML, slug(controls.value.title))
})

controls.element.querySelector('#download-png')!.addEventListener('click', async () => {
  const s = controls.value
  const [wMm, hMm] = sizeMm(findFormat(s.formatId), s.orientation)
  controls.setBusy(true, 'Rendering PNG…')
  try {
    await downloadPng(preview.innerHTML, slug(s.title), wMm, hMm, 300)
    controls.setBusy(false, '')
  } catch (error) {
    controls.setBusy(false, 'PNG export failed.')
    console.error(error)
  }
})

function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'poster'
  )
}

window.addEventListener('resize', () => picker.resize())

redraw()
scheduleFetch()
