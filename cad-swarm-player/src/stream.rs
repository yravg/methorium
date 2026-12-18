use std::io::{BufRead, BufReader};
use std::net::TcpListener;
use std::sync::mpsc::{self, Receiver};
use std::thread;

use crate::model::StreamMessage;

/// Spawns a background TCP JSONL listener (e.g. `127.0.0.1:7890`).
/// If the requested port is taken it tries the next few ports instead, and
/// returns the address that was actually bound so the UI can show it.
/// Any MCP bridge, Rust CAD orchestrator, or Freefall script can connect and
/// write one JSON `StreamMessage` per line to animate real CAD entities live.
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
                    if let Ok(msg) = serde_json::from_str::<StreamMessage>(trimmed) {
                        if tx_client.send(msg).is_err() {
                            break;
                        }
                    }
                }
            });
        }
    });

    (status_addr, rx)
}
