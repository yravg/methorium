use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::mpsc::Receiver;

use eframe::egui::{
    self, Align2, Color32, FontId, Pos2, Rect, Rounding, Sense, Shape, Stroke, Vec2,
};

use crate::dxf_io::{load_dxf_file, save_dxf_file};
use crate::model::{BuildPhase, CadEntity, Geometry, Pt, StreamMessage};
use crate::sample_h48::generate_precision_drive_h48;
use crate::seq_to_dxf::{CoordSpace, LoadedProcedure, SheetKind};

const AGENT_COLORS: &[Color32] = &[
    Color32::from_rgb(76, 224, 255),  // cyan
    Color32::from_rgb(255, 96, 178),  // magenta
    Color32::from_rgb(255, 204, 77),  // amber
    Color32::from_rgb(94, 242, 162),  // mint
    Color32::from_rgb(168, 130, 255), // violet
    Color32::from_rgb(255, 138, 92),  // coral
    Color32::from_rgb(122, 196, 255), // sky
    Color32::from_rgb(245, 240, 120), // lemon
];

#[derive(Debug, Clone)]
enum AgentState {
    Idle,
    Moving {
        from: Pt,
        ctrl: Pt,
        to: Pt,
        t: f32,
        entity_idx: usize,
    },
    Drawing {
        entity_idx: usize,
        t: f32,
        duration: f32,
    },
}

#[derive(Debug, Clone)]
struct CursorAgent {
    id: String,
    color: Color32,
    pos: Pt,
    trail: VecDeque<Pt>,
    state: AgentState,
}

impl CursorAgent {
    fn new(index: usize, start: Pt) -> Self {
        let color = AGENT_COLORS[index % AGENT_COLORS.len()];
        Self {
            id: format!("CD-{:02}", index + 1),
            color,
            pos: start,
            trail: VecDeque::with_capacity(28),
            state: AgentState::Idle,
        }
    }

    fn push_trail(&mut self, p: Pt) {
        self.trail.push_back(p);
        while self.trail.len() > 26 {
            self.trail.pop_front();
        }
    }
}

pub struct AppConfig {
    pub initial_dxf: Option<PathBuf>,
    pub initial_seq: Option<PathBuf>,
    pub initial_seq_step: Option<String>,
    pub initial_seq_sheet: SheetKind,
    pub allow_local_non_fictional: bool,
    pub listen_addr: String,
    pub stream_rx: Receiver<StreamMessage>,
    pub screenshot_path: Option<PathBuf>,
    pub screenshot_delay: f32,
    pub target_duration: Option<f32>,
}

pub struct CadSwarmApp {
    title: String,
    status_line: String,
    listen_addr: String,
    stream_rx: Receiver<StreamMessage>,

    entities: Vec<CadEntity>,
    completed: Vec<bool>,
    queues: [VecDeque<usize>; 4],
    active_phase_idx: usize,

    // Interactive Methorium .seq.json mode
    loaded_seq: Option<LoadedProcedure>,
    seq_step_idx: usize,
    seq_sheet: SheetKind,
    allow_local_non_fictional: bool,

    agents: Vec<CursorAgent>,
    agent_count: usize,
    playing: bool,
    speed: f32,
    target_duration: Option<f32>,
    run_elapsed: f32,
    live_mode: bool,

    // Camera (world -> screen)
    cam_center: Pt,
    cam_zoom: f32,
    auto_fit_pending: bool,
    last_time: f64,

    // Automated screenshot (--screenshot <png> [--screenshot-delay secs])
    screenshot_path: Option<PathBuf>,
    screenshot_delay: f32,
    screenshot_requested: bool,
    screenshot_saved: bool,
    started: std::time::Instant,
}

