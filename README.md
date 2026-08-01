# Poster

Turn any place on earth into a print-ready map poster, in the browser. No account, no
watermark, no server — the whole thing is a static page.

**[Open the app →](https://uzorgame.github.io/Poster/)**

## What it does

Pick a spot, choose a paper size, and get a poster of that city's streets. The output is
**SVG**: one vector file that prints as cleanly on a postcard as on A1, and that a print
shop can open in Illustrator. PNG at 300 dpi is there too, for people who just want a file.

## How it works

Map data comes from **vector tiles** rather than a live Overpass query. Tiles arrive from
a CDN in under a second, are already generalised per zoom level so a wide frame does not
drown in driveways, and cannot rate-limit you mid-edit.

The interesting part is the drawing. A map rendered with one ink and eight line widths
reads as hatching, not as a city — the eye groups by lightness first and width second, so
every road class lands on the same visual plane. Each class here carries **its own opacity
as well as its own width**: arterials at full ink, the residential fabric as a pale
texture. That separation is what produces figure and ground.

Two details that matter more than they look:

- Opacity sits on a group per class, never on the strokes. Segments of one road overlap at
  every junction, and per-stroke alpha would stack into a dark blot at each of them.
- Water polygons are filled with the default `nonzero` rule. Each tile carries a buffer of
  its neighbours' geometry, so their polygons overlap along every seam; under `evenodd`
  those overlaps cancel and punch the harbour full of rectangular holes.

Print width sets a minimum stroke — a press cannot hold a line under about 0.12 mm — and
width lost to that floor is repaid as tint, so ink mass stays honest at small sizes.

## Running it

```bash
npm install
npm run dev
```

## Stack

Vite, TypeScript, MapLibre GL for the location picker, `@mapbox/vector-tile` for decoding.
No framework: the app is one screen.

## Credits

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. Basemap
tiles for the picker © CARTO. Vector tiles by [OpenFreeMap](https://openfreemap.org).

Built by [Nahreba Mykhailo](https://uz-or.com).
