# Methorium glossary

Terms specific to Methorium. One meaning each. Code, UI, docs and commits use these words. This file is a proposal until Enrico accepts it.

## Authoring

**Procedure**:
The ordered list of Steps for one operation, with its Actors, Site, units and Pace. Stored as `*.seq.json`; the single editable source.
_Avoid_: script, scenario, method (in code)

**Step**:
One Action by one Actor, with a duration in procedure minutes. Matches one line of a method statement.
_Avoid_: task, activity (those belong to schedules)

**Action**:
The verb of a Step, from the closed list its Actor's Asset accepts (`sail`, `attach`, `hoist`, `slew`, `lower`, `set-down`, `release` in v0.1).
_Avoid_: command, operation

**Actor**:
A named instance of an Asset in a Procedure, with its parameters (for example `hlv`, `jacket`).
_Avoid_: object, entity, model

**Load**:
An Actor that is lifted: in v0.1 the jacket.

**Carrier**:
An Actor a Load rests on before lift-off: in v0.1 the cargo barge.

**Site**:
Where the Procedure happens. v0.1 supports offshore only: water depth, seabed type and the set-down Target.

**Target**:
The plan position and heading where a Load must be set down, with a tolerance given on the set-down Step.
_Avoid_: goal, destination

**Assumed value**:
An Actor parameter the author did not take from a drawing or measurement. Listed per Actor and carried into the Timeline.
_Avoid_: default, estimate (in code)

**Proposal**:
A JSON Patch against a Procedure version, from a person or an AI helper, accepted or rejected step by step. Not built yet.
_Avoid_: suggestion, edit

## Compiling and playing

**Timeline**:
The compiled form of a Procedure: Tracks per Actor, timed Steps and Captions on one screen-time axis.

**Track**:
The keyed values of one property over screen time, such as `hlv.slew` or `jacket.support`.

**Support**:
What holds a Load at a moment: its Carrier, the crane hook, or the seabed (`fixed`).

**Pace**:
Screen seconds per procedure minute for a Step's motion, set for the Procedure and optionally per Step. Changes screen time only. Lead-in and settle are added on top of it.

**Hold**:
Procedure minutes a hoisted Load waits at the end of a hoist Step, for example for a load check.

**SceneState**:
The value of every Track at one time t. The renderer only applies it.

**Finding**:
A domain check result on a Step (reach, sling length, tolerance, hook load). A visual aid for review, not an engineering check.
_Avoid_: error, warning (as nouns for these)

## Pacing

**Shot**:
A time range on the screen clock with one camera setup. With the fixed camera of the current Styles, each Step is one Shot and the caption change is the cut.

**Lead-in**:
Still time at the start of a Shot, before its motion starts, so the viewer sees the start state. 0.5 s by default.
_Avoid_: pre-roll (that is the name of the pacing rule)

**Settle**:
Still time after a Shot's motion ends and before the next Shot. 0.5 s by default, 1 s when the end state is the point of the Step (attach, set-down, release). A hoist Hold counts as settle when it is longer.

**Dwell**:
How long a Shot is on screen alone. The minimum is the largest of the minimum shot length, caption reading time, narration length and motion plus settle.

**Shot planner**:
The part of `compile` that sets each Shot's lead-in, motion, settle and length. It adds screen time and never shortens a motion or changes Pace.

**Pacing result**:
One result of a pacing rule on the compiled Shots, captions and motions, with a severity. Not a Finding: a Finding is a domain check on the Procedure.

**Export gate**:
The decision, from the pacing results, whether an export may start: `pass`, `overridden` or `blocked`. Any error blocks. Nothing calls it yet.

**Override**:
A recorded decision to export despite named errors, with a reason of at least 15 characters, an approver and a time. Names each error exactly (`ruleId@subjectId`); no wildcards.

**Two-block**:
The hook block reaching the boom tip. Methorium flags any hook elevation within 5 m of the tip.

## Voice-over

**Voice-over**:
The spoken narration of a film, rendered outside Methorium by the yravg voice-over standard (`yravg-vo`, github.com/yravg/yravgVoiceOver). ADR 0009.
_Avoid_: TTS, audio track (in code)

**Narration line**:
What is said over one Step: the Step's `narration`, else its title. Written for the ear; pronunciation is fixed in a lexicon, never in the line.

**Voice-over clip**:
One rendered audio file per narrated Step, `<step id>.mp3`. Starts with the profile's lead-in silence; its speech length is the clip length minus that lead-in.

**Voice-over manifest**:
The `manifest.json` that `yravg-vo render` writes: standard version, profile, and each clip's text, spoken text and measured length. The only thing Methorium reads from the voice-over side.

**Stale clip**:
A clip whose text no longer matches its Step's narration line. It is dropped and reported as an error until it is re-rendered.

**Voice-over tail**:
Shot time left after a clip ends, 0.7 s (yravgVoiceOver rule 3.4). The shot planner adds screen time to keep it; the player lets a lagging clip finish inside it.

## Look

**Asset**:
A parametric generator for equipment, structure or rigging, with the Actions it accepts.
_Avoid_: prefab, model

**Lift point**:
A named attach point on a Load where a sling connects. The v0.1 jacket has four, at the top of each leg.

**Style**:
A named set of camera, colour, line and light values. Never changes a Procedure value.
_Avoid_: theme, skin

**Caption**:
On-screen text for a Step, generated from its title and number. It comes down after 7 s if the Shot is longer. **Label** is text attached to an Actor. **HUD** shows live values: hook elevation, slew, hook load, load base elevation.

**Capture**:
Rendering frames by calling `renderAt(t)` at fixed times.

## Engineering Factory review terms (proposed)

**Run** — One recorded attempt with fixed inputs, method and output evidence. A retry keeps its link to the interrupted attempt.

**Source revision** — A particular document or native attachment, including its project, revision and content digest. A document number alone cannot identify it.

**Native reconstruction** — Geometry or values computed from the selected native inputs. A drawing assembled with historical sheet positions carries a separate layout origin.

**Historical template** — A reusable arrangement or set of vector paths extracted from disclosed examples. A donor is an example used to build that template. The donor platform in a removal operation is a different concept.

**Stage** — A condition in an analysis case. A Stage can be depicted on several sheets and can span multiple Procedure Steps.

**Section profile** — A member cross section defined by dimensions and local axes. A centreline records location. An edge view shows selected boundaries. A silhouette shows the projected outline.

**Control value** — A value recorded in a reference document for checking an independent calculation. A printed total can differ from the sum of rounded components.

**Rounding interval** — The range of differences compatible with stated rounding assumptions. A value inside the interval may still differ from the printed control.

**Review hold** — A restriction on issuing a result pending evidence or a decision. Use this label for engineering HOLD. The existing **Hold** remains a duration within a Step.

**Frozen evaluation** — A comparison whose input set, model, generated output and scoring rules were fixed before viewing the answer. Disclosed cases remain calibration cases on later attempts.

**Exact sheet** — A complete, correctly identified sheet matching the reference under a specified comparison. A pixel match at one resolution does not establish native file identity.

**Applicable revision** — The issue selected for a specific purpose under the recorded document requirements. A provisional selection permits investigation while the required evidence is missing.

**Native replay** — Opening and rendering an existing editable deliverable with its dependencies. Independent reconstruction generates a new candidate without reading that deliverable.

**Viewport clip** — The paper boundary limiting what a model view displays. A rectangular bounding box can include areas excluded by the actual boundary.

**Block instance** — A placement of a reusable drawing definition. Each placement can have its own transform and attribute values.
