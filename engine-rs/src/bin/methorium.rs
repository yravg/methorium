//! methorium CLI.
//! Declared manifest references are identifiers, not paths to open implicitly. Supply
//! --cad <manifest.json> [--sim <manifest.json>] on check, compile and bake.
//!
//!   methorium cad <recipe.json>                              fictional CAD manifest as JSON on stdout
//!   methorium check <file.seq.json> [--vo manifest.json]      findings as text; exit 1 on errors
//!   methorium compile <file.seq.json> [--vo manifest.json]    timeline + findings as JSON on stdout
//!   methorium segments <file.seq.json>                         {id, text} list for `yravg-vo render`
//!   methorium bake <file.seq.json> [--vo manifest.json] [--fps 30] -o bundle.json
//!                                                              frames for blender/methorium_render.py

use std::process::ExitCode;

use methorium::bake::bake;
use methorium::pacing::Thresholds;
use methorium::schema::parse_procedure;
use methorium::timeline::Severity;
use methorium::voiceover::{parse_voice_over, voice_over_segments};
use methorium::{CompileOptions, compile_linked};
use serde_json::Value;

fn read_json(path: &str) -> Result<Value, String> {
    let s = std::fs::read_to_string(path).map_err(|e| format!("{path}: {e}"))?;
    serde_json::from_str(&s).map_err(|e| format!("{path}: {e}"))
}

fn run(args: &[String]) -> Result<bool, String> {
    let usage = "usage: methorium lift <job.json> | methorium parts <variant.json> | methorium check|compile|segments|bake <file.seq.json> [--cad path] [--sim path] [--vo manifest.json] [--fps N] [-o out] | methorium cad <recipe.json>";
    let cmd = args.first().ok_or(usage)?;
    let file = args.get(1).ok_or(usage)?;
    if cmd == "lift" && args.len() == 2 {
        let raw = std::fs::read_to_string(file).map_err(|e| e.to_string())?;
        println!("{}", methorium::lift::screen(&raw)?);
        return Ok(true);
    }
    if cmd == "parts" && args.len() == 2 {
        let raw = std::fs::read_to_string(file).map_err(|e| e.to_string())?;
        println!("{}", methorium::parts::calculate(&raw)?);
        return Ok(true);
    }
    if cmd == "cad" && args.len() == 2 {
        let raw = read_json(file)?;
        if !raw.is_object() {
            return Err(format!("{file}: expected a recipe object"));
        }
        let recipe = serde_json::from_value(raw).map_err(|e| format!("{file}: {e}"))?;
        let cad = methorium::cad::build_cad(&recipe)?;
        println!("{}", serde_json::to_string(&cad).unwrap());
        return Ok(true);
    }
    let mut vo_path = None;
    let mut cad = None;
    let mut sim = None;
    let mut fps = 30u32;
    let mut out = None;
    let mut i = 2;
    while i < args.len() {
        let v = args.get(i + 1).cloned().ok_or(usage)?;
        match args[i].as_str() {
            "--vo" => vo_path = Some(v),
            "--cad" => cad = Some(v),
            "--sim" => sim = Some(v),
            "--fps" => fps = v.parse().map_err(|_| "--fps needs a whole number")?,
            "-o" => out = Some(v),
            _ => return Err(usage.into()),
        }
        i += 2;
    }
    let p = parse_procedure(&read_json(file)?).map_err(|issues| {
        issues
            .iter()
            .map(|i| format!("{file}: {}: {}", i.path, i.message))
            .collect::<Vec<_>>()
            .join("\n")
    })?;
    if cmd == "segments" {
        println!(
            "{}",
            serde_json::to_string_pretty(&voice_over_segments(&p)).unwrap()
        );
        return Ok(true);
    }
    let manifest = match &vo_path {
        None => None,
        Some(path) => Some(parse_voice_over(&read_json(path)?).map_err(|issues| {
            issues
                .iter()
                .map(|i| format!("{path}: {}: {}", i.path, i.message))
                .collect::<Vec<_>>()
                .join("\n")
        })?),
    };
    let cfg = Thresholds::default();
    let cad = p
        .cad_manifest
        .as_ref()
        .and(cad.as_deref())
        .map(read_json)
        .transpose()?;
    let sim = p
        .sim_manifest
        .as_ref()
        .and(sim.as_deref())
        .map(read_json)
        .transpose()?;
    let r = compile_linked(
        &p,
        cad.as_ref(),
        sim.as_ref(),
        &cfg,
        &CompileOptions {
            voice_over: manifest.as_ref(),
        },
    );
    let ok = !r.findings.iter().any(|f| f.severity == Severity::Error);
    match cmd.as_str() {
        "check" => {
            for f in &r.findings {
                println!(
                    "{:?}\t{}\t{}\t{}",
                    f.severity,
                    f.code,
                    f.step_id.as_deref().unwrap_or("-"),
                    f.message
                );
            }
            println!(
                "film {:.2} s, procedure {} min, {} steps",
                r.timeline.duration,
                r.timeline.procedure_duration,
                r.timeline.steps.len()
            );
        }
        "compile" => {
            let v = serde_json::json!({ "timeline": r.timeline, "findings": r.findings });
            println!("{}", serde_json::to_string(&v).unwrap());
        }
        "bake" => {
            if !ok && r.timeline.steps.is_empty() {
                for f in &r.findings {
                    eprintln!("{}: {}", f.code, f.message);
                }
                return Ok(false);
            }
            let out = out.ok_or("bake needs -o bundle.json")?;
            let clip_dir = vo_path
                .as_ref()
                .and_then(|v| std::path::Path::new(v).parent())
                .map(|d| {
                    std::fs::canonicalize(d)
                        .map(|d| d.display().to_string())
                        .unwrap_or_default()
                });
            let mut bundle = bake(&r.timeline, &r.findings, fps, clip_dir);
            bundle.jacket_geometry = cad.as_ref().filter(|v| v.get("edits").is_some());
            std::fs::write(&out, serde_json::to_string(&bundle).unwrap())
                .map_err(|e| format!("{out}: {e}"))?;
            eprintln!(
                "{out}: {} frames at {fps} fps, {:.2} s",
                bundle.frame_count, bundle.duration
            );
        }
        _ => return Err(usage.into()),
    }
    Ok(ok)
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match run(&args) {
        Ok(true) => ExitCode::SUCCESS,
        Ok(false) => ExitCode::from(1),
        Err(e) => {
            eprintln!("{e}");
            ExitCode::from(2)
        }
    }
}
