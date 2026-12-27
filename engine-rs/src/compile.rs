//! Compile a validated Procedure into a Timeline (`src/core/compile.ts`). Pure: the same input
//! gives the same output. Domain problems become Findings; they never panic.

use indexmap::IndexMap;

use crate::fmt::{js_num, to_fixed};
use crate::geometry::{hook_position, rigging_drop};
use crate::pacing::Thresholds;
use crate::pacing::plan::{StepTimingInput, caption_window, plan_step_timing};
use crate::schema::{Action, Actor, CraneVesselParams, Placement, Procedure, Step};
use crate::timeline::*;
use crate::voiceover::{VoiceOverManifest, match_voice_over};

/// Minimum gap between hook and boom tip. Below this the hook block would two-block.
pub const TWO_BLOCK_GAP: f64 = 5.0;
/// How far the hook may be off the load centre in plan when rigging is attached.
pub const ATTACH_PLAN_TOLERANCE: f64 = 1.0;
/// Fraction of an attach step spent moving the hook; the rest is connecting slings.
const ATTACH_MOVE_FRACTION: f64 = 0.6;

fn is_outcome(action: &str) -> bool {
    matches!(action, "attach" | "set-down" | "release")
}

#[derive(Default)]
pub struct CompileOptions<'a> {
    /// A parsed yravgVoiceOver manifest. Shots grow to fit each clip.
    pub voice_over: Option<&'a VoiceOverManifest>,
}

pub struct CompileResult {
    pub timeline: Timeline,
    /// Domain checks on the Procedure.
    pub findings: Vec<Finding>,
}

struct Ctx<'a> {
    p: &'a Procedure,
    tracks: IndexMap<String, Track>,
    findings: Vec<Finding>,
}

fn crane_of(a: &Actor) -> Option<(&Placement, &CraneVesselParams)> {
    match a {
        Actor::CraneVessel {
            placement, params, ..
        } => Some((placement, params)),
        _ => None,
    }
}

impl<'a> Ctx<'a> {
    fn find(&mut self, severity: Severity, code: &str, step: Option<&str>, message: String) {
        self.findings
            .push(Finding::new(severity, code, step, message));
    }

    fn scalar(&mut self, key: &str, unit: &str, initial: f64) -> String {
        if !matches!(self.tracks.get(key), Some(Track::Scalar { .. })) {
            self.tracks.insert(
                key.to_string(),
                Track::Scalar {
                    unit: unit.into(),
                    keys: vec![ScalarKey {
                        t: 0.0,
                        v: initial,
                        ease: Ease::Linear,
                    }],
                },
            );
        }
        key.to_string()
    }

    fn keys(&mut self, key: &str) -> &mut Vec<ScalarKey> {
        match self.tracks.get_mut(key) {
            Some(Track::Scalar { keys, .. }) => keys,
            _ => unreachable!("scalar track {key} is created before use"),
        }
    }

    fn current(&mut self, key: &str) -> f64 {
        self.keys(key).last().map(|k| k.v).unwrap_or(0.0)
    }

    /// Hold the current value until t0, then ease to v1 at t1.
    fn mv(&mut self, key: &str, t0: f64, t1: f64, v1: f64) {
        let keys = self.keys(key);
        let last = *keys.last().expect("scalar track without keys");
        if t0 > last.t {
            keys.push(ScalarKey {
                t: t0,
                v: last.v,
                ease: Ease::Linear,
            });
        }
        keys.push(ScalarKey {
            t: t1,
            v: v1,
            ease: Ease::InOut,
        });
    }

    fn support(&self, load: &str) -> Option<LoadSupport> {
        match self.tracks.get(&format!("{load}.support")) {
            Some(Track::Support { keys }) => keys.last().map(|k| k.v.clone()),
            _ => None,
        }
    }

    fn set_support(&mut self, load: &str, t: f64, v: LoadSupport) {
        if let Some(Track::Support { keys }) = self.tracks.get_mut(&format!("{load}.support")) {
            keys.push(DiscreteKey { t, v });
        }
    }

    fn rigging(&self, rig: &str) -> Option<RiggingState> {
        match self.tracks.get(&format!("{rig}.rigging")) {
            Some(Track::Rigging { keys }) => keys.last().map(|k| k.v.clone()),
            _ => None,
        }
    }

    fn set_rigging(&mut self, rig: &str, t: f64, v: RiggingState) {
        if let Some(Track::Rigging { keys }) = self.tracks.get_mut(&format!("{rig}.rigging")) {
            keys.push(DiscreteKey { t, v });
        }
    }

