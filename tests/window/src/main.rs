//! The program of the window with lines in the place of the window, for `tests/window.mjs`. It needs no display and no libraries of Tauri.

use std::process::ExitCode;

fn main() -> ExitCode {
  espuki_tauri_window::lines::run()
}