impl CadSwarmApp {
    pub fn new(cc: &eframe::CreationContext<'_>, cfg: AppConfig) -> Self {
        cc.egui_ctx.set_visuals(egui::Visuals::dark());

        let mut app = Self {
            title: "Precision_Drive_H48.dxf".into(),
            status_line: String::new(),
            listen_addr: cfg.listen_addr.clone(),
            stream_rx: cfg.stream_rx,
            entities: Vec::new(),
            completed: Vec::new(),
            queues: Default::default(),
            active_phase_idx: 0,
            loaded_seq: None,
            seq_step_idx: 0,
            seq_sheet: cfg.initial_seq_sheet,
            allow_local_non_fictional: cfg.allow_local_non_fictional,
            agents: Vec::new(),
            agent_count: 16,
            playing: true,
            speed: 1.4,
            target_duration: cfg.target_duration,
            run_elapsed: 0.0,
            live_mode: false,
            cam_center: Pt::new(280.0, 170.0),
            cam_zoom: 2.2,
            auto_fit_pending: true,
            last_time: 0.0,
            screenshot_path: cfg.screenshot_path,
            screenshot_delay: cfg.screenshot_delay,
            screenshot_requested: false,
            screenshot_saved: false,
            started: std::time::Instant::now(),
        };

        if let Some(seq_path) = cfg.initial_seq {
            app.open_seq_file(&seq_path, cfg.initial_seq_step.as_deref());
        } else if let Some(path) = cfg.initial_dxf {
            if path.to_string_lossy().ends_with(".seq.json") {
                app.open_seq_file(&path, cfg.initial_seq_step.as_deref());
            } else {
                match load_dxf_file(&path) {
                    Ok(ents) if !ents.is_empty() => {
                        app.title = path
                            .file_name()
                            .and_then(|s| s.to_str())
                            .unwrap_or("drawing.dxf")
                            .to_string();
                        app.status_line = format!("Loaded DXF: {}", path.display());
                        app.load_entities(ents, true);
                    }
                    Ok(_) => {
                        app.status_line =
                            format!("DXF was empty ({}), loaded H-48 sample", path.display());
                        app.load_entities(generate_precision_drive_h48(), true);
                    }
                    Err(err) => {
                        app.status_line = format!("Failed to load DXF ({err}), loaded H-48 sample");
                        app.load_entities(generate_precision_drive_h48(), true);
                    }
                }
            }
        } else {
            app.status_line = format!(
                "Sample H-48 ready • Drop .dxf / .seq.json or stream JSONL to {}",
                cfg.listen_addr
            );
            app.load_entities(generate_precision_drive_h48(), true);
        }

        app
    }

    fn open_seq_file(&mut self, path: &std::path::Path, step_id: Option<&str>) {
        match LoadedProcedure::load(path, None, self.allow_local_non_fictional) {
            Ok(loaded) => {
                let ids = loaded.step_ids();
                let idx = if let Some(sid) = step_id {
                    ids.iter().position(|x| x == sid).unwrap_or(0)
                } else {
                    loaded
                        .compiled
                        .timeline
                        .steps
                        .iter()
                        .position(|s| s.action == "hoist")
                        .unwrap_or(0)
                };
                self.loaded_seq = Some(loaded);
                self.seq_step_idx = idx;
                self.live_mode = false;
                self.refresh_active_seq_sheet();
            }
            Err(err) => {
                self.status_line = format!("Procedure load error: {err}");
                if self.entities.is_empty() {
                    self.load_entities(generate_precision_drive_h48(), true);
                }
            }
        }
    }

    fn refresh_active_seq_sheet(&mut self) {
        let Some(loaded) = &self.loaded_seq else {
            return;
        };
        let ids = loaded.step_ids();
        if ids.is_empty() {
            return;
        }
        let idx = self.seq_step_idx.min(ids.len() - 1);
        self.seq_step_idx = idx;
        let sid = &ids[idx];
        match loaded.compile_step_sheet(sid, self.seq_sheet, CoordSpace::SheetMm, None) {
            Ok(sheet) => {
                self.title = sheet.suggested_filename;
                self.status_line = format!(
                    "Step {} ({}) • 1:{:.0} • R={:.1}m • Hook {:+.1}m • SWL {:.1}% • {}",
                    sheet.metrics.step_id.to_uppercase(),
                    sheet.metrics.action,
                    sheet.metrics.scale_denom,
                    sheet.metrics.working_radius_m,
                    sheet.metrics.hook_elev_m,
                    sheet.metrics.swl_utilisation_pct,
                    sheet.metrics.findings_status
                );
                self.load_entities(sheet.entities, true);
            }
            Err(err) => {
                self.status_line = format!("Seq sheet compile failed: {err}");
            }
        }
    }

    fn load_entities(&mut self, entities: Vec<CadEntity>, auto_play: bool) {
        self.entities = entities;
        self.completed = vec![false; self.entities.len()];
        self.queues = Default::default();
        for (idx, ent) in self.entities.iter().enumerate() {
            self.queues[ent.phase as usize].push_back(idx);
        }
        self.active_phase_idx = 0;
        self.run_elapsed = 0.0;
        self.rebuild_agents();
        self.playing = auto_play;
        self.auto_fit_pending = true;
    }

    fn push_live_entity(&mut self, ent: CadEntity) {
        let idx = self.entities.len();
        let phase_idx = ent.phase as usize;
        self.entities.push(ent);
        self.completed.push(false);
        self.queues[phase_idx].push_back(idx);
        if phase_idx < self.active_phase_idx {
            self.active_phase_idx = phase_idx;
        }
        if self.entities.len() == 1 {
            self.auto_fit_pending = true;
        }
        self.playing = true;
    }

    fn rebuild_agents(&mut self) {
        let origin = self.cam_center;
        self.agents = (0..self.agent_count)
            .map(|i| CursorAgent::new(i, origin))
            .collect();
    }

