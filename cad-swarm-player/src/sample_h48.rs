use std::f32::consts::TAU;

use crate::model::{BuildPhase, CadEntity, Geometry, Pt};

/// Generates a real, multi-view mechanical engineering drawing
/// (`Precision_Drive_H48.dxf`) modeled after the viral H-48 shaft & gear assembly:
/// - View 01: Longitudinal Section A-A (housing, stepped shaft, bearings, gears)
/// - View 02: End Flange — Section B-B (42-tooth gear ring + 12 bolt holes)
/// - View 05: Splined Hub D-D (36-tooth splined collar)
/// - View 06: Bearing Seat C-C (2x4 roller housing block)
/// - Section hatching, dimension callouts, and BOM title block
pub fn generate_precision_drive_h48() -> Vec<CadEntity> {
    let mut e = Vec::with_capacity(900);

    // ------------------------------------------------------------------
    // PHASE 1: LAYOUT / AXES (sheet border, viewport dividers, centerlines)
    // ------------------------------------------------------------------
    add_rect(
        &mut e,
        "LAYOUT_BORDER",
        BuildPhase::LayoutAxes,
        0.0,
        0.0,
        560.0,
        340.0,
        1.1,
    );
    add_rect(
        &mut e,
        "LAYOUT_BORDER",
        BuildPhase::LayoutAxes,
        6.0,
        6.0,
        548.0,
        328.0,
        0.85,
    );
    // Viewport grid dividers
    add_line(
        &mut e,
        "LAYOUT_GRID",
        BuildPhase::LayoutAxes,
        6.0,
        132.0,
        554.0,
        132.0,
        false,
        0.75,
    );
    add_line(
        &mut e,
        "LAYOUT_GRID",
        BuildPhase::LayoutAxes,
        345.0,
        132.0,
        345.0,
        334.0,
        false,
        0.75,
    );
    add_line(
        &mut e,
        "LAYOUT_GRID",
        BuildPhase::LayoutAxes,
        185.0,
        6.0,
        185.0,
        132.0,
        false,
        0.75,
    );
    add_line(
        &mut e,
        "LAYOUT_GRID",
        BuildPhase::LayoutAxes,
        300.0,
        6.0,
        300.0,
        132.0,
        false,
        0.75,
    );
    add_line(
        &mut e,
        "LAYOUT_GRID",
        BuildPhase::LayoutAxes,
        405.0,
        6.0,
        405.0,
        132.0,
        false,
        0.75,
    );

    // Coordinate ticks along top & bottom frame
    for i in 1..12 {
        let x = 6.0 + i as f32 * (548.0 / 12.0);
        add_line(
            &mut e,
            "LAYOUT_GRID",
            BuildPhase::LayoutAxes,
            x,
            334.0,
            x,
            340.0,
            false,
            0.7,
        );
        add_line(
            &mut e,
            "LAYOUT_GRID",
            BuildPhase::LayoutAxes,
            x,
            0.0,
            x,
            6.0,
            false,
            0.7,
        );
    }

    // Main assembly centerline (View 01)
    add_line(
        &mut e,
        "AXES",
        BuildPhase::LayoutAxes,
        18.0,
        232.0,
        330.0,
        232.0,
        true,
        0.85,
    );
    // Lower shaft detail centerline
    add_line(
        &mut e,
        "AXES",
        BuildPhase::LayoutAxes,
        16.0,
        68.0,
        174.0,
        68.0,
        true,
        0.85,
    );
    // End flange B-B crosshairs
    add_line(
        &mut e,
        "AXES",
        BuildPhase::LayoutAxes,
        365.0,
        232.0,
        535.0,
        232.0,
        true,
        0.85,
    );
    add_line(
        &mut e,
        "AXES",
        BuildPhase::LayoutAxes,
        450.0,
        148.0,
        450.0,
        316.0,
        true,
        0.85,
    );
    // Splined hub D-D crosshairs
    add_line(
        &mut e,
        "AXES",
        BuildPhase::LayoutAxes,
        200.0,
        68.0,
        286.0,
        68.0,
        true,
        0.85,
    );
    add_line(
        &mut e,
        "AXES",
        BuildPhase::LayoutAxes,
        243.0,
        25.0,
        243.0,
        111.0,
        true,
        0.85,
    );

    // ------------------------------------------------------------------
    // PHASE 2: SOLIDS / FEATURES
    // ------------------------------------------------------------------
    // View 01: Outer housing shell (symmetric about y = 232)
    let housing_top = vec![
        Pt::new(52.0, 256.0),
        Pt::new(82.0, 256.0),
        Pt::new(96.0, 278.0),
        Pt::new(242.0, 278.0),
        Pt::new(258.0, 260.0),
        Pt::new(286.0, 260.0),
        Pt::new(286.0, 204.0),
        Pt::new(258.0, 204.0),
        Pt::new(242.0, 186.0),
        Pt::new(96.0, 186.0),
        Pt::new(82.0, 208.0),
        Pt::new(52.0, 208.0),
    ];
    add_polyline(
        &mut e,
        "HOUSING",
        BuildPhase::SolidsFeatures,
        housing_top,
        true,
        1.5,
    );

    // Housing inner bore wall
    let housing_inner = vec![
        Pt::new(60.0, 250.0),
        Pt::new(86.0, 250.0),
        Pt::new(99.0, 270.0),
        Pt::new(238.0, 270.0),
        Pt::new(254.0, 253.0),
        Pt::new(278.0, 253.0),
        Pt::new(278.0, 211.0),
        Pt::new(254.0, 211.0),
        Pt::new(238.0, 194.0),
        Pt::new(99.0, 194.0),
        Pt::new(86.0, 214.0),
        Pt::new(60.0, 214.0),
    ];
    add_polyline(
        &mut e,
        "HOUSING",
        BuildPhase::SolidsFeatures,
        housing_inner,
        true,
        1.15,
    );

    // Mounting base plate & bolt slots
    add_rect(
        &mut e,
        "HOUSING",
        BuildPhase::SolidsFeatures,
        78.0,
        174.0,
        196.0,
        12.0,
        1.35,
    );
    add_rect(
        &mut e,
        "HOUSING",
        BuildPhase::SolidsFeatures,
        92.0,
        177.0,
        22.0,
        6.0,
        1.0,
    );
    add_rect(
        &mut e,
        "HOUSING",
        BuildPhase::SolidsFeatures,
        238.0,
        177.0,
        22.0,
        6.0,
        1.0,
    );

    // Top flange bolts (4 bosses)
    for &bx in &[96.0_f32, 142.0, 198.0, 242.0] {
        add_rect(
            &mut e,
            "FASTENERS",
            BuildPhase::SolidsFeatures,
            bx - 4.0,
            278.0,
            8.0,
            7.0,
            1.1,
        );
        add_rect(
            &mut e,
            "FASTENERS",
            BuildPhase::SolidsFeatures,
            bx - 2.0,
            270.0,
            4.0,
            8.0,
            0.9,
        );
    }

    // Stepped drive shaft (symmetric about y = 232)
    let shaft_steps: &[(f32, f32, f32)] = &[
        (26.0, 56.0, 10.0),
        (56.0, 96.0, 15.0),
        (96.0, 128.0, 19.0),
        (128.0, 168.0, 23.0),
        (168.0, 212.0, 19.0),
        (212.0, 256.0, 16.0),
        (256.0, 292.0, 12.0),
        (292.0, 316.0, 9.0),
    ];
    for &(x1, x2, half_h) in shaft_steps {
        add_rect(
            &mut e,
            "SHAFT",
            BuildPhase::SolidsFeatures,
            x1,
            232.0 - half_h,
            x2 - x1,
            half_h * 2.0,
            1.35,
        );
    }

    // Deep-groove ball bearings (left & right seats)
    for &bx in &[102.0_f32, 222.0] {
        // Upper bearing race + 3 balls
        add_rect(
            &mut e,
            "BEARINGS",
            BuildPhase::SolidsFeatures,
            bx,
            251.0,
            22.0,
            16.0,
            1.2,
        );
        add_rect(
            &mut e,
            "BEARINGS",
            BuildPhase::SolidsFeatures,
            bx,
            197.0,
            22.0,
            16.0,
            1.2,
        );
        for k in 0..3 {
            let cx = bx + 4.5 + k as f32 * 6.5;
            add_circle(
                &mut e,
                "BEARINGS",
                BuildPhase::SolidsFeatures,
                cx,
                259.0,
                2.7,
                1.0,
            );
            add_circle(
                &mut e,
                "BEARINGS",
                BuildPhase::SolidsFeatures,
                cx,
                205.0,
                2.7,
                1.0,
            );
        }
    }

    // Main gear Z42 & Pinion Z36 profiles inside housing
    add_rect(
        &mut e,
        "GEARS",
        BuildPhase::SolidsFeatures,
        134.0,
        200.0,
        26.0,
        64.0,
        1.35,
    );
    add_rect(
        &mut e,
        "GEARS",
        BuildPhase::SolidsFeatures,
        174.0,
        204.0,
        24.0,
        56.0,
        1.35,
    );
    // Gear tooth pitch lines
    for y in [204.0_f32, 260.0] {
        add_line(
            &mut e,
            "GEARS",
            BuildPhase::SolidsFeatures,
            134.0,
            y,
            160.0,
            y,
            true,
            0.9,
        );
    }

    // Lower-left View: Input Shaft Machining Detail (2:1)
    let detail_steps: &[(f32, f32, f32)] = &[
        (22.0, 42.0, 7.0),
        (42.0, 68.0, 11.0),
        (68.0, 96.0, 15.0),
        (96.0, 126.0, 18.0),
        (126.0, 148.0, 13.0),
        (148.0, 168.0, 8.0),
    ];
    for &(x1, x2, half_h) in detail_steps {
        add_rect(
            &mut e,
            "SHAFT_DETAIL",
            BuildPhase::SolidsFeatures,
            x1,
            68.0 - half_h,
            x2 - x1,
            half_h * 2.0,
            1.25,
        );
    }

    // View 02: End Flange — Section B-B (center 450, 232)
    let (fx, fy) = (450.0_f32, 232.0_f32);
    for &r in &[74.0_f32, 68.0, 56.0, 44.0, 30.0, 18.0] {
        add_circle(&mut e, "FLANGE", BuildPhase::SolidsFeatures, fx, fy, r, 1.3);
    }
    // 12 bolt holes on pitch circle r = 62
    for i in 0..12 {
        let a = (i as f32) * TAU / 12.0;
        let hx = fx + 62.0 * a.cos();
        let hy = fy + 62.0 * a.sin();
        add_circle(
            &mut e,
            "FLANGE",
            BuildPhase::SolidsFeatures,
            hx,
            hy,
            3.2,
            1.05,
        );
    }
    // Internal gear teeth ring (42 teeth between r = 46 and r = 53)
    add_gear_ring(
        &mut e,
        "FLANGE_TEETH",
        BuildPhase::SolidsFeatures,
        fx,
        fy,
        46.0,
        53.0,
        42,
    );
    // Keyway slot at top of inner bore
    add_rect(
        &mut e,
        "FLANGE",
        BuildPhase::SolidsFeatures,
        fx - 4.0,
        fy + 16.0,
        8.0,
        6.0,
        1.1,
    );

    // View 05: Splined Hub D-D (center 243, 68)
    let (sx, sy) = (243.0_f32, 68.0_f32);
    for &r in &[28.0_f32, 21.0, 13.0] {
        add_circle(
            &mut e,
            "SPLINED_HUB",
            BuildPhase::SolidsFeatures,
            sx,
            sy,
            r,
            1.25,
        );
    }
    add_gear_ring(
        &mut e,
        "SPLINED_HUB",
        BuildPhase::SolidsFeatures,
        sx,
        sy,
        31.0,
        36.5,
        36,
    );

    // View 06: Bearing Seat C-C (box at 316..388, 36..98)
    add_rect(
        &mut e,
        "BEARING_SEAT",
        BuildPhase::SolidsFeatures,
        316.0,
        36.0,
        72.0,
        62.0,
        1.35,
    );
    add_rect(
        &mut e,
        "BEARING_SEAT",
        BuildPhase::SolidsFeatures,
        321.0,
        41.0,
        62.0,
        52.0,
        1.05,
    );
    add_rect(
        &mut e,
        "BEARING_SEAT",
        BuildPhase::SolidsFeatures,
        326.0,
        46.0,
        52.0,
        42.0,
        1.0,
    );
    for row in 0..2 {
        for col in 0..4 {
            let rx = 334.0 + col as f32 * 12.0;
            let ry = 56.0 + row as f32 * 22.0;
            add_circle(
                &mut e,
                "BEARING_SEAT",
                BuildPhase::SolidsFeatures,
                rx,
                ry,
                4.6,
                1.1,
            );
            add_circle(
                &mut e,
                "BEARING_SEAT",
                BuildPhase::SolidsFeatures,
                rx,
                ry,
                1.6,
                0.85,
            );
        }
    }

    // ------------------------------------------------------------------
    // PHASE 3: SECTION HATCHING (45-degree diagonal cross-hatch strokes)
    // ------------------------------------------------------------------
    add_hatch_box(&mut e, "HATCH_HOUSING", 98.0, 270.0, 140.0, 8.0, 4.5, true);
    add_hatch_box(&mut e, "HATCH_HOUSING", 98.0, 186.0, 140.0, 8.0, 4.5, true);
    add_hatch_box(&mut e, "HATCH_GEAR", 135.0, 201.0, 24.0, 22.0, 3.8, false);
    add_hatch_box(&mut e, "HATCH_GEAR", 135.0, 241.0, 24.0, 22.0, 3.8, false);
    add_hatch_box(&mut e, "HATCH_GEAR", 175.0, 205.0, 22.0, 18.0, 3.8, true);
    add_hatch_box(&mut e, "HATCH_GEAR", 175.0, 241.0, 22.0, 18.0, 3.8, true);
    add_hatch_box(&mut e, "HATCH_BASE", 79.0, 174.5, 194.0, 11.0, 5.5, true);

    // Radial hatch ticks in Flange B-B annulus (r = 31..43)
    for i in 0..36 {
        let a = i as f32 * TAU / 36.0;
        add_line(
            &mut e,
            "HATCH_FLANGE",
            BuildPhase::SectionHatching,
            fx + 31.0 * a.cos(),
            fy + 31.0 * a.sin(),
            fx + 43.0 * a.cos(),
            fy + 43.0 * a.sin(),
            false,
            0.65,
        );
    }

    // ------------------------------------------------------------------
    // PHASE 4: DIMENSIONS, CALLOUTS & BOM TABLE
    // ------------------------------------------------------------------
    // View headers
    add_text(
        &mut e,
        "TITLE",
        14.0,
        320.0,
        5.0,
        "01 / PRECISION DRIVE ASSEMBLY — LONGITUDINAL SECTION A-A",
    );
    add_text(
        &mut e,
        "TITLE",
        355.0,
        320.0,
        5.0,
        "02 / END FLANGE — SECTION B-B",
    );
    add_text(
        &mut e,
        "TITLE",
        14.0,
        118.0,
        4.5,
        "04 / INPUT SHAFT — MACHINING DETAIL (2:1)",
    );
    add_text(&mut e, "TITLE", 194.0, 118.0, 4.5, "05 / SPLINED HUB D-D");
    add_text(&mut e, "TITLE", 308.0, 118.0, 4.5, "06 / BEARING SEAT C-C");

    // Dimension lines on Assembly A-A
    add_dim_h(&mut e, 52.0, 286.0, 158.0, 174.0, "234.0 ±0.05");
    add_dim_h(&mut e, 26.0, 316.0, 144.0, 174.0, "290.0 OVERALL");
    add_dim_h(&mut e, 96.0, 242.0, 298.0, 278.0, "146.0 HOUSING");
    add_dim_v(&mut e, 324.0, 186.0, 278.0, 286.0, "Ø92 H7");

    // Dimension lines on Flange B-B
    add_dim_h(&mut e, fx - 74.0, fx + 74.0, 146.0, fy - 74.0, "Ø280 ±0.04");
    add_text(
        &mut e,
        "DIM",
        355.0,
        304.0,
        4.0,
        "12 x Ø12 EQ SP / PCD Ø248",
    );
    add_text(&mut e, "DIM", 488.0, 304.0, 4.0, "KEY 12 x 8");
    add_text(&mut e, "DIM", 204.0, 16.0, 3.8, "Z36 x M1.25 / Ø102 ±0.02");
    add_text(&mut e, "DIM", 316.0, 16.0, 3.8, "2 x 6208 / C3  B=32 ±0.02");

    // BOM Table (bottom-right: x = 412..548, y = 12..124)
    add_rect(
        &mut e,
        "BOM",
        BuildPhase::DimensionsBom,
        412.0,
        12.0,
        136.0,
        112.0,
        1.1,
    );
    let bom_rows = [
        ("NO", "COMPONENT", "QTY"),
        ("01", "DRIVE SHAFT H48", "1"),
        ("02", "DEEP-GROOVE BEARING", "2"),
        ("03", "MAIN GEAR Z42", "1"),
        ("04", "PINION Z36", "1"),
        ("05", "HOUSING / COVER", "1"),
        ("06", "END FLANGE B-B", "2"),
        ("07", "SPACER / LOCKNUT", "4"),
        ("08", "M8 FASTENER SET", "12"),
    ];
    for (idx, (no, name, qty)) in bom_rows.iter().enumerate() {
        let y = 114.0 - idx as f32 * 9.5;
        add_line(
            &mut e,
            "BOM",
            BuildPhase::DimensionsBom,
            412.0,
            y - 2.0,
            548.0,
            y - 2.0,
            false,
            0.75,
        );
        add_text(&mut e, "BOM", 415.0, y, 3.5, no);
        add_text(&mut e, "BOM", 432.0, y, 3.5, name);
        add_text(&mut e, "BOM", 531.0, y, 3.5, qty);
    }
    add_line(
        &mut e,
        "BOM",
        BuildPhase::DimensionsBom,
        429.0,
        36.0,
        429.0,
        124.0,
        false,
        0.75,
    );
    add_line(
        &mut e,
        "BOM",
        BuildPhase::DimensionsBom,
        526.0,
        36.0,
        526.0,
        124.0,
        false,
        0.75,
    );

    // Title block footer
    add_text(
        &mut e,
        "TITLE",
        416.0,
        26.0,
        4.4,
        "PRECISION DRIVE ASSEMBLY",
    );
    add_text(
        &mut e,
        "TITLE",
        416.0,
        16.0,
        3.8,
        "H-48 / SHAFT & GEAR   REV C.02   1:2",
    );

    e
}

