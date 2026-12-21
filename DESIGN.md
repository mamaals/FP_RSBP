# IndusSeer design

Dial: ENERGY 2 / RHYTHM 2 / MOTION 1

## Realistic materiality

IndusSeer reads like a printed scientific atlas and physical research instrument rather than a flat animated web template. Color comes from real photographic light and archival materials: deep high-altitude navy (`#1e4366`) and sunlit cloud ochre (`#c48a3a`, highlight `#f0d490`) drawn from `atmosphere.webp` and `sky-aerial.webp`, paired with mineral teal (`#1f6461`) for concepts and warm archival paper neutrals (`#f5f2eb` ground, `#fcfbf8` cotton card surface, `#ebe6dc` stone band, `#d6cfc2` hairline border, `#16232f` slate ink).

Avoid synthetic motion, exaggerated swoops, floating loops, and flat sterile white-blue washes. Surfaces carry subtle physical depth: crisp 1px edge definition, top-edge light bevels (`inset 0 1px 0`), and grounded directional shadows cast from an upper-right daylight source. Keep optical glass (`backdrop-filter`) capped to at most two floating controls over the graph canvas; keep reading panels, proof cards, and the GraphRAG drawer on opaque archival paper for crisp WCAG AA legibility.

## Landing

Frame the hero inside a substantial warm archival mat (`#f5f2eb`) with a crisp hairline inset border. Place the editorial headline (`Fraunces` display paired with `Manrope` body) over the quiet upper-left sky of `atmosphere.webp`, opposite the lit cloud bank, backed by a calibrated natural scrim so every line of white text passes WCAG AA contrast across the entire frame. Render the photographic plate crisp and steady on load without synthetic zoom loops; keep scroll motion restrained and strictly disabled under reduced motion.

The hero contains navigation, the headline, one supporting line, and two direct actions: opening the knowledge explorer and jumping to the live example and GraphRAG preview below. Below the hero, vary section rhythm deliberately:
1. Entry directory on warm paper: split editorial lead on the left, ruled tactile links for Professional roles, ITS courses, and Concepts on the right.
2. Live Neo4j proof and GraphRAG band: use a grounded stone surface (`#ebe6dc`) with a real photographic horizon band (`sky-aerial.webp` framed as an editorial specimen plate) showing both the live Database Architects proof chain and a working GraphRAG quick-question launcher that routes directly into `/explore?ask=...`.

## Explorer and GraphRAG workspace

The graph extends across a warm cartographic linen canvas (`#f3f0e8`) with the subtle low cloud horizon (`sky-near.webp`). A floating search combobox and the selected entity sit in the upper left. A single bottom-left control strip groups zoom, fit, reset, fullscreen, filters, legend, and the accessible text view. Bottom-right holds the primary Results trigger, a direct **Ask GraphRAG** trigger, and live node counts.

Borrow compact network marks and contextual labels from Obsidian Graph View, canvas emphasis from Cosmograph, relationship inspection from Neo4j Bloom, and entity-centered exploration from Graph Commons, rendered in IndusSeer's own archival palette and typography.

Use compact circular nodes with crisp cotton halos (`#fcfbf8`), typed colors, and thin directed edges. Keep node positions stable across selection, expansion, and evidence mode changes.

## Inspector, GraphRAG drawer, and grounded motion

The inspector and the **Ask GraphRAG** drawer open on the right as opaque archival-paper panels on desktop and bounded bottom sheets on mobile, with Escape to close and focus restoration.

Inside **Ask GraphRAG**:
- Accept natural-language questions in Indonesian or English about ITS courses, concepts, technical tasks, and professional roles.
- Respect the active evidence mode (`Evidence-filtered` vs `All records`).
- Display the grounded answer, transparent retrieval telemetry (Neo4j vector hits, full-text hits, fused anchors, verified proof count, active provider), and clickable cited proofs/entities that directly focus or isolate the exact node or proof chain on the live Cytoscape canvas.
- Provide explicit empty (with real dataset example prompts), loading, and error (with named retry) states.

Keep motion at MOTION 1 (grounded, tactile): hover states, subtle active press feedback, short panel transitions under 180ms, and smooth Cytoscape camera movement. Respect `prefers-reduced-motion` everywhere.
