# CAD Focus and kernel evaluation

## Continue prompt

> Resume github.com/yravg/methorium on codex/cad-focus at or after e7de37a. Read AGENTS.md, this file, docs/product/ijo-results.md and ADR 0011. Run npm test, npm run build, npm run test:lab and node scripts/test-cad-focus.mjs. Keep the existing default CAD layout, the fictional fixture and the optional kernel comparison separate. If further kernel evaluation is requested, test one asymmetric drilled plate and a near-tangent cut against independent analytic fixtures before considering any viewer dependency. Reject incomplete assemblies. No release or engineering approval.

| Work | State | Evidence |
| --- | --- | --- |
| Focus | Done on branch | e7de37a · CAD and draft layout toggle, part picker, Geometry inspector, explicit edits, URL and offline demo. Browser tests passed at 1600, 1024, 390 and 360. |
| Baseline | Done for existing tests | e7de37a · 289 app tests, production build with existing chunk warning, lab checks at three widths, 25 Rust tests, strict Clippy, two OCCT tests. |
| Pali Ijo CLI | Done for fixture | e7de37a · two native runs, 96 individual jacket STEP checks per run plus analytic bore in second run. 59 solids became one on multi-product re-export. Keep OCCT. |
| Wasm | Part open | e7de37a · stock failed all 44 pipes. Experimental logger adjustment succeeded for all 48 parts in Chromium. Third-party files excluded. Other browsers, other inputs and worker performance untested. |
| Integration | Open | No new kernel dependency, native app deployment, WS2 merge or main change. No changes to Procedure semantics. |

Follow the [benchmark and reproduction instructions](../product/ijo-results.md). The probe records partial failures by design. A zero process exit does not imply an acceptable assembly or a complete browser run.

Use `npm run dev` and `/?mode=cad&focus=1`. Build a fresh offline file with `node scripts/cad/focus-demo.mjs /tmp/Methorium-CAD.html` using an unused path. This bundle uses a hash for file URL state. The normal viewer uses its existing query parameters. Local demo tested in Chromium for selection, edit, reload, layout switch, drawing and stale solver exclusion. No physical touch or Safari check. Drafts remain session-local.

Local R00 files are in `~/Documents/Methorium/CAD-Focus-R00/`. Open Methorium-CAD.html or Jacket-benchmark.html directly. Unzip Jacket-tests.zip into a new directory for numerical evidence and fictional STEP outputs. The rejected roundtrip.step is diagnostic only. Local scratch in `.reanimate/ijo/` includes run02, wasm, wasm-probe and the disposable probe source. No external product code or footage belongs in the repository. Preserve the pre-existing untracked .ignore.

Layout studies used Robo Capture by Jay / RoboLabs (robonuggets.com), CC BY 4.0.