    fn crane_tracks(&mut self, crane_id: &str) -> (String, String) {
        let (_, params) = crane_of(&self.p.actors[crane_id]).expect("crane vessel");
        let (s, h) = (
            params.crane.initial_slew,
            params.crane.initial_hook_elevation,
        );
        (
            self.scalar(&format!("{crane_id}.slew"), "deg", s),
            self.scalar(&format!("{crane_id}.hookElevation"), "m", h),
        )
    }

    /// World pose (x, y, z, yaw) of a load's base centre at the end of the tracks so far.
    fn load_pose(&mut self, load: &str) -> (f64, f64, f64, f64) {
        match self.support(load).expect("support track") {
            LoadSupport::Fixed { x, y, z, yaw } => (x, y, z, yaw),
            LoadSupport::Carrier {
                carrier,
                dx,
                dz,
                y,
                yaw_offset,
            } => {
                let Actor::CargoBarge { placement, .. } = &self.p.actors[carrier.as_str()] else {
                    unreachable!()
                };
                let pl = *placement;
                let kx = self.scalar(&format!("{carrier}.x"), "m", pl.x);
                let kz = self.scalar(&format!("{carrier}.z"), "m", pl.z);
                (
                    self.current(&kx) + dx,
                    y,
                    self.current(&kz) + dz,
                    pl.heading + yaw_offset,
                )
            }
            LoadSupport::Hook {
                crane,
                below,
                yaw_offset,
            } => {
                let (ks, kh) = self.crane_tracks(&crane);
                let (slew, hook_y) = (self.current(&ks), self.current(&kh));
                let (pl, params) = crane_of(&self.p.actors[crane.as_str()]).unwrap();
                let h = hook_position(pl, params, slew, hook_y);
                (h.x, hook_y - below, h.z, slew + yaw_offset)
            }
        }
    }

    /// The rigging and load currently connected to a crane's hook, if any.
    fn rigged_load(&self, crane_id: &str) -> Option<(String, String)> {
        for (rig, a) in &self.p.actors {
            if !matches!(a, Actor::SlingSet { .. }) {
                continue;
            }
            if let Some(RiggingState::Load { crane, load }) = self.rigging(rig)
                && crane == crane_id
            {
                return Some((rig.clone(), load));
            }
        }
        None
    }

    fn check_two_block(&mut self, step: &Step, boom_tip: f64, hook_y: f64) {
        let limit = boom_tip - TWO_BLOCK_GAP;
        if hook_y > limit {
            self.find(
                Severity::Error,
                "hook-two-block",
                Some(&step.id),
                format!(
                    "Hook at {} m is above the {} m limit (boom tip less {} m).",
                    to_fixed(hook_y, 1),
                    to_fixed(limit, 1),
                    js_num(TWO_BLOCK_GAP)
                ),
            );
        }
    }

