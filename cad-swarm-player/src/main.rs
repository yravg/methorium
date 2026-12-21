mod app;
mod dxf_io;
mod model;
mod sample_h48;
mod stream;

use std::env;
use std::path::PathBuf;

use app::{AppConfig, CadSwarmApp};
use dxf_io::save_dxf_file;
use eframe::egui;
use sample_h48::generate_precision_drive_h48;
use stream::{cleanup_endpoint_file, spawn_tcp_stream};

fn main() -> eframe::Result<()> {
    let mut args = env::args().skip(1);
    let mut initial_dxf: Option<PathBuf> = None;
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
            "--listen" => {
                if let Some(addr) = args.next() {
                    listen_addr = addr;
                }
            }
            "--duration" => {
                if let Some(secs) = args.next() {
                    if let Ok(val) = secs.parse::<f32>() {
                        if val > 0.5 {
                            target_duration = Some(val);
                        }
                    }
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
                println!(
                    "cad-swarm-player\n\
                     \n\
                     USAGE:\n\
                       cad-swarm-player [--dxf <file.dxf>] [--listen <127.0.0.1:7890>]\n\
                                        [--duration <secs>]\n\
                                        [--screenshot <out.png>] [--screenshot-delay <secs>]\n\
                       cad-swarm-player --generate-sample [Precision_Drive_H48.dxf]\n"
                );
                return Ok(());
            }
            other if initial_dxf.is_none() && !other.starts_with('-') => {
                initial_dxf = Some(PathBuf::from(other));
            }
            _ => {}
        }
    }

    let (listen_addr, stream_rx) = spawn_tcp_stream(listen_addr);
    eprintln!("[stream] listening on {listen_addr}");

    let native_options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([1440.0, 900.0])
            .with_title("Precision_Drive_H48.dwg — CAD Swarm Workspace"),
        ..Default::default()
    };

    let cleanup_addr = listen_addr.clone();
    let cfg = AppConfig {
        initial_dxf,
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
