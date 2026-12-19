# Magnet Maker

Turn a picture or a line of text into a 3D-printable, multi-color fridge magnet. You get a base in one color,
the artwork in up to 10 colors (inlaid flush or raised), round pockets for the magnets, and a small maker's mark
engraved on the back. Downloads are ready for Bambu Studio (3MF with one filament per color) or any slicer (STL).

Everything runs in your browser. There is no server code, no build step and no account, and nothing is uploaded:
it is a folder of static files that any web server can serve, including one on your own PC.

## Run it

You need a static web server. Opening `index.html` straight from disk (`file://`) does not work, because
browsers block JavaScript modules there.

### On your own PC (quickest)

With Python 3 installed:

```
git clone https://github.com/fahillion/magnet-maker.git
cd magnet-maker
python -m http.server 8765
```

Then open http://localhost:8765/ in Chrome, Edge or Firefox. Stop it with Ctrl+C.

No Python? Either of these works from the same folder:

```
npx serve -l 8765
```
```
php -S localhost:8765
```

### On a home server with Docker

```
git clone https://github.com/fahillion/magnet-maker.git
docker run -d --name magnet-maker --restart unless-stopped -p 8080:80 \
  -v "$PWD/magnet-maker:/usr/share/nginx/html:ro" nginx:alpine
```

Then open `http://<server-address>:8080/` from any computer on your network.

### Behind an existing web server

Copy the files (everything except `.git`) into a folder your web server already serves, for example
`/var/www/html/magnets/`, and open `http://<server>/magnets/`. All paths are relative, so any subfolder works.
Plain http is fine on a home network; nothing needs a secure context.

When you update the files later, tell browsers not to keep stale copies. With nginx:

```nginx
location /magnets/ {
    add_header Cache-Control "no-cache" always;
}
```

### Requirements

- A current desktop browser (Chrome, Edge, Firefox, or Safari 16.4 or later). It needs `OffscreenCanvas` and WebGL.
- No internet access at run time: three.js is included in `vendor/`.

## Using it

1. **Artwork**: drop in a picture (logos, clip art and simple drawings work best) or type some text.
   "Smallest detail" sets how fine the outlines are; 0.4 mm matches one line from a 0.4 mm nozzle.
   **I ♥ …** makes the classic "I ♥ something" magnet: type one or two lines (I ♥ Lamp, I ♥ My Family), with
   "I ♥" above the text or in a row with it. Sticker look: white letters and a red heart on a
   black base cut to their outline. Letter style: Black Han Sans (default), Lilita One,
   Londrina Solid Black, Anton or Impact. Emoji can go in the text (type them or use "Add an emoji"); they print
   in the same three colors: light parts white, reds red, dark parts cut away to the black base. They are drawn
   with the computer's own emoji font, so they look a little different on Windows, Mac and Linux.
