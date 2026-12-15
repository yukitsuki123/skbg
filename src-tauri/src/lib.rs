//! Ground Station native side: READ-ONLY serial receiver.
//! There is intentionally no command that writes to the serial port.

use std::io::{BufReader, ErrorKind, BufRead};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Default)]
struct LinkState {
    stop: Mutex<Option<Arc<AtomicBool>>>,
}

#[derive(serde::Serialize)]
struct PortInfo {
    name: String,
    kind: String,
}

#[tauri::command]
fn list_ports() -> Vec<PortInfo> {
    serialport::available_ports()
        .unwrap_or_default()
        .into_iter()
        .map(|p| PortInfo {
            name: p.port_name,
            kind: match p.port_type {
                serialport::SerialPortType::UsbPort(u) => u.product.unwrap_or_else(|| "USB serial".into()),
                serialport::SerialPortType::BluetoothPort => "Bluetooth".into(),
                _ => "Serial port".into(),
            },
        })
        .collect()
}

fn stop_current(state: &LinkState) {
    if let Some(flag) = state.stop.lock().unwrap().take() {
        flag.store(true, Ordering::Relaxed);
    }
}

#[tauri::command]
fn connect(app: AppHandle, state: State<'_, LinkState>, port: String, baud: u32) -> Result<(), String> {
    stop_current(&state);
    // let a previous reader thread release the port
    std::thread::sleep(Duration::from_millis(250));

    let sp = serialport::new(&port, baud)
        .timeout(Duration::from_millis(150))
        .open()
        .map_err(|e| format!("Cannot open {port}: {e}"))?;

    let stop = Arc::new(AtomicBool::new(false));
    *state.stop.lock().unwrap() = Some(stop.clone());

    std::thread::spawn(move || {
        let mut reader = BufReader::new(sp);
        let mut buf: Vec<u8> = Vec::with_capacity(256);
        while !stop.load(Ordering::Relaxed) {
            match reader.read_until(b'\n', &mut buf) {
                Ok(0) => std::thread::sleep(Duration::from_millis(20)),
                Ok(_) => {
                    if buf.last() == Some(&b'\n') {
                        let line = String::from_utf8_lossy(&buf).trim().to_string();
                        buf.clear();
                        if !line.is_empty() {
                            let _ = app.emit("serial-line", line);
                        }
                    }
                    if buf.len() > 4096 {
                        buf.clear(); // runaway garbage, drop it
                    }
                }
                Err(e) if e.kind() == ErrorKind::TimedOut => {} // partial data stays in buf
                Err(e) => {
                    let _ = app.emit("serial-error", e.to_string());
                    break;
                }
            }
        }
    });
    Ok(())
}

#[tauri::command]
fn disconnect(state: State<'_, LinkState>) {
    stop_current(&state);
}

/// Saves a text file to Documents/RocketGS and returns the full path.
#[tauri::command]
fn save_text(app: AppHandle, filename: String, content: String) -> Result<String, String> {
    let dir = app
        .path()
        .document_dir()
        .map_err(|e| e.to_string())?
        .join("RocketGS");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let safe: String = filename
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '.' || c == '-' || c == '_' { c } else { '_' })
        .collect();
    let path = dir.join(safe);
    std::fs::write(&path, content).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

pub fn run() {
    tauri::Builder::default()
        .manage(LinkState::default())
        .invoke_handler(tauri::generate_handler![list_ports, connect, disconnect, save_text])
        .run(tauri::generate_context!())
        .expect("error while running Rocket Ground Station");
}
