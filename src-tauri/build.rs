//! Compiles the backend with `espuki build` into the folder `binaries`, where Tauri takes it from
//! (`externalBin` in `tauri.conf.json`), and prepares the window. The variable `ESPUKI` can name
//! another compiler than the `espuki` in the PATH. The backend needs the libraries of `libraries.espuki`.

use std::path::Path;
use std::process::Command;

/// The value of a variable that Cargo sets for build scripts.
fn cargo_variable(name: &str) -> String {
  std::env::var(name).unwrap_or_else(|failure| panic!("Cargo sets {name} for build scripts: {failure}"))
}

fn main() {
  println!("cargo::rerun-if-changed=../backend");
  println!("cargo::rerun-if-changed=../libraries.espuki");
  println!("cargo::rerun-if-env-changed=ESPUKI");
  let target = cargo_variable("TARGET");
  assert_eq!(target, cargo_variable("HOST"), "espuki builds programs only for the system that it runs on");
  let compiler = std::env::var_os("ESPUKI").unwrap_or_else(|| "espuki".into());
  let built = Path::new(&cargo_variable("OUT_DIR")).join("backend");
  let status = Command::new(&compiler)
    .args(["build", "../backend/window.espuki"])
    .arg(&built)
    .status()
    .unwrap_or_else(|failure| panic!("Could not start the compiler {}: {failure}", compiler.display()));
  assert!(
    status.success(),
    "espuki could not build the backend ({status}). A new clone needs `espuki library fetch .` in the folder of the repository first"
  );
  let bundled = format!("binaries/{}-backend-{target}", cargo_variable("CARGO_PKG_NAME"));
  let contents = std::fs::read(&built).expect("espuki wrote the backend");
  // Cargo runs this script again after a change of the file, so it changes only with the backend.
  if std::fs::read(&bundled).ok().as_ref() != Some(&contents) {
    std::fs::create_dir_all("binaries").expect("the folder binaries can be created");
    std::fs::copy(&built, &bundled).expect("the backend can be copied to the folder binaries");
  }
  tauri_build::build();
}
