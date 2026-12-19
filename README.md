# Evergreen Typography

A little Christmas experiment: type anything and your words arrange themselves into a
Christmas tree — every letter sculpted from fir branches, dusted with snow, hung with
fairy lights and baubles, and crowned with a star. Brush the cursor across the tree and
the branches bend and rustle under your hand.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## How it works

1. **Glyphs → geometry.** OpenType.js reads the display font (Archivo Black, SIL OFL —
   `public/fonts/`). Each glyph's contours become Three.js shapes (counters resolved by
   winding + containment) and are extruded with a small bevel. Whole words — never
   split — are stacked into a fir silhouette (`createTreeLayout.ts`): each row takes
   the number of words that best fits a smoothly widening triangle, with letter size
   growing gently from tip to base so the outline stays clean. A wooden trunk and a
   faceted, self-lit spinning star complete the tree.
2. **Foliage.** Three reusable sprig geometries (branch with side twigs, fresh tip, dense
   tuft) are built once from individual flat fir needles with baked occlusion and paler
   undersides. Sprig positions come from area-weighted, spacing-thinned surface sampling
   of each letter's front and sides; each sprig is laid along the surface, lifted, and
   steered so its tip stays over the letter, which keeps words readable.
   Where the letter body shows between sprigs it carries a procedurally drawn
   needle texture, so gaps read as dense foliage rather than flat colour.
3. **Snow.** Lumpy snow deposits rest on upward-facing walls and along the top edges of
   strokes, in noise-driven drifts. A shader also frosts needles that face the sky in
   snowy areas.
4. **Rendering.** Everything is drawn with a handful of fixed-capacity `InstancedMesh`es.
   A keystroke rewrites instance buffers in place. Sprouting, withering, gliding to new
   layout positions, and wind sway all run in the vertex shader from per-instance
   attributes, with matching shadow-depth materials. Letter bodies are instanced per
   character, so a whole tree is a handful of draw calls. The pointer is projected
   onto the tree and bends nearby sprigs in the same shader. Shadows refresh at a low
   rate while letters animate and are otherwise static.
5. **Edits.** Each letter already on screen is matched to the nearest slot in the new
   tree that needs the same character and flies there; only missing letters sprout
   (top row first) and only surplus letters wither. Letter bodies reuse per-character
   GPU geometry and animate by transform, so edits never re-upload vertex data, and
   shadows are re-rendered only while something is moving. Per-letter data is
   cached per character (two seeded variations each) and common characters are
   pre-generated during idle time. Foliage density adapts to a per-device instance budget.

## Structure

```
src/
  app/                     layout, page, global styles
  components/layout/       Header, Footer
  components/typography/   TextInput, ExperienceInstructions, TypographyExperience
  components/scene/        Scene (lazy, client-only), CameraController, Lighting,
                           EvergreenText, InstancedLayer, SnowLayer, ShadowGround,
                           LoadingFallback
  hooks/                   useTextGeometry, useResponsiveScene
  lib/geometry/            font loading, glyph shapes, extrusion, layout, surface sampling
  lib/foliage/             needles, sprig clusters, foliage + snow distribution
  lib/materials/           evergreen / snow materials and the shared growth shader patch
  lib/scene/               glyph cache, instance composition, edit diffing, shared clock
  lib/utils/               seeded randomness, disposal helpers
  store/                   Zustand store (text, status)
  types/                   shared types
```

## Notes

- `prefers-reduced-motion` disables growth, glide, sway and pointer parallax.
- Without WebGL the message is shown in plain display type with an explanation.
- Characters the font can't draw (emoji, etc.) are left out with a quiet notice; input is
  capped at 32 characters.
- The single console warning (`THREE.Clock … deprecated`) comes from inside
  `@react-three/fiber`, not from this project's code.