    fn restart_replay(&mut self) {
        self.completed.fill(false);
        self.queues = Default::default();
        for (idx, ent) in self.entities.iter().enumerate() {
            self.queues[ent.phase as usize].push_back(idx);
        }
        self.active_phase_idx = 0;
        self.run_elapsed = 0.0;
        self.rebuild_agents();
        self.playing = true;
    }

    fn complete_all(&mut self) {
        self.completed.fill(true);
        for q in &mut self.queues {
            q.clear();
        }
        self.active_phase_idx = 3;
        for a in &mut self.agents {
            a.state = AgentState::Idle;
            a.trail.clear();
        }
        self.playing = false;
    }

    fn completed_count(&self) -> usize {
        self.completed.iter().filter(|&&c| c).count()
    }

    fn world_bounds(&self) -> Option<(Pt, Pt)> {
        let mut min_x = f32::INFINITY;
        let mut min_y = f32::INFINITY;
        let mut max_x = f32::NEG_INFINITY;
        let mut max_y = f32::NEG_INFINITY;
        for ent in &self.entities {
            let (lo, hi) = ent.geometry.bounds();
            min_x = min_x.min(lo.x);
            min_y = min_y.min(lo.y);
            max_x = max_x.max(hi.x);
            max_y = max_y.max(hi.y);
        }
        if min_x.is_finite() && max_x.is_finite() {
            Some((Pt::new(min_x, min_y), Pt::new(max_x, max_y)))
        } else {
            None
        }
    }

    fn fit_camera(&mut self, rect: Rect) {
        if let Some((lo, hi)) = self.world_bounds() {
            let w = (hi.x - lo.x).max(10.0);
            let h = (hi.y - lo.y).max(10.0);
            self.cam_center = Pt::new((lo.x + hi.x) * 0.5, (lo.y + hi.y) * 0.5);
            let zx = (rect.width() * 0.92) / w;
            let zy = (rect.height() * 0.90) / h;
            self.cam_zoom = zx.min(zy).clamp(0.002, 50.0);
        }
    }

    fn world_to_screen(&self, rect: Rect, p: Pt) -> Pos2 {
        let cx = rect.center().x;
        let cy = rect.center().y;
        Pos2::new(
            cx + (p.x - self.cam_center.x) * self.cam_zoom,
            cy - (p.y - self.cam_center.y) * self.cam_zoom,
        )
    }

    fn effective_speed(&self) -> f32 {
        let Some(target) = self.target_duration else {
            return self.speed;
        };
        let rem_entities = self.entities.len().saturating_sub(self.completed_count());
        if rem_entities == 0 {
            return self.speed;
        }
        let waves = (rem_entities as f32 / self.agent_count.max(1) as f32).ceil();
        let est_base_secs = waves * 0.44;
        let rem_secs = (target - self.run_elapsed).max(0.35);
        (est_base_secs / rem_secs).clamp(0.20, 16.0)
    }

    fn poll_stream(&mut self) {
        while let Ok(msg) = self.stream_rx.try_recv() {
            match msg {
                StreamMessage::Ping => {}
                StreamMessage::Reset { title } => {
                    self.live_mode = true;
                    self.loaded_seq = None;
                    if let Some(t) = title {
                        self.title = t;
                    }
                    self.load_entities(Vec::new(), true);
                    self.status_line = format!("Live stream reset ({})", self.listen_addr);
                }
                StreamMessage::AddEntity {
                    layer,
                    phase,
                    stroke_width,
                    linetype,
                    agent,
                    geometry,
                } => {
                    self.live_mode = true;
                    let inferred = phase.unwrap_or_else(|| BuildPhase::infer(&layer, &geometry));
                    self.push_live_entity(CadEntity {
                        layer,
                        phase: inferred,
                        stroke_width,
                        geometry,
                        linetype,
                        agent_hint: agent,
                    });
                }
                StreamMessage::AddBatch { entities } => {
                    self.live_mode = true;
                    let was_empty = self.entities.is_empty();
                    for ent in entities {
                        self.push_live_entity(ent);
                    }
                    if was_empty && !self.entities.is_empty() {
                        self.auto_fit_pending = true;
                    }
                }
                StreamMessage::SetPacing {
                    target_duration_secs,
                } => {
                    self.target_duration = target_duration_secs.filter(|&s| s > 0.5);
                    self.run_elapsed = 0.0;
                }
                StreamMessage::SetStatus { text } => {
                    self.status_line = text;
                }
            }
        }
    }

