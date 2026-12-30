//! The app: its window and its program in Espuki (`backend/window.espuki`), which `build.rs` links into this executable. The page is in
//! the folder `ui`. The program asks for the window. It opens none when it only searches, since the app starts itself again for that.

use std::process::ExitCode;

fn main() -> ExitCode {
  espuki_tauri_window::run(tauri::Builder::default(), tauri::generate_context!())
}
