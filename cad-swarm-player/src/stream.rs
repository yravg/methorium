use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::mpsc::{self, Receiver};
use std::thread;
use std::time::Duration;

use crate::model::{CadEntity, StreamMessage};

/// Path where the active player records its bound `host:port` and PID so
/// `bridge/freefall_cad_mcp.py` and `--compile-seq --stream` can auto-discover
/// the live instance without manual `--port` flags.
pub fn endpoint_file_path() -> PathBuf {
    std::env::temp_dir().join("cad-swarm-player-endpoint.json")
}

fn write_endpoint_file(addr: &str) {
    let pid = std::process::id();
    let payload = format!("{{\"addr\":\"{addr}\",\"pid\":{pid}}}\n");
    let _ = fs::write(endpoint_file_path(), payload);
}

pub fn cleanup_endpoint_file(bound_addr: &str) {
    let path = endpoint_file_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        let needle = format!("\"addr\":\"{bound_addr}\"");
        if raw.contains(&needle) {
            let _ = fs::remove_file(&path);
        }
    }
}

fn probe_addr(addr: &str) -> bool {
    let Ok(sock_addr) = addr.parse::<SocketAddr>() else {
        return false;
    };
    let Ok(mut stream) = TcpStream::connect_timeout(&sock_addr, Duration::from_millis(300)) else {
        return false;
    };
    stream.write_all(b"{\"op\":\"ping\"}\n").is_ok()
}

pub fn resolve_live_endpoint(explicit: Option<&str>) -> String {
    if let Some(addr) = explicit {
        return addr.to_string();
    }
    if let Ok(raw) = fs::read_to_string(endpoint_file_path())
        && let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw)
        && let Some(addr) = val.get("addr").and_then(|v| v.as_str())
        && probe_addr(addr)
    {
        return addr.to_string();
    }
    let mut last_ok = None;
    for port in 7890..7900_u16 {
        let cand = format!("127.0.0.1:{port}");
        if probe_addr(&cand) {
            last_ok = Some(cand);
        }
    }
    last_ok.unwrap_or_else(|| "127.0.0.1:7890".to_string())
}

/// Stream a compiled sheet (`Reset` + `SetStatus` + `AddBatch` chunks) over TCP
/// JSONL to a running `cad-swarm-player` instance.
pub fn stream_entities_live(
    explicit_addr: Option<&str>,
    title: &str,
    status: &str,
    entities: &[CadEntity],
) -> Result<String, String> {
    let addr = resolve_live_endpoint(explicit_addr);
    let mut stream = TcpStream::connect(&addr)
        .map_err(|e| format!("failed to connect to player at {addr}: {e}"))?;

    let mut write_msg = |msg: &StreamMessage| -> Result<(), String> {
        let line = serde_json::to_string(msg).map_err(|e| e.to_string())?;
        stream
            .write_all(format!("{line}\n").as_bytes())
            .map_err(|e| format!("write error to {addr}: {e}"))
    };

    write_msg(&StreamMessage::Reset {
        title: Some(title.to_string()),
    })?;
    write_msg(&StreamMessage::SetStatus {
        text: status.to_string(),
    })?;

    for chunk in entities.chunks(32) {
        write_msg(&StreamMessage::AddBatch {
            entities: chunk.to_vec(),
        })?;
        thread::sleep(Duration::from_millis(8));
    }
    let _ = stream.flush();
    Ok(addr)
}

/// Spawns a background TCP JSONL listener (e.g. `127.0.0.1:7890`).
/// If the requested port is taken it tries the next few ports instead, writes
/// the active endpoint file for auto-discovery, and returns the bound address.
pub fn spawn_tcp_stream(bind_addr: String) -> (String, Receiver<StreamMessage>) {
    let (tx, rx) = mpsc::channel::<StreamMessage>();

    let (host, port) = match bind_addr.rsplit_once(':') {
        Some((h, p)) => (h.to_string(), p.parse::<u16>().unwrap_or(7890)),
        None => ("127.0.0.1".to_string(), 7890),
    };

    let mut bound = None;
    for offset in 0..10u16 {
        let cand = format!("{host}:{}", port.saturating_add(offset));
        if let Ok(listener) = TcpListener::bind(&cand) {
            bound = Some((listener, cand));
            break;
        }
    }
    let (listener, actual_addr) = match bound {
        Some(v) => v,
        None => {
            let _ = tx.send(StreamMessage::SetStatus {
                text: format!("Stream bind failed ({bind_addr}): no free port in range"),
            });
            return (bind_addr, rx);
        }
    };

    write_endpoint_file(&actual_addr);

    let _ = tx.send(StreamMessage::SetStatus {
        text: format!("Listening for live MCP/Freefall stream on {actual_addr}"),
    });

    let status_addr = actual_addr.clone();
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let tx_client = tx.clone();
            thread::spawn(move || {
                let reader = BufReader::new(stream);
                for line in reader.lines().map_while(Result::ok) {
                    let trimmed = line.trim();
                    if trimmed.is_empty() {
                        continue;
                    }
                    if let Ok(msg) = serde_json::from_str::<StreamMessage>(trimmed)
                        && tx_client.send(msg).is_err()
                    {
                        break;
                    }
                }
            });
        }
    });

    (status_addr, rx)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::seq_to_dxf::{CoordSpace, LoadedProcedure, SheetKind};
    use std::path::PathBuf;

    #[test]
    fn streams_compiled_seq_sheet_over_tcp_jsonl() {
        let (bound_addr, rx) = spawn_tcp_stream("127.0.0.1:7895".to_string());
        let sample = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("repo root")
            .join("samples")
            .join("jacket-lift.seq.json");
        let loaded = LoadedProcedure::load(&sample, None, false).expect("load sample");
        let sheet = loaded
            .compile_step_sheet("s3", SheetKind::Elevation, CoordSpace::SheetMm, None)
            .expect("compile s3");

        let sent_to = stream_entities_live(
            Some(&bound_addr),
            &sheet.suggested_filename,
            "Live test",
            &sheet.entities,
        )
        .expect("stream entities live");
        assert_eq!(sent_to, bound_addr);

        let mut received_entities = 0_usize;
        let mut saw_reset = false;
        while received_entities < sheet.entities.len() {
            let msg = rx
                .recv_timeout(Duration::from_secs(2))
                .expect("receive streamed JSONL message");
            match msg {
                StreamMessage::Reset { .. } => saw_reset = true,
                StreamMessage::AddBatch { entities } => received_entities += entities.len(),
                StreamMessage::AddEntity { .. } => received_entities += 1,
                _ => {}
            }
        }
        cleanup_endpoint_file(&bound_addr);
        assert!(saw_reset);
        assert_eq!(received_entities, sheet.entities.len());
    }
}