    fn step_swarm(&mut self, raw_dt: f32) {
        if !self.playing {
            return;
        }
        if self.completed_count() < self.entities.len() {
            self.run_elapsed += raw_dt.clamp(0.0, 0.1);
        }
        let dt = (raw_dt * self.effective_speed()).clamp(0.0, 0.20);

        // Advance phase when current phase queue is empty and no agents are drawing it
        while self.active_phase_idx < 4 && self.queues[self.active_phase_idx].is_empty() {
            let any_busy_in_phase = self.agents.iter().any(|a| match a.state {
                AgentState::Moving { entity_idx, .. } | AgentState::Drawing { entity_idx, .. } => {
                    self.entities[entity_idx].phase as usize == self.active_phase_idx
                }
                AgentState::Idle => false,
            });
            if any_busy_in_phase {
                break;
            }
            if self.active_phase_idx < 3 {
                self.active_phase_idx += 1;
            } else {
                break;
            }
        }

        // Resize agent pool if user dragged the slider
        while self.agents.len() < self.agent_count {
            let idx = self.agents.len();
            self.agents.push(CursorAgent::new(idx, self.cam_center));
        }
        if self.agents.len() > self.agent_count {
            for removed in self.agents.drain(self.agent_count..) {
                if let AgentState::Moving { entity_idx, .. }
                | AgentState::Drawing { entity_idx, .. } = removed.state
                    && !self.completed[entity_idx]
                {
                    let p = self.entities[entity_idx].phase as usize;
                    self.queues[p].push_front(entity_idx);
                }
            }
        }

        for (agent_idx, agent) in self.agents.iter_mut().enumerate() {
            if matches!(agent.state, AgentState::Idle) {
                let next_idx = if self.active_phase_idx < 4 {
                    self.queues[self.active_phase_idx].pop_front()
                } else {
                    None
                };
                if let Some(entity_idx) = next_idx {
                    let from = agent.pos;
                    let to = self.entities[entity_idx].geometry.start_point();
                    let mid = from.lerp(to, 0.5);
                    let dx = to.x - from.x;
                    let dy = to.y - from.y;
                    let perp_sign = if agent_idx % 2 == 0 { 0.22 } else { -0.22 };
                    let ctrl = Pt::new(mid.x - dy * perp_sign, mid.y + dx * perp_sign);
                    agent.state = AgentState::Moving {
                        from,
                        ctrl,
                        to,
                        t: 0.0,
                        entity_idx,
                    };
                } else {
                    agent.trail.pop_front();
                }
            }

            let mut next_pos = None;
            let mut next_state = None;
            match &mut agent.state {
                AgentState::Idle => {}
                AgentState::Moving {
                    from,
                    ctrl,
                    to,
                    t,
                    entity_idx,
                } => {
                    *t += dt * 4.2;
                    let u = (*t).min(1.0);
                    let inv = 1.0 - u;
                    let p = Pt::new(
                        inv * inv * from.x + 2.0 * inv * u * ctrl.x + u * u * to.x,
                        inv * inv * from.y + 2.0 * inv * u * ctrl.y + u * u * to.y,
                    );
                    next_pos = Some(p);
                    if u >= 1.0 {
                        let len = self.entities[*entity_idx].geometry.length_estimate();
                        let duration = (len / 240.0).clamp(0.10, 0.55);
                        next_state = Some(AgentState::Drawing {
                            entity_idx: *entity_idx,
                            t: 0.0,
                            duration,
                        });
                    }
                }
                AgentState::Drawing {
                    entity_idx,
                    t,
                    duration,
                } => {
                    *t += dt / (*duration);
                    let u = (*t).min(1.0);
                    let p = self.entities[*entity_idx].geometry.point_at(u);
                    next_pos = Some(p);
                    if u >= 1.0 {
                        self.completed[*entity_idx] = true;
                        next_state = Some(AgentState::Idle);
                    }
                }
            }
            if let Some(p) = next_pos {
                agent.pos = p;
                agent.push_trail(p);
            }
            if let Some(st) = next_state {
                agent.state = st;
            }
        }
    }

