//! Compiles the program of the app and links it into the executable, and prepares the window. The variable `ESPUKI` can name another
//! compiler than the `espuki` in the PATH. A new clone needs `espuki library fetch .` in the folder of the repository first.

fn main() {
  espuki_tauri_build::build("../backend/window.espuki");
  tauri_build::build();
}
