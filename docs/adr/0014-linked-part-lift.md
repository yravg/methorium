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

The Procedure supplies motion, timing and support transfers. The edited geometry, dry mass and threshold findings follow it. The three.js and Blender renderers apply the prescribed level poses. Estimated free-hang tilt is displayed separately. During suspension, the playback crane carries dry jacket plus the Procedure rigging mass. Static screening applies the dynamic factor to steel alone. No dynamics, new solver job, joint deduction, clash assessment, soil capacity or lift approval is inferred.