    fn draw_entity(
        &self,
        painter: &egui::Painter,
        rect: Rect,
        ent: &CadEntity,
        progress: f32,
        color_override: Option<Color32>,
    ) {
        let base_color =
            color_override.unwrap_or_else(|| layer_display_color(&ent.layer, ent.phase));
        let stroke = Stroke::new(ent.stroke_width, base_color);
        let t = progress.clamp(0.0, 1.0);

        match &ent.geometry {
            Geometry::Line {
                x1,
                y1,
                x2,
                y2,
                dashed,
            } => {
                let p1 = Pt::new(*x1, *y1);
                let p2 = Pt::new(*x1 + (*x2 - *x1) * t, *y1 + (*y2 - *y1) * t);
                let s1 = self.world_to_screen(rect, p1);
                let s2 = self.world_to_screen(rect, p2);
                if *dashed {
                    draw_dashed(painter, s1, s2, stroke, 9.0, 4.5);
                } else {
                    painter.line_segment([s1, s2], stroke);
                }
            }
            Geometry::Circle { cx, cy, r } => {
                if t >= 0.999 {
                    let c = self.world_to_screen(rect, Pt::new(*cx, *cy));
                    painter.circle_stroke(c, r * self.cam_zoom, stroke);
                } else {
                    let steps = 48;
                    let max_step = ((steps as f32) * t).ceil().max(1.0) as usize;
                    let mut pts = Vec::with_capacity(max_step + 1);
                    for i in 0..=max_step {
                        let frac = (i as f32 / steps as f32).min(t);
                        let a = std::f32::consts::TAU * frac;
                        pts.push(
                            self.world_to_screen(rect, Pt::new(cx + r * a.cos(), cy + r * a.sin())),
                        );
                    }
                    painter.add(Shape::line(pts, stroke));
                }
            }
            Geometry::Arc {
                cx,
                cy,
                r,
                start_deg,
                end_deg,
            } => {
                let mut sweep = end_deg - start_deg;
                if sweep <= 0.0 {
                    sweep += 360.0;
                }
                let steps = 32;
                let max_step = ((steps as f32) * t).ceil().max(1.0) as usize;
                let mut pts = Vec::with_capacity(max_step + 1);
                for i in 0..=max_step {
                    let frac = (i as f32 / steps as f32).min(t);
                    let a = (start_deg + sweep * frac).to_radians();
                    pts.push(
                        self.world_to_screen(rect, Pt::new(cx + r * a.cos(), cy + r * a.sin())),
                    );
                }
                painter.add(Shape::line(pts, stroke));
            }
            Geometry::Polyline {
                points,
                closed,
                dashed,
            } => {
                if points.len() < 2 {
                    return;
                }
                let segs = if *closed {
                    points.len()
                } else {
                    points.len() - 1
                };
                let scaled = t * segs as f32;
                let full_segs = scaled.floor() as usize;
                let rem = scaled - full_segs as f32;
                let mut screen_pts = Vec::with_capacity(full_segs + 2);
                screen_pts.push(self.world_to_screen(rect, points[0]));
                for s in 0..full_segs.min(segs) {
                    let next = points[(s + 1) % points.len()];
                    screen_pts.push(self.world_to_screen(rect, next));
                }
                if full_segs < segs && rem > 0.001 {
                    let a = points[full_segs];
                    let b = points[(full_segs + 1) % points.len()];
                    screen_pts.push(self.world_to_screen(rect, a.lerp(b, rem)));
                }
                if *dashed {
                    for w in screen_pts.windows(2) {
                        draw_dashed(painter, w[0], w[1], stroke, 8.0, 4.0);
                    }
                } else {
                    painter.add(Shape::line(screen_pts, stroke));
                }
            }
            Geometry::Text {
                x,
                y,
                height,
                content,
            } => {
                let chars = ((content.chars().count() as f32) * t).ceil() as usize;
                let slice: String = content.chars().take(chars.max(1)).collect();
                let pos = self.world_to_screen(rect, Pt::new(*x, *y));
                let font_px = (height * self.cam_zoom * 1.05).clamp(5.5, 26.0);
                painter.text(
                    pos,
                    Align2::LEFT_BOTTOM,
                    slice,
                    FontId::monospace(font_px),
                    base_color,
                );
            }
        }
    }

    fn draw_agents(&self, painter: &egui::Painter, rect: Rect) {
        for agent in &self.agents {
            let is_active = !matches!(agent.state, AgentState::Idle);
            if !is_active && agent.trail.is_empty() {
                continue;
            }

            let len = agent.trail.len();
            if len >= 2 {
                for i in 0..(len - 1) {
                    let alpha_f = (i + 1) as f32 / len as f32;
                    let p0 = self.world_to_screen(rect, agent.trail[i]);
                    let p1 = self.world_to_screen(rect, agent.trail[i + 1]);
                    let halo = Color32::from_rgba_unmultiplied(
                        agent.color.r(),
                        agent.color.g(),
                        agent.color.b(),
                        (alpha_f * 55.0) as u8,
                    );
                    let core = Color32::from_rgba_unmultiplied(
                        agent.color.r(),
                        agent.color.g(),
                        agent.color.b(),
                        (alpha_f * 210.0) as u8,
                    );
                    painter.line_segment([p0, p1], Stroke::new(4.5 * alpha_f, halo));
                    painter.line_segment([p0, p1], Stroke::new(1.5 * alpha_f, core));
                }
            }

            if is_active {
                let p = self.world_to_screen(rect, agent.pos);
                painter.circle_filled(
                    p,
                    6.0,
                    Color32::from_rgba_unmultiplied(
                        agent.color.r(),
                        agent.color.g(),
                        agent.color.b(),
                        60,
                    ),
                );
                let arrow = vec![
                    p,
                    Pos2::new(p.x + 11.0, p.y + 8.0),
                    Pos2::new(p.x + 4.5, p.y + 11.5),
                ];
                painter.add(Shape::convex_polygon(
                    arrow,
                    agent.color,
                    Stroke::new(1.0_f32, Color32::WHITE),
                ));
                let badge =
                    Rect::from_min_size(Pos2::new(p.x + 13.0, p.y + 6.0), Vec2::new(38.0, 14.0));
                painter.rect_filled(badge, Rounding::same(2.0), Color32::from_rgb(18, 26, 36));
                painter.rect_stroke(
                    badge,
                    Rounding::same(2.0),
                    Stroke::new(1.0_f32, agent.color),
                );
                painter.text(
                    badge.center(),
                    Align2::CENTER_CENTER,
                    &agent.id,
                    FontId::monospace(9.5),
                    Color32::WHITE,
                );
            }
        }
    }
}

