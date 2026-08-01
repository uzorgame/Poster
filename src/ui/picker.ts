import maplibregl, { type Map as MapLibreMap, type Popup } from 'maplibre-gl'
import type { Bbox, LatLon } from '../data/geometry'
import { AttributionControl } from './AttributionControl'

/**
 * The location picker.
 *
 * Panning must never move the poster: browsing the map and choosing what to print are
 * different intentions, and conflating them means every accidental drag rebuilds the
 * poster and refetches data. A click proposes a spot, and the poster only moves once
 * that proposal is confirmed.
 */
export class Picker {
  private map: MapLibreMap
  private popup: Popup | null = null
  private ready = false

  constructor(container: HTMLElement, center: LatLon, onPick: (center: LatLon) => void) {
    this.map = new maplibregl.Map({
      container,
      style: {
        version: 8,
        sources: {
          base: {
            type: 'raster',
            tiles: ['https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png'],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors © CARTO',
          },
        },
        layers: [{ id: 'base', type: 'raster', source: 'base' }],
      },
      center: [center.lon, center.lat],
      zoom: 11,
      attributionControl: false,
    })

    this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
    this.map.addControl(
      new AttributionControl(['© OpenStreetMap contributors', '© CARTO']),
      'bottom-left',
    )

    this.map.on('load', () => {
      this.map.addSource('frame', { type: 'geojson', data: emptyFeature() })
      this.map.addLayer({
        id: 'frame-fill',
        type: 'fill',
        source: 'frame',
        paint: { 'fill-color': '#111111', 'fill-opacity': 0.05 },
      })
      this.map.addLayer({
        id: 'frame-line',
        type: 'line',
        source: 'frame',
        paint: { 'line-color': '#111111', 'line-width': 1.5 },
      })
      this.ready = true
    })

    this.map.on('click', (event) => {
      const picked: LatLon = { lat: event.lngLat.lat, lon: event.lngLat.lng }
      this.showConfirm(picked, onPick)
    })
  }

  private showConfirm(picked: LatLon, onPick: (center: LatLon) => void): void {
    this.popup?.remove()

    const node = document.createElement('div')
    node.className = 'pick'
    node.innerHTML = `
      <div class="pick-coords">${picked.lat.toFixed(4)}, ${picked.lon.toFixed(4)}</div>
      <button type="button" class="pick-confirm">Use this location</button>
    `
    node.querySelector('button')!.addEventListener('click', () => {
      onPick(picked)
      this.popup?.remove()
      this.popup = null
    })

    this.popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: true,
      className: 'pick-popup',
      offset: 10,
      maxWidth: 'none',
    })
      .setLngLat([picked.lon, picked.lat])
      .setDOMContent(node)
      .addTo(this.map)
  }

  flyTo(center: LatLon, zoom?: number): void {
    this.map.flyTo({ center: [center.lon, center.lat], zoom: zoom ?? this.map.getZoom() })
  }

  /** Draws the exact rectangle that will be printed. */
  showBbox(bbox: Bbox): void {
    if (!this.ready) {
      this.map.once('idle', () => this.showBbox(bbox))
      return
    }
    const source = this.map.getSource('frame') as maplibregl.GeoJSONSource | undefined
    source?.setData({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [bbox.west, bbox.south],
            [bbox.east, bbox.south],
            [bbox.east, bbox.north],
            [bbox.west, bbox.north],
            [bbox.west, bbox.south],
          ],
        ],
      },
    })
  }

  resize(): void {
    this.map.resize()
  }
}

function emptyFeature(): GeoJSON.Feature {
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[]] } }
}
