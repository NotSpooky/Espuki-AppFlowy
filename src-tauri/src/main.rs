//! The window of the app. It starts the backend, passes the requests of the page to it, and sends its
//! events to the page (`backend.rs`). The page is in the folder `ui`.

mod backend;

use tauri::{Emitter, Manager, RunEvent, State};

use backend::{Backend, Outcome};

/// The backend, next to the executable of the app. Tauri copies it there (`externalBin` in
/// `tauri.conf.json`).
const BACKEND_NAME: &str = concat!(env!("CARGO_PKG_NAME"), "-backend");

/// A request of the page to the backend (`invoke` in `ui/espuki.js`).
#[tauri::command]
async fn espuki(backend: State<'_, Backend>, command: String, value: String) -> Outcome {
  backend::request(&backend, &command, &value).await
}

fn main() {
  tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![espuki])
    .setup(|app| {
      let handle = app.handle().clone();
      let program = std::env::current_exe()?.with_file_name(BACKEND_NAME);
      app.manage(backend::start(&program, move |name, value| {
        if let Err(failure) = handle.emit(name, value) {
          eprintln!("Could not send the event {name} to the page: {failure}");
        }
      })?);
      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("the app starts")
    .run(|handle, event| {
      if let RunEvent::Exit = event
        && let Err(failure) = backend::stop(&handle.state::<Backend>())
      {
        eprintln!("{failure}");
      }
    });
}