2. **Shape**: silhouette (cut to the artwork's own outline) or a fixed shape, plus border and corner rounding.
3. **Size**: longest side, base thickness, artwork height, and Flat (inlaid) or Raised colors.
4. **Magnets**: magnet size, pocket depth, pocket positions (drag them in the back view), the maker's mark,
   and a fit-test disc to check that a magnet fits before printing the whole thing.
5. **Colors**: number of colors, which color is the base, and each color's shade.

"Start over" (top right) clears everything for a new magnet.

Then download:

- **3MF for Bambu Studio**: one object, one part per color, each on its own filament slot (parts of the same
  color share a slot). With **P3C settings + colors** on (the default), the file also carries a complete Bambu
  project config (printer Bambu Lab P3C 0.4 nozzle, 0.20mm Standard, Bambu PLA Basic), so Bambu Studio opens it
  with every filament already in its color. Turn it off to keep your own printer and filament presets; then set
  each filament's color by hand from the list under the download buttons, which shows each color's Red, Green and
  Blue numbers (what Bambu's color picker asks for; click one to copy its hex code).
  Either way, the **Print plate** dialog is where you pick which AMS slot feeds each filament.
- **Single-color STL**: the whole magnet as one piece.
- **STL per color (.zip)**: one STL per filament, for other slicers' multi-material setups.

### Print orientation

Flat (inlaid), the default, exports **face down**: the picture is the first layers on the plate, so it comes out
smooth and flat, and the magnet pockets open upward, so nothing needs supports. Press or glue the magnets in after
printing. The face takes the texture of your build plate (a smooth plate gives a glossy face, a textured plate a
matte one). Raised colors export face up.

### Maker's mark

A small logo and a line of text (by default the WWIU arrow logo and "DudeLabs") are cut 0.4 mm into the back,
in the biggest clear spot above or below the magnet pockets. They read correctly when the magnet is turned over
sideways. In step 4 you can change the text, or turn off the logo or the whole mark. When there is no room
(small magnets, many pockets) the mark is left off and the page says so.

To use your own logo, edit `drawLogo()` in `engine.js`: it draws filled paths into a 100 x 100 box with y pointing
down. Depth, margin and size limits are in `STAMP`, just above it.

## How it works

1. **Picture**: a plain white background is flood-filled away (optional); the palette is taken from the picture's
   flat areas, sampled at up to 640 px so a small solid color (a gold statue on a spire) still counts, with
   k-means as the fallback for photos. Each source pixel is labeled, and a pixel that blends two palette colors
   (an anti-aliased edge) goes to one of those two, so edges don't turn into specks of a third color. Drawn lines
   thinner than "Smallest detail" (outlines, railings) are widened to it around their center line, so they print
   instead of vanishing without getting fatter than needed; then
   each grid cell takes a majority vote over up to 3 x 3 pixels. Specks below the clean-up size merge into their
   neighbors. **Text**: drawn with a system font; outline
   bands are grown with a distance transform.
2. Everything is rasterized onto a grid whose cell is a fifth of "Smallest detail" (at most 1400 cells across), so
   straight edges stay straight and corners and line ends stay square. Slivers and gaps thinner than the smallest
   detail are handed to their neighbors. Reading the picture is cached, so moving a magnet or changing a color is
   quicker than loading a new picture.
   The outside shape is a mask on the same grid; corner rounding is a morphological close and open of that mask,
   so it rounds any shape, including silhouettes.
3. Each mask is lightly blurred and traced with marching squares, with crossing points interpolated along the
   grid edges (smooth outlines, no stair steps; neighboring colors share the same points), then simplified,
   triangulated (earcut) and extruded. Every mesh is checked for open edges: a failing outline is rebuilt
   unsimplified, and earcut T-junctions are split, so every part is a closed, watertight solid.
4. The base gets the magnet pockets and the maker's mark cut into its back, and then everything is turned over
   for face-down printing.

The 3D preview uses calibrated lighting, so a face pointing at you shows exactly the part's color.

### Bambu 3MF notes

Bambu Studio reads filament colors only from a 3MF that names Bambu Studio as its `Application`, and with that tag
a partial `project_settings.config` crashes it, so the file has to carry a complete project config.
`bambu/p3c.js` is one, rebuilt from Bambu's stock profiles by `tools/make_bambu_template.py` for a single
filament; the app repeats the per-filament values for each color, fills in rough purge volumes from the colors
(use **Purging volumes > Auto-calculate** in Bambu Studio for its own numbers) and puts the purge tower in the
front-left corner. For another printer, run the script on a project saved for that printer and change the profile
names at its top. With the switch off, the 3MF has no `Application` tag and no project config, and Bambu keeps your
presets. Tested with the Bambu Studio command line, 1 to 5 colors and magnets up to 150 mm: colors load, slices
succeed, no supports.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `app.css` | Page and dark UI |
| `app.js` | Steps, 3D preview, pocket editor, file exports (3MF, STL, zip) |
| `engine.js` | Artwork to meshes: color reduction, outlines, shapes, pockets, maker's mark |
| `bambu/p3c.js`, `tools/make_bambu_template.py` | Bambu project config put in the 3MF (P3C), and the script that builds it |
| `vendor/` | three.js 0.170 and OrbitControls (MIT, see `vendor/LICENSE-three.txt`) |
| `vendor/fonts/` | I ♥ lettering fonts: Black Han Sans, Lilita One, Londrina Solid Black, Anton (Latin subsets from Google Fonts, SIL Open Font License, see `vendor/fonts/OFL-*.txt`) |

## License

MIT, see `LICENSE`. The WWIU logo drawn by `drawLogo()` and the DudeLabs name are the author's marks. Replace
them with your own if you share magnets made with your copy.
