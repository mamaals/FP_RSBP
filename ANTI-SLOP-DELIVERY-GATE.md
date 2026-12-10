# IndusSeer redesign verification

## Visual and interaction checks

| Check | Evidence |
| --- | --- |
| Reference direction | Compared browser renders against the three supplied screenshots. The white inset framing, large left-aligned type, photographic upper and lower cloud layers, and offset graph preview carry the visual direction. |
| Responsive layouts | Home and Explorer were rendered in Firefox at 375, 768, 1024, 1440 and 1920 CSS pixels. Browser checks at each width found no horizontal overflow. |
| Landing motion | Both cloud images loaded. The headline settled at full opacity, and selecting a node highlighted the related records in the live-data preview. |
| Dataset and branches | The embedded Neo4j snapshot contains 820 nodes and 1,579 relationships. Database Architects shows 25 nodes, 31 relationships and 14 distinct tasks in evidence-filtered mode. All-records mode shows 32 nodes and 51 relationships for the same role. |
| Proof interaction | Selecting a proof preserved the Cytoscape instance and unrelated branches. The proof and background edges received distinct emphasis. Isolate and restore kept the original branch count. |
| Graph animation | Zoom changed over several rendered frames. Node selection moved the viewport to the selected node. The responsive graph exports were inspected with the application’s fonts and colors. |
| Layout evaluation | Compared built-in breadth-first, force-directed and concentric layouts on the role and reverse-course results. The ordered hierarchical layout kept entity kinds together and gave the directional relationships a predictable reading order. |
| Academic safeguards | Existing audit filtering and reasoning policies remain in use. Tests cover stored facts, reverse traversal, proof deduplication and branch preservation. Full names are present in the inspector and text view. |
| Local serving | The browser opened the Next.js production server at `localhost:3000` and loaded the hero preview, catalog and graphs from Neo4j. In the explorer, isolating the selected proof showed 4 nodes and 3 edges. Expanding Data Modeling grew the full graph to 28 nodes and 34 edges. Fullscreen and reverse course exploration worked in the live browser. |
| Build | The production Next.js build succeeded in the project terminal. The command compiled and type-checked the app and generated all five static pages. |

## Verification boundary

The five-width Firefox harness used the actual React components, Motion, Cytoscape, styles and images with query results from an embedded Neo4j snapshot. The live browser separately exercised the actual production build and its server-side Neo4j connection. A final compact-preview refinement moved its controls below the canvas and limits relationship labels to interaction so the mobile graph stays clear.