    fn compile_step(&mut self, step: &Step, t0: f64, motion_end: f64) {
        let p = self.p;
        let seabed = -p.site.water_depth;
        let sid = Some(step.id.as_str());

        if let Action::Sail { to } = &step.action {
            let Actor::CargoBarge { placement, .. } = &p.actors[step.actor.as_str()] else {
                return;
            };
            for (crane_id, a) in &p.actors {
                if !matches!(a, Actor::CraneVessel { .. }) {
                    continue;
                }
                let Some((_, load)) = self.rigged_load(crane_id) else {
                    continue;
                };
                if let Some(LoadSupport::Carrier { carrier, .. }) = self.support(&load)
                    && carrier == step.actor
                {
                    self.find(
                        Severity::Error,
                        "sail-with-rigged-load",
                        sid,
                        format!(
                            "{} would sail while {load} is rigged to {crane_id} and still on deck.",
                            step.actor
                        ),
                    );
                }
            }
            let kx = self.scalar(&format!("{}.x", step.actor), "m", placement.x);
            let kz = self.scalar(&format!("{}.z", step.actor), "m", placement.z);
            self.mv(&kx, t0, motion_end, to.x);
            self.mv(&kz, t0, motion_end, to.z);
            return;
        }

        let (pl, crane) = crane_of(&p.actors[step.actor.as_str()]).expect("crane vessel");
        let (slew_k, hook_k) = self.crane_tracks(&step.actor);

        match &step.action {
            Action::Attach { load, rigging } => {
                let (
                    Some(Actor::Jacket { params: jp, .. }),
                    Some(Actor::SlingSet { params: sp, .. }),
                ) = (p.actors.get(load.as_str()), p.actors.get(rigging.as_str()))
                else {
                    self.find(
                        Severity::Error,
                        "attach-bad-reference",
                        sid,
                        format!("attach needs a structure.jacket load and a rigging.sling-4 rigging; got \"{load}\" and \"{rigging}\"."),
                    );
                    return;
                };
                let pose = self.load_pose(load);
                let (slew, hook_y0) = (self.current(&slew_k), self.current(&hook_k));
                let hook = hook_position(pl, crane, slew, hook_y0);
                let off = (hook.x - pose.0).hypot(hook.z - pose.2);
                if off > ATTACH_PLAN_TOLERANCE {
                    self.find(
                        Severity::Error,
                        "hook-not-over-load",
                        sid,
                        format!(
                            "Hook is {} m off the centre of {load} in plan (limit {} m).",
                            to_fixed(off, 2),
                            js_num(ATTACH_PLAN_TOLERANCE)
                        ),
                    );
                }
                let drop = rigging_drop(sp, jp);
                if drop.is_nan() {
                    self.find(
                        Severity::Error,
                        "slings-too-short",
                        sid,
                        format!("Slings of {rigging} are shorter than the distance from hook to lift points."),
                    );
                    return;
                }
                let hook_y = pose.1 + jp.height + drop;
                self.check_two_block(step, crane.crane.boom_tip_elevation, hook_y);
                self.mv(
                    &hook_k,
                    t0,
                    t0 + (motion_end - t0) * ATTACH_MOVE_FRACTION,
                    hook_y,
                );
                self.set_rigging(
                    rigging,
                    motion_end,
                    RiggingState::Load {
                        crane: step.actor.clone(),
                        load: load.clone(),
                    },
                );
            }
            Action::Hoist { by, .. } => {
                let hook_y = self.current(&hook_k) + by;
                self.check_two_block(step, crane.crane.boom_tip_elevation, hook_y);
                if let Some((rig, load)) = self.rigged_load(&step.actor)
                    && !matches!(self.support(&load), Some(LoadSupport::Hook { .. }))
                {
                    {
                        let pose = self.load_pose(&load);
                        let slew = self.current(&slew_k);
                        let below = self.current(&hook_k) - pose.1;
                        self.set_support(
                            &load,
                            t0,
                            LoadSupport::Hook {
                                crane: step.actor.clone(),
                                below,
                                yaw_offset: pose.3 - slew,
                            },
                        );
                        let (Actor::Jacket { params: jp, .. }, Actor::SlingSet { params: sp, .. }) =
                            (&p.actors[load.as_str()], &p.actors[rig.as_str()])
                        else {
                            unreachable!()
                        };
                        let hook_load = jp.mass + sp.mass;
                        if hook_load > crane.crane.swl {
                            self.find(
                                Severity::Error,
                                "over-swl",
                                sid,
                                format!(
                                    "Hook load {} t exceeds crane SWL {} t.",
                                    js_num(hook_load),
                                    js_num(crane.crane.swl)
                                ),
                            );
                        }
                    }
                }
                self.mv(&hook_k, t0, motion_end, hook_y);
            }
            Action::Slew { to } => {
                if let Some((_, load)) = self.rigged_load(&step.actor)
                    && !matches!(self.support(&load), Some(LoadSupport::Hook { .. }))
                {
                    self.find(
                        Severity::Error,
                        "slew-with-landed-load",
                        sid,
                        format!(
                            "{load} is rigged but still landed; hoist it clear before slewing."
                        ),
                    );
                }
                self.mv(&slew_k, t0, motion_end, *to);
            }
            Action::Lower { to_elevation } => {
                let s = self
                    .rigged_load(&step.actor)
                    .and_then(|(_, load)| self.support(&load));
                let hanging = matches!(s, Some(LoadSupport::Hook { .. }));
                let below = if let Some(LoadSupport::Hook { below, .. }) = s {
                    below
                } else {
                    0.0
                };
                let mut base = *to_elevation;
                if hanging && base < seabed {
                    self.find(
                        Severity::Error,
                        "below-seabed",
                        sid,
                        format!(
                            "Target {} m is below the seabed at {} m; clamped to the seabed.",
                            js_num(base),
                            js_num(seabed)
                        ),
                    );
                    base = seabed;
                }
                let hook_y = base + below;
                if hook_y > self.current(&hook_k) {
                    self.find(
                        Severity::Warning,
                        "lower-raises",
                        sid,
                        format!(
                            "lower to {} m moves the hook up; use hoist.",
                            js_num(*to_elevation)
                        ),
                    );
                }
                self.mv(&hook_k, t0, motion_end, hook_y);
            }
            Action::SetDown { load, tolerance } => {
                let s = if p.actors.contains_key(load.as_str()) {
                    self.support(load)
                } else {
                    None
                };
                let Some(LoadSupport::Hook {
                    crane: c, below, ..
                }) = s.filter(
                    |s| matches!(s, LoadSupport::Hook { crane, .. } if *crane == step.actor),
                )
                else {
                    self.find(
                        Severity::Error,
                        "set-down-not-on-hook",
                        sid,
                        format!("{load} is not hanging on the hook of {}.", step.actor),
                    );
                    return;
                };
                let _ = c;
                self.mv(&hook_k, t0, motion_end, seabed + below);
                let pose = self.load_pose(load);
                self.set_support(
                    load,
                    motion_end,
                    LoadSupport::Fixed {
                        x: pose.0,
                        y: seabed,
                        z: pose.2,
                        yaw: pose.3,
                    },
                );
                let tgt = p.site.target;
                let miss = (pose.0 - tgt.x).hypot(pose.2 - tgt.z);
                let d = (((pose.3 - tgt.heading) % 90.0) + 90.0) % 90.0;
                let yaw_miss = d.min(90.0 - d);
                if miss <= *tolerance {
                    self.find(
                        Severity::Info,
                        "set-down-in-tolerance",
                        sid,
                        format!(
                            "Set-down offset {} m, within {} m. Heading off by {}°.",
                            to_fixed(miss, 2),
                            js_num(*tolerance),
                            to_fixed(yaw_miss, 1)
                        ),
                    );
                } else {
                    self.find(
                        Severity::Error,
                        "set-down-out-of-tolerance",
                        sid,
                        format!(
                            "Set-down misses the target by {} m (tolerance {} m).",
                            to_fixed(miss, 2),
                            js_num(*tolerance)
                        ),
                    );
                }
            }
            Action::Release { rigging } => {
                let r = if p.actors.contains_key(rigging.as_str()) {
                    self.rigging(rigging)
                } else {
                    None
                };
                let Some(RiggingState::Load { load, .. }) = r else {
                    self.find(
                        Severity::Error,
                        "release-not-attached",
                        sid,
                        format!("{rigging} is not connected to a load."),
                    );
                    return;
                };
                if matches!(self.support(&load), Some(LoadSupport::Hook { .. })) {
                    self.find(
                        Severity::Error,
                        "release-load-hanging",
                        sid,
                        format!(
                            "{load} still hangs on the hook; set it down before releasing rigging."
                        ),
                    );
                    return;
                }
                self.set_rigging(
                    rigging,
                    motion_end,
                    RiggingState::Hook {
                        crane: step.actor.clone(),
                    },
                );
            }
            Action::Sail { .. } => unreachable!(),
        }
    }
}