#[allow(clippy::too_many_arguments)]
fn add_line(
    out: &mut Vec<CadEntity>,
    layer: &str,
    phase: BuildPhase,
    x1: f32,
    y1: f32,
    x2: f32,
    y2: f32,
    dashed: bool,
    stroke_width: f32,
) {
    out.push(CadEntity {
        layer: layer.into(),
        phase,
        stroke_width,
        geometry: Geometry::Line {
            x1,
            y1,
            x2,
            y2,
            dashed,
        },
        linetype: None,
        agent_hint: None,
    });
}

fn add_circle(
    out: &mut Vec<CadEntity>,
    layer: &str,
    phase: BuildPhase,
    cx: f32,
    cy: f32,
    r: f32,
    stroke_width: f32,
) {
    out.push(CadEntity {
        layer: layer.into(),
        phase,
        stroke_width,
        geometry: Geometry::Circle { cx, cy, r },
        linetype: None,
        agent_hint: None,
    });
}

fn add_polyline(
    out: &mut Vec<CadEntity>,
    layer: &str,
    phase: BuildPhase,
    points: Vec<Pt>,
    closed: bool,
    stroke_width: f32,
) {
    out.push(CadEntity {
        layer: layer.into(),
        phase,
        stroke_width,
        geometry: Geometry::Polyline {
            points,
            closed,
            dashed: false,
        },
        linetype: None,
        agent_hint: None,
    });
}

