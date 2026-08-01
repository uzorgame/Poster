import 'maplibre-gl/dist/maplibre-gl.css'
import './styles.css'

import { bboxFor, type LatLon } from './data/geometry'
import { EMPTY_MAP_DATA, fetchMapData, type MapData } from './data/tiles'
import { aspectRatio, findFormat, sizeMm } from './poster/formats'
import { downloadPng, downloadSvg } from './poster/export'
import { coordinateLine, type PosterSpec } from './poster/render'
import { findTheme } from './poster/style'
import { Controls, type Cause, type ControlState } from './ui/controls'
import { searchPlace } from './ui/geocode'
import { Picker } from './ui/picker'
import { PosterView } from './ui/PosterView'

const app = document.querySelector<HTMLDivElement>('#app')!

// 40°42'46"N 74°00'22"W — lower Manhattan.
const DEFAULT_CENTER: LatLon = { lat: 40.712778, lon: -74.006111 }

/**
 * The opening view is a deliberate composition, not a neutral one: a first-time visitor
 * should land on something worth looking at rather than on a blank set of defaults.
 *
 * Everything here is a starting point only. Nothing in the app writes back into this
 * state on its own — changing the location, the paper or the theme never re-decides a
 * choice the user has already made.
 */
const state: ControlState = {
  query: '',
  formatId: '50x70',
  orientation: 'portrait',
  themeId: 'paper',
  widthKm: 12,
  title: 'New York',
  showCoordinates: true,
  composition: 'fade',
  mapFrame: true,
  contrast: 'graphic',
  secondary: 'mid',
  service: 'normal',
  paths: false,
  fabric: 'normal',
  halo: 'subtle',
  water: 'deep',
  // Green competes with the street fabric on white paper and adds little; it earns its
  // place on the darker themes, where the user can switch it on.
  green: 'off',
}

let center: LatLon = DEFAULT_CENTER
let data: MapData = EMPTY_MAP_DATA
let dataVersion = 0
let inFlight: AbortController | null = null
let fetchTimer: number | undefined
let redrawTimer: number | undefined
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

const previewEl = document.querySelector<HTMLElement>('#preview')!
const view = new PosterView(previewEl)

function buildSpec(): PosterSpec {
  const s = controls.value
  const format = findFormat(s.formatId)
  const [printWidthMm] = sizeMm(format, s.orientation)
  const aspect = aspectRatio(format, s.orientation)
  return {
    data,
    bbox: bboxFor(center, s.widthKm, aspect),
    center,
    widthKm: s.widthKm,
    aspect,
    printWidthMm,
    theme: findTheme(s.themeId),
    roads: {
      contrast: s.contrast,
      secondary: s.secondary,
      service: s.service,
      paths: s.paths,
      fabric: s.fabric,
      halo: s.halo,
    },
    water: s.water,
    green: s.green,
    composition: s.composition,
    mapFrame: s.mapFrame,
    title: s.title,
    subtitle: coordinateLine(center),
    showCoordinates: s.showCoordinates,
  }
}

let previewAspect = 1

/** Fits the poster inside its pane without cropping it, whichever way the pane is shaped. */
function fitPreview(): void {
  const wrap = previewEl.parentElement
  if (!wrap) return
  const style = getComputedStyle(wrap)
  const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
  const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
  const availableW = wrap.clientWidth - padX
  const availableH = wrap.clientHeight - padY
  if (availableW <= 0 || availableH <= 0) return

  const byWidth = availableW / previewAspect
  const height = Math.min(byWidth, availableH)
  previewEl.style.height = `${Math.floor(height)}px`
  previewEl.style.width = `${Math.floor(height * previewAspect)}px`
}

function redraw(): void {
  const spec = buildSpec()
  picker.showBbox(spec.bbox)
  view.update(spec, dataVersion)
  previewAspect = spec.aspect
  fitPreview()
}

/** Typing is continuous; repainting on every keystroke is not worth it. */
function scheduleRedraw(): void {
  window.clearTimeout(redrawTimer)
  redrawTimer = window.setTimeout(redraw, 120)
}

function scheduleFetch(): void {
  window.clearTimeout(fetchTimer)
  fetchTimer = window.setTimeout(runFetch, 350)
}

async function runFetch(): Promise<void> {
  const bbox = buildSpec().bbox
  const key = [bbox.south, bbox.west, bbox.north, bbox.east].map((v) => v.toFixed(4)).join(',')
  if (key === lastFetchKey) return

  inFlight?.abort()
  const controller = new AbortController()
  inFlight = controller
  controls.setBusy(true, 'Reading the map…')

  try {
    data = await fetchMapData(bbox, controller.signal)
    dataVersion++
    lastFetchKey = key
    controls.setBusy(false, `${data.lines.length.toLocaleString('en')} lines`)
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
  if (cause === 'caption') {
    scheduleRedraw()
    return
  }
  redraw()
  if (cause === 'geometry') scheduleFetch()
}

async function runSearch(): Promise<void> {
  controls.setBusy(true, 'Searching…')
  try {
    const [best] = await searchPlace(controls.value.query)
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
  downloadSvg(view.markup(), slug(controls.value.title))
})

controls.element.querySelector('#download-png')!.addEventListener('click', async () => {
  const s = controls.value
  const [wMm, hMm] = sizeMm(findFormat(s.formatId), s.orientation)
  controls.setBusy(true, 'Rendering PNG…')
  try {
    await downloadPng(view.markup(), slug(s.title), wMm, hMm, 300)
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

window.addEventListener('resize', () => {
  picker.resize()
  fitPreview()
})

// The panel and the map are built once at module scope, so a hot update would leave the
// old DOM on screen wired to listeners from the previous module instance — controls that
// look fine and do nothing. A full reload is the honest behaviour here.
if (import.meta.hot) import.meta.hot.accept(() => location.reload())

redraw()
scheduleFetch()
