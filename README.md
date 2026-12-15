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
2. **Shape**: silhouette (cut to the artwork's own outline) or a fixed shape, plus border and corner rounding.
3. **Size**: longest side, base thickness, artwork height, and Flat (inlaid) or Raised colors.
4. **Magnets**: magnet size, pocket depth, pocket positions (drag them in the back view), the maker's mark,
   and a fit-test disc to check that a magnet fits before printing the whole thing.
5. **Colors**: number of colors, which color is the base, and each color's shade.

"Start over" (top right) clears everything for a new magnet.

Then download:

- **3MF for Bambu Studio**: one object, one part per color, each on its own filament slot (parts of the same
  color share a slot). Open it, set your filament colors to match the "Filament N" list on the page, and slice.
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

1. **Picture**: downscaled; a plain white background is flood-filled away (optional); colors are reduced with
   k-means. Each grid cell takes a majority vote over up to 3 x 3 source pixels, and a pixel that blends two
   palette colors (an anti-aliased edge) goes to one of those two, so edges don't turn into specks of a third
   color. Specks below the clean-up size merge into their neighbors. **Text**: drawn with a system font; outline
   bands are grown with a distance transform.
2. Everything is rasterized onto a grid whose cell is a third of "Smallest detail" (at most 900 cells across).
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

The 3MF deliberately has no `Application` tag and no `project_settings.config`. With the Bambu tag and missing
or partial project settings, the Bambu Studio command line crashed, and a full project config would carry someone
else's printer presets. Without them, Bambu Studio keeps your printer and filament presets and still loads each
part on its filament slot. Tested with Bambu Studio and the P3C 0.4 mm profiles: it sliced with no supports.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `app.css` | Page and dark UI |
| `app.js` | Steps, 3D preview, pocket editor, file exports (3MF, STL, zip) |
| `engine.js` | Artwork to meshes: color reduction, outlines, shapes, pockets, maker's mark |
| `vendor/` | three.js 0.170 and OrbitControls (MIT, see `vendor/LICENSE-three.txt`) |

## License

MIT, see `LICENSE`. The WWIU logo drawn by `drawLogo()` and the DudeLabs name are the author's marks. Replace
them with your own if you share magnets made with your copy.