fn layer_display_color(layer: &str, phase: BuildPhase) -> Color32 {
    match layer.to_ascii_uppercase().as_str() {
        "AXES" => Color32::from_rgb(242, 98, 98), // ACI 1 Red
        "GRILLAGE_SF" => Color32::from_rgb(245, 220, 88), // ACI 2 Yellow
        "RIGGING" | "DIM" => Color32::from_rgb(98, 232, 138), // ACI 3 Green
        "VESSEL_HLV" => Color32::from_rgb(82, 224, 245), // ACI 4 Cyan
        "WATER_SEABED" => Color32::from_rgb(88, 158, 255), // ACI 5 Blue
        "TARGET_BOX" => Color32::from_rgb(235, 110, 242), // ACI 6 Magenta
        "VESSEL_BARGE" => Color32::from_rgb(255, 162, 74), // ACI 30 Orange
        "HATCH" | "DEFPOINTS" => Color32::from_rgb(112, 134, 156), // ACI 8 Grey
        "LOAD_STRUCT" | "BORDER" | "TITLE_BOM" => Color32::from_rgb(236, 243, 250),
        _ => match phase {
            BuildPhase::LayoutAxes => Color32::from_rgb(104, 154, 196),
            BuildPhase::SolidsFeatures => Color32::from_rgb(232, 241, 248),
            BuildPhase::SectionHatching => Color32::from_rgb(142, 184, 214),
            BuildPhase::DimensionsBom => Color32::from_rgb(180, 224, 245),
        },
    }
}