pub fn compile(p: &Procedure, cfg: &Thresholds, options: &CompileOptions) -> CompileResult {
    if p.cad_manifest.is_some() || p.sim_manifest.is_some() {
        return crate::linked::blocked(
            p,
            "manifest-unresolved",
            "Resolve the declared manifests with compileLinked before playback.",
        );
    }
    let mut ctx = Ctx {
        p,
        tracks: IndexMap::new(),
        findings: vec![],
    };
    let vo = options.voice_over.map(|m| match_voice_over(p, m));
    if let Some(vo) = &vo {
        ctx.findings.extend(vo.findings.iter().cloned());
    }

    for (id, a) in &p.actors {
        for key in a.assumed() {
            if !a.param_names().contains(&key.as_str()) {
                ctx.find(
                    Severity::Warning,
                    "assumed-unknown-param",
                    None,
                    format!(
                        "{id}.assumed names \"{key}\", which is not a parameter of {}.",
                        a.asset()
                    ),
                );
            }
        }
    }

    for (id, a) in &p.actors {
        if let Actor::CargoBarge { placement, .. } = a {
            ctx.scalar(&format!("{id}.x"), "m", placement.x);
            ctx.scalar(&format!("{id}.z"), "m", placement.z);
        }
    }
    let cranes: Vec<&String> = p
        .actors
        .iter()
        .filter(|(_, a)| matches!(a, Actor::CraneVessel { .. }))
        .map(|(k, _)| k)
        .collect();
    for id in &cranes {
        ctx.crane_tracks(id);
    }
    for (id, a) in &p.actors {
        let Actor::Jacket { rests_on, .. } = a else {
            continue;
        };
        let v = match p.actors.get(rests_on.as_str()) {
            Some(Actor::CargoBarge { params, .. }) => LoadSupport::Carrier {
                carrier: rests_on.clone(),
                dx: 0.0,
                dz: 0.0,
                y: params.freeboard,
                yaw_offset: 0.0,
            },
            _ => {
                ctx.find(
                    Severity::Error,
                    "rests-on-not-carrier",
                    None,
                    format!("{id}.restsOn \"{rests_on}\" is not a vessel.cargo-barge."),
                );
                LoadSupport::Fixed {
                    x: p.site.target.x,
                    y: -p.site.water_depth,
                    z: p.site.target.z,
                    yaw: 0.0,
                }
            }
        };
        ctx.tracks.insert(
            format!("{id}.support"),
            Track::Support {
                keys: vec![DiscreteKey { t: 0.0, v }],
            },
        );
    }
    let first_crane = cranes.first().map(|s| s.to_string());
    for (id, a) in &p.actors {
        if !matches!(a, Actor::SlingSet { .. }) {
            continue;
        }
        match &first_crane {
            None => ctx.find(
                Severity::Error,
                "no-crane",
                None,
                format!("Rigging {id} needs a crane vessel."),
            ),
            Some(c) => {
                ctx.tracks.insert(
                    format!("{id}.rigging"),
                    Track::Rigging {
                        keys: vec![DiscreteKey {
                            t: 0.0,
                            v: RiggingState::Hook { crane: c.clone() },
                        }],
                    },
                );
            }
        }
    }

    let mut steps = vec![];
    let mut captions = vec![];
    let mut narration = vec![];
    let mut t = 0.0;
    let mut proc = 0.0;
    for (index, step) in p.steps.iter().enumerate() {
        let pace = step.pace.unwrap_or(p.pace);
        let hold_min = step.hold();
        let caption = format!("{} · {}", index + 1, step.title);
        let clip = vo.as_ref().and_then(|v| v.clips.get(&step.id));
        let speech_offset = clip
            .map(|c| cfg.narration_lead_in_seconds.max(c.lead_in))
            .unwrap_or(0.0);
        let action = step.action.name();
        let timing = plan_step_timing(
            &StepTimingInput {
                caption: &caption,
                motion_seconds: step.duration * pace,
                hold_seconds: hold_min * pace,
                outcome: is_outcome(action),
                narration: clip.map(|c| (c.speech_seconds, speech_offset)),
            },
            cfg,
        );
        let motion_start = t + timing.lead_in;
        let motion_end = motion_start + timing.motion_seconds;
        let end = t + timing.length;
        steps.push(TimedStep {
            id: step.id.clone(),
            index,
            title: step.title.clone(),
            action: action.into(),
            actor: step.actor.clone(),
            start: t,
            end,
            motion_start,
            motion_end,
            hold_end: motion_end + hold_min * pace,
            outcome: is_outcome(action),
            proc_start: proc,
            proc_motion_end: proc + step.duration,
            proc_end: proc + step.duration + hold_min,
        });
        let (cs, ce) = caption_window(t, end, cfg);
        captions.push(Caption {
            step_id: step.id.clone(),
            start: cs,
            end: ce,
            text: caption.clone(),
        });
        if let Some(c) = clip {
            narration.push(TimedNarration {
                step_id: step.id.clone(),
                clip: format!("{}.mp3", c.id),
                text: c.text.clone(),
                spoken: c.spoken.clone(),
                clip_start: t + speech_offset - c.lead_in,
                clip_seconds: c.clip_seconds,
                speech_start: t + speech_offset,
                speech_seconds: c.speech_seconds,
            });
        }

        match p.actors.get(step.actor.as_str()) {
            None => ctx.find(
                Severity::Error,
                "unknown-actor",
                Some(&step.id),
                format!("No actor \"{}\".", step.actor),
            ),
            Some(a) if !a.actions().contains(&action) => ctx.find(
                Severity::Error,
                "action-not-supported",
                Some(&step.id),
                format!("{} does not support \"{action}\".", a.asset()),
            ),
            Some(_) => ctx.compile_step(step, motion_start, motion_end),
        }
        t = end;
        proc += step.duration + hold_min;
    }

    let assumed = p
        .actors
        .iter()
        .flat_map(|(id, a)| a.assumed().iter().map(move |k| format!("{id}.{k}")))
        .collect();
    let timeline = Timeline {
        suspension: None,
        procedure_id: p.id.clone(),
        title: p.title.clone(),
        library_version: LIBRARY_VERSION.into(),
        duration: t,
        procedure_duration: proc,
        site: p.site.clone(),
        actors: p.actors.clone(),
        assumed,
        steps,
        captions,
        narration,
        tracks: ctx.tracks,
    };
    CompileResult {
        timeline,
        findings: ctx.findings,
    }
}