#[allow(clippy::too_many_arguments)]
fn add_rect(
    out: &mut Vec<CadEntity>,
    layer: &str,
    phase: BuildPhase,
    x: f32,
    y: f32,
    w: f32,
    h: f32,
    stroke_width: f32,
) {
    add_line(out, layer, phase, x, y, x + w, y, false, stroke_width);
    add_line(
        out,
        layer,
        phase,
        x + w,
        y,
        x + w,
        y + h,
        false,
        stroke_width,
    );
    add_line(
        out,
        layer,
        phase,
        x + w,
        y + h,
        x,
        y + h,
        false,
        stroke_width,
    );
    add_line(out, layer, phase, x, y + h, x, y, false, stroke_width);
}

#[allow(clippy::too_many_arguments)]
fn add_gear_ring(
    out: &mut Vec<CadEntity>,
    layer: &str,
    phase: BuildPhase,
    cx: f32,
    cy: f32,
    r_inner: f32,
    r_outer: f32,
    teeth: usize,
) {
    let step = TAU / teeth as f32;
    for i in 0..teeth {
        let a0 = i as f32 * step;
        let a1 = a0 + step * 0.28;
        let a2 = a0 + step * 0.55;
        let a3 = a0 + step * 0.83;
        let pts = vec![
            Pt::new(cx + r_inner * a0.cos(), cy + r_inner * a0.sin()),
            Pt::new(cx + r_outer * a1.cos(), cy + r_outer * a1.sin()),
            Pt::new(cx + r_outer * a2.cos(), cy + r_outer * a2.sin()),
            Pt::new(cx + r_inner * a3.cos(), cy + r_inner * a3.sin()),
        ];
        add_polyline(out, layer, phase, pts, false, 1.0);
    }
}