impl eframe::App for CadSwarmApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        self.poll_stream();

        if self.screenshot_path.is_some() && !self.screenshot_saved {
            let shot = ctx.input(|i| {
                i.events.iter().find_map(|e| match e {
                    egui::Event::Screenshot { image, .. } => Some(image.clone()),
                    _ => None,
                })
            });
            if let Some(img) = shot {
                if let Some(path) = self.screenshot_path.clone() {
                    match save_png(&path, &img) {
                        Ok(()) => eprintln!("screenshot saved: {}", path.display()),
                        Err(e) => eprintln!("screenshot failed: {e}"),
                    }
                }
                self.screenshot_saved = true;
                ctx.send_viewport_cmd(egui::ViewportCommand::Close);
            } else if !self.screenshot_requested
                && self.started.elapsed().as_secs_f32() >= self.screenshot_delay
            {
                self.screenshot_requested = true;
                ctx.send_viewport_cmd(egui::ViewportCommand::Screenshot);
            }
        }

        // Handle drag-and-drop .dxf or .seq.json files
        let dropped = ctx.input(|i| i.raw.dropped_files.clone());
        for file in dropped {
            if let Some(path) = file.path {
                if path.to_string_lossy().ends_with(".seq.json") {
                    self.open_seq_file(&path, None);
                } else {
                    match load_dxf_file(&path) {
                        Ok(ents) if !ents.is_empty() => {
                            self.live_mode = false;
                            self.loaded_seq = None;
                            self.title = path
                                .file_name()
                                .and_then(|s| s.to_str())
                                .unwrap_or("drawing.dxf")
                                .to_string();
                            self.status_line =
                                format!("Loaded {} entities from {}", ents.len(), path.display());
                            self.load_entities(ents, true);
                        }
                        Ok(_) => {
                            self.status_line =
                                format!("No supported entities in {}", path.display());
                        }
                        Err(e) => self.status_line = format!("DXF load error: {e}"),
                    }
                }
            }
        }

        let now = ctx.input(|i| i.time);
        let dt = if self.last_time == 0.0 {
            1.0 / 60.0
        } else {
            (now - self.last_time) as f32
        };
        self.last_time = now;
        self.step_swarm(dt);

        egui::TopBottomPanel::top("cad_ribbon")
            .frame(
                egui::Frame::none()
                    .fill(Color32::from_rgb(26, 33, 44))
                    .inner_margin(egui::Margin::symmetric(12.0, 8.0)),
            )
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(
                        egui::RichText::new(format!("  {} — CAD Swarm Workspace", self.title))
                            .strong()
                            .color(Color32::from_rgb(230, 240, 250))
                            .size(14.0),
                    );
                    ui.separator();

                    if ui
                        .button(if self.playing {
                            "⏸ Pause"
                        } else {
                            "▶ Play"
                        })
                        .clicked()
                    {
                        self.playing = !self.playing;
                    }
                    if ui.button("↺ Replay").clicked() {
                        self.restart_replay();
                    }
                    if ui.button("⏭ Finish").clicked() {
                        self.complete_all();
                    }
                    if ui.button("📐 Fit View").clicked() {
                        self.auto_fit_pending = true;
                    }
                    if ui.button("⚙ H-48").clicked() {
                        self.live_mode = false;
                        self.loaded_seq = None;
                        self.title = "Precision_Drive_H48.dxf".into();
                        self.load_entities(generate_precision_drive_h48(), true);
                        self.status_line = "Loaded Precision_Drive_H48.dxf sample".into();
                    }
                    if ui.button("💾 Export DXF").clicked() {
                        let out_path = PathBuf::from(&self.title);
                        match save_dxf_file(&out_path, &self.entities) {
                            Ok(()) => {
                                self.status_line = format!(
                                    "Saved {} real DXF entities -> {}",
                                    self.entities.len(),
                                    out_path.display()
                                );
                            }
                            Err(err) => self.status_line = format!("DXF export failed: {err}"),
                        }
                    }

                    if let Some(seq_len) = self.loaded_seq.as_ref().map(|l| l.step_ids().len()) {
                        ui.separator();
                        let mut changed = false;
                        if ui.button("◀").clicked() && self.seq_step_idx > 0 {
                            self.seq_step_idx -= 1;
                            changed = true;
                        }
                        ui.label(format!("{}/{seq_len}", self.seq_step_idx + 1));
                        if ui.button("▶").clicked() && self.seq_step_idx + 1 < seq_len {
                            self.seq_step_idx += 1;
                            changed = true;
                        }
                        for (lbl, kind) in [
                            ("Elev", SheetKind::Elevation),
                            ("Plan", SheetKind::DeckPlan),
                            ("Comb", SheetKind::Combined),
                        ] {
                            if ui.selectable_label(self.seq_sheet == kind, lbl).clicked() {
                                self.seq_sheet = kind;
                                changed = true;
                            }
                        }
                        if changed {
                            self.refresh_active_seq_sheet();
                        }
                    }

                    ui.separator();
                    ui.label("Agents:");
                    ui.add(egui::Slider::new(&mut self.agent_count, 4..=32).show_value(true));
                    let mut auto_pace = self.target_duration.is_some();
                    let pace_secs = self.target_duration.unwrap_or(11.0);
                    if ui
                        .checkbox(&mut auto_pace, format!("⏱ {pace_secs:.0}s Pace"))
                        .clicked()
                    {
                        self.target_duration = if auto_pace { Some(pace_secs) } else { None };
                        self.run_elapsed = 0.0;
                    }
                    if self.target_duration.is_none() {
                        ui.label("Speed:");
                        ui.add(egui::Slider::new(&mut self.speed, 0.25..=4.0).show_value(true));
                    }
                });

                ui.add_space(4.0);
                ui.horizontal(|ui| {
                    for (idx, phase) in BuildPhase::ALL.iter().enumerate() {
                        let active = idx == self.active_phase_idx;
                        let done = idx < self.active_phase_idx
                            || (self.completed_count() == self.entities.len()
                                && !self.entities.is_empty());
                        let col = if active {
                            Color32::from_rgb(76, 224, 255)
                        } else if done {
                            Color32::from_rgb(94, 242, 162)
                        } else {
                            Color32::from_rgb(100, 118, 138)
                        };
                        ui.label(
                            egui::RichText::new(format!(
                                "{} {}",
                                if active {
                                    "●"
                                } else if done {
                                    "✓"
                                } else {
                                    "○"
                                },
                                phase.label()
                            ))
                            .monospace()
                            .size(11.5)
                            .color(col),
                        );
                        if idx < 3 {
                            ui.label(
                                egui::RichText::new("›").color(Color32::from_rgb(75, 92, 112)),
                            );
                        }
                    }

                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        let done = self.completed_count();
                        let total = self.entities.len();
                        let mode_tag = if self.live_mode {
                            "LIVE MCP STREAM"
                        } else {
                            "PARALLEL EXECUTION"
                        };
                        ui.label(
                            egui::RichText::new(format!(
                                "• {}   {} / {} ENTITIES",
                                mode_tag, done, total
                            ))
                            .monospace()
                            .strong()
                            .color(Color32::from_rgb(120, 232, 255)),
                        );
                    });
                });
            });

        egui::TopBottomPanel::bottom("cad_status")
            .frame(
                egui::Frame::none()
                    .fill(Color32::from_rgb(20, 26, 35))
                    .inner_margin(egui::Margin::symmetric(12.0, 5.0)),
            )
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(
                        egui::RichText::new(&self.status_line)
                            .monospace()
                            .size(11.0)
                            .color(Color32::from_rgb(156, 178, 200)),
                    );
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.label(
                            egui::RichText::new(format!(
                                "TCP JSONL: {}  |  Drag: Pan  |  Scroll: Zoom  |  Drop .dxf/.seq.json",
                                self.listen_addr
                            ))
                            .monospace()
                            .size(11.0)
                            .color(Color32::from_rgb(110, 134, 158)),
                        );
                    });
                });
            });

        egui::CentralPanel::default()
            .frame(egui::Frame::none().fill(Color32::from_rgb(13, 21, 32)))
            .show(ctx, |ui| {
                let (rect, response) =
                    ui.allocate_exact_size(ui.available_size(), Sense::click_and_drag());

                if self.auto_fit_pending {
                    self.fit_camera(rect);
                    self.auto_fit_pending = false;
                }

                if response.dragged() {
                    let delta = response.drag_delta();
                    self.cam_center.x -= delta.x / self.cam_zoom;
                    self.cam_center.y += delta.y / self.cam_zoom;
                }
                if response.hovered() {
                    let scroll = ui.input(|i| i.raw_scroll_delta.y);
                    if scroll.abs() > 0.1 {
                        let factor = (1.0 + scroll * 0.0018).clamp(0.75, 1.35);
                        self.cam_zoom = (self.cam_zoom * factor).clamp(0.002, 80.0);
                    }
                }

                let painter = ui.painter_at(rect);
                draw_bg_grid(&painter, rect, self.cam_center, self.cam_zoom);

                for (idx, ent) in self.entities.iter().enumerate() {
                    if self.completed[idx] {
                        self.draw_entity(&painter, rect, ent, 1.0, None);
                    }
                }

                for agent in &self.agents {
                    if let AgentState::Drawing { entity_idx, t, .. } = agent.state
                        && let Some(ent) = self.entities.get(entity_idx)
                    {
                        self.draw_entity(&painter, rect, ent, t, Some(agent.color));
                    }
                }

                self.draw_agents(&painter, rect);
            });

        let any_busy = self
            .agents
            .iter()
            .any(|a| !matches!(a.state, AgentState::Idle) || !a.trail.is_empty());
        if self.playing
            || any_busy
            || self.live_mode
            || (self.screenshot_path.is_some() && !self.screenshot_saved)
        {
            ctx.request_repaint();
        }
    }
}

