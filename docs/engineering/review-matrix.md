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