#[allow(clippy::too_many_arguments)]
fn add_hatch_box(
    out: &mut Vec<CadEntity>,
    layer: &str,
    x: f32,
    y: f32,
    w: f32,
    h: f32,
    spacing: f32,
    slope_pos: bool,
) {
    let mut offset = -h;
    while offset < w + h {
        let (x1, y1, x2, y2) = if slope_pos {
            let sx = (x + offset).clamp(x, x + w);
            let sy = y + (sx - (x + offset)).clamp(0.0, h);
            let ex = (x + offset + h).clamp(x, x + w);
            let ey = y + (ex - (x + offset)).clamp(0.0, h);
            (sx, sy, ex, ey)
        } else {
            let sx = (x + offset).clamp(x, x + w);
            let sy = (y + h) - (sx - (x + offset)).clamp(0.0, h);
            let ex = (x + offset + h).clamp(x, x + w);
            let ey = (y + h) - (ex - (x + offset)).clamp(0.0, h);
            (sx, sy, ex, ey)
        };
        if (x2 - x1).abs() > 0.3 || (y2 - y1).abs() > 0.3 {
            add_line(
                out,
                layer,
                BuildPhase::SectionHatching,
                x1,
                y1,
                x2,
                y2,
                false,
                0.65,
            );
        }
        offset += spacing;
    }
}

