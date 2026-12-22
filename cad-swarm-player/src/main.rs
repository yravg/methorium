mod app;
mod dxf_io;
mod model;
mod sample_h48;
mod seq_to_dxf;
mod stream;

use std::env;
use std::path::PathBuf;
use std::process;

use app::{AppConfig, CadSwarmApp};
use dxf_io::{save_dxf_file, save_dxf_with_options};
use eframe::egui;
use sample_h48::generate_precision_drive_h48;
use seq_to_dxf::{
    CoordSpace, SeqCompileRequest, SheetKind, compile_seq_sheets, write_compiled_sheet,
};
use stream::{cleanup_endpoint_file, spawn_tcp_stream, stream_entities_live};

fn main() -> eframe::Result<()> {
    let mut args = env::args().skip(1);
    let mut initial_dxf: Option<PathBuf> = None;
    let mut initial_seq: Option<PathBuf> = None;
    let mut compile_seq: Option<PathBuf> = None;
    let mut cad_sidecar: Option<PathBuf> = None;
    let mut step_filter: Option<String> = None;
    let mut sheet_kind = SheetKind::Elevation;
    let mut coord_space = CoordSpace::SheetMm;
    let mut fixed_scale: Option<f32> = None;
    let mut out_dir: Option<PathBuf> = None;
    let mut out_file: Option<PathBuf> = None;
    let mut stream_to_player = false;
    let mut explicit_stream_addr: Option<String> = None;
    let mut allow_local_non_fictional = false;
    let mut json_output = false;

    let mut listen_addr = "127.0.0.1:7890".to_string();
    let mut screenshot_path: Option<PathBuf> = None;
    let mut screenshot_delay: f32 = 3.0;
    let mut target_duration: Option<f32> = None;

    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--dxf" => {
                if let Some(p) = args.next() {
                    initial_dxf = Some(PathBuf::from(p));
                }
            }
            "--seq" => {
                if let Some(p) = args.next() {
                    initial_seq = Some(PathBuf::from(p));
                }
            }
            "--compile-seq" => {
                if let Some(p) = args.next() {
                    compile_seq = Some(PathBuf::from(p));
                }
            }
            "--cad-sidecar" => {
                if let Some(p) = args.next() {
                    cad_sidecar = Some(PathBuf::from(p));
                }
            }
            "--step" => {
                step_filter = args.next();
            }
            "--sheet" => {
                if let Some(s) = args.next() {
                    sheet_kind = SheetKind::parse(&s).unwrap_or_else(|e| exit_err(&e));
                }
            }
            "--space" => {
                if let Some(s) = args.next() {
                    coord_space = CoordSpace::parse(&s).unwrap_or_else(|e| exit_err(&e));
                }
            }
            "--scale" => {
                if let Some(s) = args.next() {
                    fixed_scale = parse_scale_arg(&s).unwrap_or_else(|e| exit_err(&e));
                }
            }
            "--out-dir" => {
                if let Some(p) = args.next() {
                    out_dir = Some(PathBuf::from(p));
                }
            }
            "--out" => {
                if let Some(p) = args.next() {
                    out_file = Some(PathBuf::from(p));
                }
            }
            "--stream" => {
                stream_to_player = true;
            }
            "--stream-addr" => {
                explicit_stream_addr = args.next();
                stream_to_player = true;
            }
            "--allow-local-non-fictional" => {
                allow_local_non_fictional = true;
            }
            "--json" => {
                json_output = true;
            }
            "--listen" => {
                if let Some(addr) = args.next() {
                    listen_addr = addr;
                }
            }
            "--duration" => {
                if let Some(secs) = args.next()
                    && let Ok(val) = secs.parse::<f32>()
                    && val > 0.5
                {
                    target_duration = Some(val);
                }
            }
            "--screenshot" => {
                if let Some(p) = args.next() {
                    screenshot_path = Some(PathBuf::from(p));
                }
            }
            "--screenshot-delay" => {
                if let Some(secs) = args.next() {
                    screenshot_delay = secs.parse().unwrap_or(3.0);
                }
            }
            "--generate-sample" => {
                let out = args
                    .next()
                    .map(PathBuf::from)
                    .unwrap_or_else(|| PathBuf::from("Precision_Drive_H48.dxf"));
                let ents = generate_precision_drive_h48();
                save_dxf_file(&out, &ents).expect("failed to write sample DXF");
                println!("Wrote {} entities to {}", ents.len(), out.display());
                return Ok(());
            }
            "--help" | "-h" => {
                print_help();
                return Ok(());
            }
            other if initial_dxf.is_none() && initial_seq.is_none() && !other.starts_with('-') => {
                if other.ends_with(".seq.json") {
                    initial_seq = Some(PathBuf::from(other));
                } else {
                    initial_dxf = Some(PathBuf::from(other));
                }
            }
            _ => {}
        }
    }

    if let Some(seq_path) = compile_seq {
        run_headless_compile(
            seq_path,
            cad_sidecar,
            step_filter,
            sheet_kind,
            coord_space,
            fixed_scale,
            out_dir,
            out_file,
            stream_to_player,
            explicit_stream_addr.as_deref(),
            allow_local_non_fictional,
            json_output,
        );
        return Ok(());
    }

    let (listen_addr, stream_rx) = spawn_tcp_stream(listen_addr);
    eprintln!("[stream] listening on {listen_addr}");

    let native_options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([1440.0, 900.0])
            .with_title("Methorium — CAD Swarm Workspace"),
        ..Default::default()
    };

    let cleanup_addr = listen_addr.clone();
    let cfg = AppConfig {
        initial_dxf,
        initial_seq,
        initial_seq_step: step_filter,
        initial_seq_sheet: sheet_kind,
        allow_local_non_fictional,
        listen_addr,
        stream_rx,
        screenshot_path,
        screenshot_delay,
        target_duration,
    };

    let res = eframe::run_native(
        "cad-swarm-player",
        native_options,
        Box::new(move |cc| Ok(Box::new(CadSwarmApp::new(cc, cfg)))),
    );
    cleanup_endpoint_file(&cleanup_addr);
    res
}

