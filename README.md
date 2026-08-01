# Poster

Turn any place on earth into a print-ready map poster, in the browser.

**[Open the app](https://uzorgame.github.io/Poster/)**

## Why this exists

Minimalist city map prints — a black-and-white street map with the city name and its
coordinates underneath — are sold everywhere. Etsy, Mapiful, Grafomap, a hundred smaller
shops. A single digital file typically costs between 15 and 50 dollars, and a framed print
considerably more.

The map data behind every one of them is OpenStreetMap, which is free and open. What is
being sold is not the data. It is the knowledge of how to turn that data into something
worth hanging on a wall, and the fact that most people have no way to do it themselves.

So this does it for free. Pick a place, choose a paper size, download a file that is ready
for a print shop. No account, no watermark, no export limit, no upsell. The whole thing is
a static page with no backend, so there is nothing to pay for and nothing to shut down.

If you want a physical print, take the file to any print service. That part costs money
because paper and ink cost money. The design should not.

## What you get

The output is **SVG**, not a screenshot. One vector file prints as cleanly on a postcard as
it does on A1, opens in Illustrator or Inkscape if you want to edit it, and stays a few
hundred kilobytes either way. PNG at 300 dpi is also available for people who just want an
image.

Standard sizes are included: A4 through A1, 30x40, 50x70 and 60x90 centimetres, and the
common inch formats from 4x6 up to 24x36, in portrait or landscape.

## How it works

### Where the data comes from

Map geometry is read from **vector tiles**, not from a live Overpass query. Overpass is a
shared free service that queues requests and can take minutes or fail outright; tiles come
off a CDN in under a second, cannot rate-limit you in the middle of an edit, and are
already generalised per zoom level, so a poster covering a whole metropolitan area does not
drown in driveways. The zoom level is chosen automatically to keep the tile count sane,
which means detail follows scale without anyone having to configure it.

### Why it does not look like a screenshot of a map

This is the part that took the most work. A map drawn with a single ink colour and eight
different line widths reads as hatching, not as a city. The eye groups by lightness first
and by width second, so every road class ends up on the same visual plane and there is no
figure and no ground.

Here, each road class carries **its own opacity as well as its own width**. Motorways sit
at full ink, the residential street fabric sits at well under half, and the classes in
between step down a measured ladder. That separation is what produces the look these
posters are bought for: a black arterial network reading clearly on top of a pale texture
of streets.

Two implementation details matter more than they look:

- **Opacity is set on a group per class, never on individual strokes.** Segments of the same
  road overlap at every junction. Per-stroke alpha would stack at each of those overlaps
  and paint a darker dot on every intersection, dirtying exactly the places the eye lands.

- **Water is filled with the default `nonzero` rule, not `evenodd`.** Each vector tile
  carries a buffer of its neighbours' geometry, so water polygons from adjacent tiles
  overlap along every seam. Under `evenodd` those overlaps cancel out and punch the harbour
  full of rectangular holes — a visible grid across the water. The `nonzero` rule fills
  them, and still cuts genuine holes correctly, because inner rings in vector tiles wind
  in the opposite direction.

### Printing

Print width feeds back into the drawing. A press cannot hold a line much thinner than
0.12 mm, so on small formats the finest classes would simply vanish. Instead of letting
them disappear, the renderer clamps the stroke to the printable minimum and repays the
width it could not use as a reduction in opacity, which keeps the total amount of ink
close to what the design intended.

### Performance

The document is split into a geometry layer and a styling layer, and projection results are
cached per frame. Restyling a city of a hundred thousand road segments takes under twenty
milliseconds, and editing the caption does not touch the map at all.

## Controls

- **Place** — search by name, or click the map and confirm. Panning alone never moves the
  poster, so browsing and choosing stay separate actions.
- **Area** — how many kilometres across the poster covers.
- **Format** — paper size and orientation.
- **Paper** — four themes: Paper, Sand, Ink, Blueprint.
- **Composition** — caption, a version where the map dissolves into the paper behind the
  text, or the map alone. Optional inner keyline around the map.
- **Street detail** — contrast, whether secondary roads join the arterials or the fabric,
  how present courtyard and service roads are, overall fabric weight, an arterial halo,
  footpaths, water and parks.
- **Text** — free text in any script, so a Tokyo poster can say 東京, plus optional
  coordinates.

## Running it locally

```bash
npm install
npm run dev
```

## Stack

Vite and TypeScript, MapLibre GL for the location picker, `@mapbox/vector-tile` for
decoding tiles, and a hand-written SVG renderer. No UI framework: the application is one
screen and a framework would be more ceremony than the problem deserves.

## Credits and licence

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, available
under the Open Database License. Vector tiles served by
[OpenFreeMap](https://openfreemap.org). Basemap tiles in the location picker © CARTO.

Posters you make with this are yours. Attribution for the underlying map data stays with
OpenStreetMap, as its licence requires.

Built by [Nahreba Mykhailo](https://uz-or.com).