fn add_text(out: &mut Vec<CadEntity>, layer: &str, x: f32, y: f32, height: f32, content: &str) {
    out.push(CadEntity {
        layer: layer.into(),
        phase: BuildPhase::DimensionsBom,
        stroke_width: 1.0,
        geometry: Geometry::Text {
            x,
            y,
            height,
            content: content.into(),
        },
        linetype: None,
        agent_hint: None,
    });
}

fn add_dim_h(out: &mut Vec<CadEntity>, x1: f32, x2: f32, dim_y: f32, ref_y: f32, label: &str) {
    add_line(
        out,
        "DIM",
        BuildPhase::DimensionsBom,
        x1,
        ref_y,
        x1,
        dim_y,
        false,
        0.75,
    );
    add_line(
        out,
        "DIM",
        BuildPhase::DimensionsBom,
        x2,
        ref_y,
        x2,
        dim_y,
        false,
        0.75,
    );
    add_line(
        out,
        "DIM",
        BuildPhase::DimensionsBom,
        x1,
        dim_y,
        x2,
        dim_y,
        false,
        0.85,
    );
    add_text(out, "DIM", (x1 + x2) * 0.5 - 18.0, dim_y + 2.5, 3.8, label);
}

fn add_dim_v(out: &mut Vec<CadEntity>, dim_x: f32, y1: f32, y2: f32, ref_x: f32, label: &str) {
    add_line(
        out,
        "DIM",
        BuildPhase::DimensionsBom,
        ref_x,
        y1,
        dim_x,
        y1,
        false,
        0.75,
    );
    add_line(
        out,
        "DIM",
        BuildPhase::DimensionsBom,
        ref_x,
        y2,
        dim_x,
        y2,
        false,
        0.75,
    );
    add_line(
        out,
        "DIM",
        BuildPhase::DimensionsBom,
        dim_x,
        y1,
        dim_x,
        y2,
        false,
        0.85,
    );
    add_text(out, "DIM", dim_x + 3.0, (y1 + y2) * 0.5 - 2.0, 3.8, label);
}
