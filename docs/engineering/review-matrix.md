# Engineering review matrix

These are proposed controls and acceptance tests for the [local tickets](spec.md). Look up each capability in [the catalog](capabilities.json) for its implementation evidence and limits. A capability supports part of the workflow. Its presence does not demonstrate a connected screen or a verified ticket. Preserve existing workspace IDs and links when adapting the workshop.

| Ticket | Engineer action | Related capabilities | Negative test | Stop condition |
|---|---|---|---|---|
| 01 | Start a run with a project, source date and mode | C056 C050 | Duplicate number across projects | No selection by filename alone |
| 02 | Expand the attachment tree and inspect hashes | C029 C048 | Identical child renamed | Retain overlap warning |
| 03 | Inspect local axes, offsets and section segments | C048 C066 | Override present or unsupported section | Keep unresolved members visible |
| 04 | Map Step, Stage and sheet independently | C052 C055 | Final Step lost during pagination | Block completeness |
| 05 | Freeze a trial and compare the paired sheets | C050 C064 | A donor is also the test case | Relabel calibration and exclude from blind score |
| 06 | Open component rows and reconcile centroids | C049 C065 | Missing buoyancy centre or repeated row | Withhold the result |
| 07 | Trace a projected edge to group, member and joint | C048 C066 | Two members share endpoints | Require distinct member identity |
| 08 | Inspect a viewport, title boundary and font substitution | C057 C064 | Twisted view clips a known anchor | Reject plot verification |
| 09 | Edit a dimension and preview dependent sheets | C044 C057 | Cancel after changing scale | Restore original and preserve evidence |
| 10 | Select case, coordinate basis and solver inputs | C040 C058 | Mix donor and receiver datums | Require explicit transform |
| 11 | Inspect sling direction, forces and moment residual | C038 C058 | Equilibrium fails | Withhold capacity inference |
| 12 | Compare hook, immersion and flooding histories | C053 C063 | A transient falls between samples | Flag convergence and missing histories |
| 13 | Check support transfer and reactions by Stage | C042 C058 | Support detaches | Require an applicable contact case |
| 14 | Recalculate the workbook and inspect printed controls | C049 C065 | Residual fits the rounding interval | Keep distinct from exact |
| 15 | Bind a technical requisition to material evidence | C029 C036 | Commercial sheet in mixed archive | Exclude commercial content |
| 16 | Resolve a finding and review stale outputs | C032 C047 | Evidence revision changes after review | Reopen affected findings |
| 17 | Inspect issue candidate manifest | C036 C047 | Missing check or copied approval | Retain review hold |
| 18 | Inspect parallel outputs in a blueprint | C051 C052 | One child stops mid-write | Preserve siblings and show partial state |
| 19 | Pause a worker and retry from recorded inputs | C051 C047 | Stale worker heartbeat | No success without a completed record |
| 20 | Separate exact, body, title and displacement scores | C050 C064 | Duplicate sheet or blank body | Block completeness and show denominator |
| 21 | Compare adapter versions and rejected suggestions | C034 C060 | Generated ID changes with identical geometry | Require independent source agreement |
| 22 | Reopen the selected workspace from its link | C030 C031 | Missing referenced run | No fallback to a different run |
| 23 | Inspect milestone effects of a proposed correction | C051 C032 | Unverified output enters a schedule | Keep proposal local |
| 24 | Inspect the assembly pose before Procedure playback | C059 C061 | Display offsets leak into export | Reject export and preserve Procedure |
| 25 | Qualify another engineering family | C050 C056 | Unknown title or wrong reference family | Require separate evidence |

## Integration checks

For each ticket record the permanent screen number, build revision, input fixture, expected state, observed state and evidence location. A workshop interaction establishes only UI behavior. A real binding additionally requires reopening the saved result, verifying a source change invalidates that result and testing cancellation. A direct import has no independent source verification unless the caller supplies the source inventory. Keep unavailable checks marked untested.

## M2 fictional workshop snapshot

The independent UI lane reported 24 covered interactions on the standalone build with digest `5efaccfdc9a6d432554e9fa24feb1b88e88f07b15b64a751895e1dd251fb3699`. Each row maps a workshop control to a local ticket. The N IDs belong to the prototype. They do not allocate application window numbers. Recheck integration in the real application before changing any ticket status. See the engineering handoff for reproduction and location.

