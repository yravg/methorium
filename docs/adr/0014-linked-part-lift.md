# 0014. Link explicit jacket edits to screening and Procedure

Implemented for the fictional four-leg fixture on 27 December 2026. Supersedes the CAD-only restriction in [0013](0013-focus-part-variants.md) for verified pairs. The legacy part file remains a geometry input.

## One applied design

The Pali Ijo worker checks individual solids. Before publication the viewer rebuilds the entire edited design through Rust Wasm, compiles the linked Procedure and checks for a usable timeline. Apply, part undo, redo and import all go through the same design change. A draft stays local. The changed IDs travel with both manifests, the review and the URL inputs. Recipe and screening changes retain overrides. Geometry reset returns to the default jacket. Use the review for settings plus edits. A part file carries edits and recipe only.

The TypeScript linked compiler requires a Rust verification callback for edits. The Rust CLI verifies the same inputs natively. Both recompute from recipe, edits and settings, check the complete pair including geometry, then use the recomputed values. Numeric tolerance is 1e-10 times the larger of one and the magnitude of the expected number. Member identity matters even when two variants weigh the same. Uniform manifests keep the existing contract. Detailed cases, external results, uniform recipe and drawing exports remain unavailable on edited designs. OCCT rebuilds the resolved geometry for assembly exchange.

**Compare jackets** fixes the applied recipe and settings, then evaluates it in Rust with an empty edit map and with the applied overrides. The same projected bounds, camera, scale and stress range cover both. The separate pinned comparison in Screening can compare different settings. It remains session-local.

## Rigid-body screening assumption

This is a numerical experiment. A four-leg lift needs an assumption to allocate load. We choose equal axial compliance and the small-extension limit. The frame is rigid, the four identical nominal sling lengths meet at one hook, and the dry steel weight acts through the gross volume centroid. No fabrication tolerances, unequal stiffness, sling self-weight, spreader, pre-tension or skew are modelled. The [DNV offshore lifting discussion of skew and tilt, sections 3.3 and 3.4](https://studylib.net/doc/26300397/dnv-os-h205-lifting-operations-vmo-standard-part-2-5) provides background on those limits. This model makes no standards compliance claim.

Use body coordinates in metres, east x, up y, south z. Let R be the hook rise above the lift plane from the common length L and top corner radius. H is the vertical distance in body coordinates from steel CoG to hook. Let x and z be the CoG offsets. Tilt is atan2(hypot(x,z), H). The body rotates freely until the hook and CoG align vertically. For dry factored load W = mass × DAF, the tension sum is W cos(tilt) L/R. With lift point coordinates (xi, zi), the fraction at that corner is

    [1 + (R/H) (x/xi + z/zi)] / 4

The three Cartesian force components constrain four tensions. Zero alternating diagonal component minimizes the sum of squared tensions. The resultant intersects the lift plane at (Rx/H, Rz/H) and passes through CoG. All line forces are concurrent at the hook. Reject nonpositive tensions. Nominal leg stress uses the full line force over the tubular steel section. This is a screening proxy only.

The independent landed case uses equal vertical support stiffness, four active corners, gross flooded steel buoyancy and steady broadside drag. Integrate each tube and plate edge at its own elevation. Replace the lift-plane offset term with the CoG projection directly onto the base corners. For each corner add the worst-heading drag moment increment to its factored dry reaction and divide by its own area. Reject potential uplift if the minimum submerged reaction loses contact. This pressure envelope does not represent a simultaneous set of reactions at a single heading.

## Playback and scope

For verified pairs with an edit map, Rust builds a depth table from the same recipe, overrides and settings. An empty map supplies the original in a comparison. Legacy timelines without a profile retain level playback. The Procedure controls timing, support and yaw. No renderer solves attitude.

At nominal depth below mean sea level, subtract the mass and first moments of displaced seawater at 1.025 t/m³ from dry steel. Assume flooded tubes. Distribute steel uniformly along each inclined centreline. Spread horizontal rings over one diameter clipped to the jacket height, retaining their centroid. Integrate each plate through its thickness. The waterline uses the level body at the prescribed base elevation. This approximation ignores different immersion depths across a tilted jacket. Sample endpoints, plate tops and 128 equal height intervals. Apply the four-line formula above to the net moments and weight. Reject a nonpositive lever arm or a line that loses tension.

Both evaluators interpolate body rotation vectors and factored line loads by depth. The local rotation axis is proportional to (z, 0, −x) for the effective centroid. Compose with yaw, pivot at the hook and transform all four attachment points in CAD order. Use a smoothstep for tilt over the larger of 1 m and 1.5 times the base radius times free tilt in radians, using deck and seabed clearance. This is visual easing. Line estimates switch with hook support and do not model transient load transfer. The crane readout still uses dry steel plus Procedure rigging mass. The dry screening findings remain separate from instantaneous estimates.

No wave, swing, shock, skew, load-cell data, clash analysis or lift approval is implied. See the [playback checks](../handoff/tilt-playback.md).
