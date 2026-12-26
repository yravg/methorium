# 3D Build review

Open **3D Build** in the shared stage toolbar. This is a modal inspector on the current workspace. It pauses playback and requires valid pending CAD edits. Its independent inspection offsets never change the Procedure or the solver model.

1. Select an optional local PNG or JPEG for comparison. It stays in memory until the dialog closes.
2. Inspect the current design or load a parts array. **Save parts JSON** exports the inventory in metres with Y up. Use unique IDs. A tube uses two endpoints and a positive outside diameter. A box uses opposite corners. The limit is 2,000 parts.
3. Drag to orbit. Select a part to isolate it visually. Scroll or use the slider for radial separation. This is a display effect. It cannot validate an installation path.
4. Use **Articulate** to move all joints through the same fraction of their stops. Export the current pose as GLB for Three.js or import it via Blender's glTF importer. Selection and separation are excluded. Tubes have a solid display surface. Wall thickness, stresses, bores and physical constraints are outside this representation.
5. Run `node scripts/build-review.mjs parts.json review.html` from the repository root after installing dependencies. A new, self-contained HTML file includes the local viewer, inventory and Three.js licence. Keep it in an approved location. No external hosting is required.

Fictional example

```json
[
  {"id":"base","shape":"box","a":[-1,0,-1],"b":[1,0.2,1]},
  {"id":"mast","shape":"tube","a":[0,0.2,0],"b":[0,2,0],"diameter":0.25}
]
```

## MCP

Start the existing bridge with `python3 cad-swarm-player/bridge/freefall_cad_mcp.py --port 7890 mcp --no-backend` for these local checks. Connect via stdio. The full bridge also lists other tools that can interact with the CAD player. Restrict client permissions to the three tools below for review.

| Tool | Inputs and output | Check |
|---|---|---|
| methorium_build | Pass the array as parts. For model output supply source_parts from an independent parser in the same Y-up metres and order. Require source_matched true. Without this optional field the check covers structure only. Save the returned parts array to JSON. | Reject duplicate IDs and invalid dimensions. |
| methorium_viewport | Paper width and height, window and title as left, bottom, width, height, model_center, view_height and model XY anchors in mm. | Reject clipping or title overlap. For a top view, optionally supply target XY and twist_deg counterclockwise. model_center is in rotated display coordinates. Tilted cameras are unsupported. |
| methorium_balance | Link endpoints in metres from attachment to hook, centroid in metres, weight and tensions in kN. Z up. | Return static residuals in kN and kN m. |

Never pass Y-up display coordinates to the Z-up balance tool without a verified transform. All three tools return may_issue false. Run `python3 -m unittest discover -s scripts/engineering` for the bridge and calculation checks.

## Display joints and measured outlines

An optional part field `"hinge":{"pivot":[0,1,0],"axis":"Z","stop":-60,"parent":"base"}` uses assembly coordinates in the initial pose. Choose X, Y or Z and a signed, nonzero angle in degrees up to 180 in magnitude. Omit parent for a root or name an earlier part. The parent transform acts on the rotated child. A GLB records one pose. Reload the JSON to change joint controls.

With NumPy, OpenCV and ezdxf installed, run `python3 scripts/engineering/raster_cad.py source.png review.dxf --pixels-per-mm 8` on a calibrated front view of a white rectangular plate with black circular holes. Replace 8 with the verified scale. Inspect the exported geometry independently. Perspective images, unknown scale and arbitrary products require other methods.

## Design provenance and scope

The [creator's chapter list](https://youtu.be/JAK_xEmRack) informed the workflow. The five chapters start at 04:56, 05:40, 06:29, 10:58 and 15:02. The creator links [blender-to-web](https://github.com/cth9191/blender-to-web). This implementation uses Methorium's CAD core, the existing bridge and Three.js with its glTF exporter. No creator assets or video frames were imported. No timing or visual parity score is available.

Research difficulty is 8.5/10 for reliable cross-renderer transforms and 9.8/10 for measured motion parity. Next measure reference frames on matching viewports. Require an authorized local clip for the reanimate comparison.
