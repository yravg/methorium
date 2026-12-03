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
Screen seconds per procedure minute, set for the Procedure and optionally per Step. Changes screen time only.

**Hold**:
Procedure minutes a hoisted Load waits at the end of a hoist Step, for example for a load check.

**SceneState**:
The value of every Track at one time t. The renderer only applies it.

**Finding**:
A domain check result on a Step (reach, sling length, tolerance, hook load). A visual aid for review, not an engineering check.
_Avoid_: error, warning (as nouns for these)

**Two-block**:
The hook block reaching the boom tip. Methorium flags any hook elevation within 5 m of the tip.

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
On-screen text for a Step, generated from its title and number. **Label** is text attached to an Actor. **HUD** shows live values: hook elevation, slew, hook load, load base elevation.

**Capture**:
Rendering frames by calling `renderAt(t)` at fixed times.