fn save_png(path: &std::path::Path, img: &egui::ColorImage) -> Result<(), String> {
    let file = std::fs::File::create(path).map_err(|e| e.to_string())?;
    let (w, h) = (img.size[0] as u32, img.size[1] as u32);
    let mut enc = png::Encoder::new(std::io::BufWriter::new(file), w, h);
    enc.set_color(png::ColorType::Rgba);
    enc.set_depth(png::BitDepth::Eight);
    let mut writer = enc.write_header().map_err(|e| e.to_string())?;
    let data: Vec<u8> = img
        .pixels
        .iter()
        .flat_map(|c| [c.r(), c.g(), c.b(), c.a()])
        .collect();
    writer.write_image_data(&data).map_err(|e| e.to_string())?;
    Ok(())
}

fn draw_bg_grid(painter: &egui::Painter, rect: Rect, center: Pt, zoom: f32) {
    let spacing_world = if zoom > 4.0 {
        10.0
    } else if zoom > 1.2 {
        25.0
    } else if zoom > 0.2 {
        50.0
    } else {
        5000.0
    };
    let spacing_px = spacing_world * zoom;
    if spacing_px < 12.0 {
        return;
    }
    let grid_col = Color32::from_rgba_unmultiplied(64, 96, 128, 28);
    let stroke = Stroke::new(0.75_f32, grid_col);

    let ox = rect.center().x - center.x * zoom;
    let oy = rect.center().y + center.y * zoom;

    let mut x = ox + ((rect.left() - ox) / spacing_px).floor() * spacing_px;
    while x <= rect.right() {
        painter.line_segment(
            [Pos2::new(x, rect.top()), Pos2::new(x, rect.bottom())],
            stroke,
        );
        x += spacing_px;
    }

    let mut y = oy + ((rect.top() - oy) / spacing_px).floor() * spacing_px;
    while y <= rect.bottom() {
        painter.line_segment(
            [Pos2::new(rect.left(), y), Pos2::new(rect.right(), y)],
            stroke,
        );
        y += spacing_px;
    }
}

fn draw_dashed(painter: &egui::Painter, a: Pos2, b: Pos2, stroke: Stroke, dash: f32, gap: f32) {
    let diff = b - a;
    let len = diff.length();
    if len < 0.5 {
        return;
    }
    let dir = diff / len;
    let mut dist = 0.0;
    while dist < len {
        let end = (dist + dash).min(len);
        painter.line_segment([a + dir * dist, a + dir * end], stroke);
        dist += dash + gap;
    }
}