| Control | M2 view | Tickets | Workshop interaction |
|---|---|---|---|
| N01 | M2 · Run / Register-launch | 01 | Existing MEDR-042 New run opens the same numbered review workspace. |
| N02 | M2 · Native-sites | 01 / 05 | Select project, date and donor. Inspect disclosed calibration. |
| N03 | M2 · Native-sources | 02 | Inspect parent digest and member index. Missing history and duplicate digest remain explicit. |
| N04 | M2 · Sources | 03 | Retain the 42 m configuration and exclude duplicate and superseded inputs. |
| N05 | M2 · Native-sources | 05 | Four distinct modes. Lock inputs and block cross-mode comparisons. |
| N06 | M2 · Native-cad | 07 | Pick JOINT MEMBER offset GRUP or SECT line for four sample shapes. |
| N07 | M2 · Native-profile | 03 | Inspect four metric profiles, source direction, web and flange detail. |
| N08 | M2 · Native-identity | 07 | Orbit the assembly, pick M13, inspect shared endpoints and trace to DXF. |
| N09 | M2 · Native-depth | 24 | Inspect depth-tested solids. Orbit, hide, restore, reverse submission order and pick the visible surface. |
| N10 | M2 · Native-cad | 07 | Isolate M12 correct N4 reject substituted IDs and match independent source_parts. |
| N11 | M2 · Steps | 04 | Reuse Step and stage checks for S9 Release and S10 Recovery. |
| N12 | M2 · Native-path-edit | 08 / 09 | Edit a local grid by command or handle. Apply or cancel, undo, redo and restore the original. |
| N13 | M2 · Native-plot | 05 | Toggle issued candidate overlay and anchors. Verify P1 and P2 independently. Unpaired pages stay ordinal. |
| N14 | M2 · Native-pixels | 05 / 20 | Inspect issued and candidate rasters, pixel differences and magnified detail. |
| N15 | M2 · Native-calc | 06 | Select workbook cells and Word component row. Dry buoyancy first moments and frame shown separately. |
| N16 | M2 · Native-calc | 06 | Compare print controls with exact possible rounding outside bounds and unknown samples. |
| N17 | M2 · Native-ledger | 06 / 14 | Inspect wet tow and operating row sets and compare buoyant centres to printed controls. |
| N18 | M2 · Native-history | 11 / 12 | Compare hook, immersion and flooding histories at a shared cursor. |
| N19 | M2 · Native-run / Factory-worker | 18 | Queue pause resume cancel and retry. Exclude partial attempts and retain checkpoint lineage. |
| N20 | M2 · Native-run | 20 | Compare three builds against fixed N7 and inspect rejected source substitution. |
| N21 | M2 · Native-run | 07 | Inspect three MCP previews with units frames and may_issue false. No tool invoked. |
| N22 | M2 · Native-stale | 16 | Invalidate sheet basis checks and submission after a correction. Preserve the frozen output. |
| N23 | M2 · Issue4D / Native-run | 17 | Use the existing review path and inspect a blocked release in the new trial. |
| N24 | M2 · Run | 22 | Reuse permanent M2 screen window favourite and keyboard controls. |

## Reproduction extensions

| Ticket | Engineer action | Related capabilities | Negative test | Stop condition |
|---|---|---|---|---|
| 26 | Register → Revision basis | C067 C056 C068 C069 | Unknown requirements and two files with conflicting bytes retain a review hold | Display both sources and request a basis. |
| 27 | Sheet manager → Block tree | C067 C057 | A cycle or absent definition marks each affected instance unresolved | Show its parent chain and allow relinking. |
| 28 | Sheet manager → Viewports | C067 C057 C064 | Ambiguous ownership or a missing clip must prevent an exact claim | Show a diagnostic outline and offer source repair. |
| 29 | Sheet manager → Title fields | C055 C064 | Wrong sheet identity, overflow or a substituted font keeps the field unresolved | Never synthesize a signature or approval. |
| 30 | Calculations → Difference inspector | C065 C068 | Conflicting tables in one issue, an unknown frame, an unverified formula or a zero total hold the result | Keep a rounding-compatible difference visible. |
| 31 | Compare → Rebuild package | C060 C064 C065 | A renamed reference duplicate, late worker, missing page or altered control blocks the affected score | Retain the prior attempt and offer a new review. |
| 32 | Runs → Scope | C056 C064 | Unmapped records or incomplete scope prevent a whole-project pass | Preserve unknowns and allow review of exclusions. |