fn parse_scale_arg(s: &str) -> Result<Option<f32>, String> {
    let trimmed = s.trim();
    if trimmed.eq_ignore_ascii_case("auto") {
        return Ok(None);
    }
    let num_part = trimmed.strip_prefix("1:").unwrap_or(trimmed);
    let val: f32 = num_part
        .parse()
        .map_err(|_| format!("invalid scale '{s}' (use 'auto', '1:250', or '250')"))?;
    if val <= 0.0 {
        return Err("scale denominator must be > 0".into());
    }
    Ok(Some(val))
}

#[allow(clippy::too_many_arguments)]
fn run_headless_compile(
    seq_path: PathBuf,
    sidecar_path: Option<PathBuf>,
    step_filter: Option<String>,
    sheet: SheetKind,
    space: CoordSpace,
    fixed_scale: Option<f32>,
    out_dir: Option<PathBuf>,
    out_file: Option<PathBuf>,
    stream_to_player: bool,
    explicit_stream_addr: Option<&str>,
    allow_local_non_fictional: bool,
    json_output: bool,
) {
    let req = SeqCompileRequest {
        seq_path,
        sidecar_path,
        step_filter,
        sheet,
        space,
        fixed_scale,
        allow_local_non_fictional,
    };

    let sheets = compile_seq_sheets(&req).unwrap_or_else(|e| exit_err(&e));
    let target_dir = out_dir.unwrap_or_else(|| env::current_dir().unwrap_or_else(|_| ".".into()));

    let mut report_items = Vec::with_capacity(sheets.len());
    for (i, compiled) in sheets.iter().enumerate() {
        let written_path = if i == 0
            && sheets.len() == 1
            && let Some(explicit_file) = &out_file
        {
            if let Some(parent) = explicit_file.parent()
                && !parent.as_os_str().is_empty()
            {
                let _ = std::fs::create_dir_all(parent);
            }
            save_dxf_with_options(explicit_file, &compiled.entities, compiled.write_options)
                .unwrap_or_else(|e| exit_err(&format!("failed to write DXF: {e}")));
            explicit_file.clone()
        } else {
            write_compiled_sheet(&target_dir, compiled).unwrap_or_else(|e| exit_err(&e))
        };

        let mut streamed_to: Option<String> = None;
        if stream_to_player {
            let status = format!(
                "{} • 1:{:.0} • R={:.1}m • SWL {:.1}% • {}",
                compiled.title,
                compiled.metrics.scale_denom,
                compiled.metrics.working_radius_m,
                compiled.metrics.swl_utilisation_pct,
                compiled.metrics.findings_status
            );
            match stream_entities_live(
                explicit_stream_addr,
                &compiled.suggested_filename,
                &status,
                &compiled.entities,
            ) {
                Ok(addr) => streamed_to = Some(addr),
                Err(err) => {
                    if !json_output {
                        eprintln!("[stream warning] {err}");
                    }
                }
            }
        }

        if !json_output {
            println!(
                "Wrote {} ({} entities, 1:{:.0}, SWL {:.1}%, {})",
                written_path.display(),
                compiled.entities.len(),
                compiled.metrics.scale_denom,
                compiled.metrics.swl_utilisation_pct,
                compiled.metrics.findings_status
            );
        }

        report_items.push(serde_json::json!({
            "path": written_path,
            "entities": compiled.entities.len(),
            "streamed_to": streamed_to,
            "metrics": compiled.metrics,
        }));
    }

    if json_output {
        println!(
            "{}",
            serde_json::to_string(&serde_json::json!({
                "ok": true,
                "sheets": report_items,
            }))
            .unwrap_or_default()
        );
    }
}

fn exit_err(msg: &str) -> ! {
    eprintln!("error: {msg}");
    process::exit(1);
}

fn print_help() {
    println!(
        "cad-swarm-player\n\
         \n\
         USAGE:\n\
           cad-swarm-player [--dxf <file.dxf> | --seq <proc.seq.json>]\n\
                            [--step <id>] [--sheet <elevation|deck-plan|combined>]\n\
                            [--listen <127.0.0.1:7890>] [--duration <secs>]\n\
                            [--screenshot <out.png>] [--screenshot-delay <secs>]\n\
           cad-swarm-player --compile-seq <proc.seq.json>\n\
                            [--step <id|all>] [--sheet <elevation|deck-plan|combined>]\n\
                            [--scale <auto|1:500>] [--space <sheet-mm|model-mm>]\n\
                            [--cad-sidecar <proc.cad.json>]\n\
                            [--out <file.dxf> | --out-dir <dir>] [--stream] [--json]\n\
           cad-swarm-player --generate-sample [Precision_Drive_H48.dxf]\n"
    );
}
