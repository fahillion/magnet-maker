# Magnet Maker

Turns a picture or some text into a 3D-printable fridge magnet: a base in one color, the artwork
raised (or inlaid) on top in up to 10 colors, and round pockets on the back for glued-in magnets.
Our own take on the idea behind paid online "fridge magnet builder" tools; nothing copied.

- Runs entirely in the browser: `index.html` + `app.css` (dark UI), `app.js` (steps, 3D preview, pocket editor, exports),
  `engine.js` (artwork to meshes). three.js 0.170 vendored in `vendor/` (MIT).
- Hosted LAN-only on AI02: http://192.168.0.78/magnets/ (portal nginx, `services/portal/site/magnets/`).
- Local test: `python -m http.server 8765 --directory MagnetMaker` (preview entry `magnetmaker`).

## How it works

1. Picture: downscaled, white background flood-filled away (optional), colors reduced with k-means,
   specks below the clean-up size merged into neighbors. Each grid cell is colored by majority vote over up
   to 3x3 source pixels, and a pixel that is a blend of two palette colors (an anti-aliased edge) goes to one
   of those two, so edges don't turn into speckles of a third color. Text: rendered with a system font, outline
   bands grown with a distance transform.
2. Everything is rasterized onto a grid whose cell is a third of "Smallest detail" (default 0.4 mm, one
   nozzle line; range 0.2-1.2 mm; at most 900 cells across). The outside shape is a
   mask on the same grid: Silhouette (the artwork's own outline with its background flood-filled away, holes
   filled, grown by the border) or a fixed outline (rectangle, square, circle, oval, hexagon, octagon, heart,
   star, shield, badge, cloud) with the artwork fitted inside. "Round the corners" is a morphological close +
   open of that mask, so it rounds any shape, including silhouettes.
3. Each mask is lightly blurred (3x3 binomial) and traced with marching squares at the 0.5 level, with the crossing
   points interpolated along grid edges (smooth outlines, no stair steps; neighbors share the same points), simplified, triangulated (earcut) and extruded into a
   closed, watertight mesh. Color masks are opened and closed with a 3x3 kernel first, so no feature or
   gap is thinner than 3 cells (which would leave open mesh edges after simplifying); such thin bits are handed
   to the neighboring color first, so the base doesn't show through. Every mesh is checked for open edges: a
   failing outline is rebuilt unsimplified, and earcut T-junctions (diagonals through collinear points) are split.
   The base gets the magnet pockets cut into its bottom face.
4. Print orientation: Flat (inlaid), the default, exports face down (turned over about X): the picture is the
   first layers on the plate and the magnet pockets open upward, so no supports; magnets are pressed or glued in
   afterwards. Raised colors export face up. Checked with the Bambu CLI and the P3C 0.4 profiles: no supports.
5. Exports: Bambu Studio 3MF (one object, one part per color, each part on its own filament slot;
   identical colors share a slot), a single-color STL, a zip of one STL per filament, and a fit-test disc.

Preview: no tone mapping, and the lights are calibrated so a face pointing at the viewer shows exactly the
part's hex color (checked pixel for pixel). Real print color still depends on the filament.

## Bambu 3MF notes (tested 2026-12-14 with the Bambu Studio CLI on this PC)

- The 3MF deliberately has no `Application` tag and no `project_settings.config`. With the Bambu tag
  and no or partial project settings, the CLI crashed; a full project config would carry another
  printer's presets. Without them Bambu keeps your printer and filament presets and still loads the
  parts with their filament slots. Set the filament colors to match the "Filament N" list on the page.
- Pockets open on the back (print face up, base on the plate). Depth = magnet thickness + 0.3 mm.
