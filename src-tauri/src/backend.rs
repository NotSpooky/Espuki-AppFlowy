//! The link between the window and the backend, the Espuki program in the folder `backend`, which
//! runs as a process of its own. It uses only the Rust standard library.
//!
//! Each message is a line with three parts and a tab between each two. The window sends the number
//! of a request, its command and its JSON value. The backend writes `answer` or `refusal`, the number
//! of the request and a JSON text, or `event`, the name of the event and a JSON text. The library
//! `backend/tauri.espuki` reads and writes the same lines, so a change here needs one there.

use std::collections::HashMap;
use std::future::poll_fn;
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Child, ChildStdout, Command, Stdio};
use std::sync::mpsc::{Sender, channel};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::task::{Poll, Waker};
use std::time::{Duration, Instant};

/// How long the backend can go on with its work after the window closes.
const STOP_LIMIT: Duration = Duration::from_secs(2);

/// How often the window looks whether the backend ended, once it asked for that.
const STOP_CHECK_INTERVAL: Duration = Duration::from_millis(10);

/// The outcome of a request: the kind of its answer (`answer` or `refusal`) and its JSON text, or why
/// the backend gave none.
pub type Outcome = Result<(String, String), String>;

/// A request that the backend works on: its outcome once it has one, and the task that waits for it.
#[derive(Default)]
struct Pending {
  outcome: Option<Outcome>,
  waker: Option<Waker>,
}

/// The requests of the page.
#[derive(Default)]
struct Requests {
  last_number: u64,
  pending: HashMap<u64, Arc<Mutex<Pending>>>,
  /// Why the backend gives no more answers, once it ended.
  end: Option<String>,
}

/// A backend that runs.
pub struct Backend {
  /// The lines for its standard input, which `None` closes.
  lines: Sender<Option<String>>,
  requests: Arc<Mutex<Requests>>,
  process: Mutex<Child>,
}

/// Takes a lock. A thread that panicked with it does not matter, because no change to the values
/// behind the locks of this module can stop halfway.
fn locked<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
  mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Gives a request its outcome.
fn settle(pending: &Mutex<Pending>, outcome: Outcome) {
  let mut pending = locked(pending);
  pending.outcome = Some(outcome);
  if let Some(waker) = pending.waker.take() {
    waker.wake();
  }
}

/// Reads the messages of the backend until its output ends, and gives the reason of the end.
fn read_messages(output: ChildStdout, requests: &Mutex<Requests>, on_event: impl Fn(&str, &str)) -> String {
  for line in BufReader::new(output).lines() {
    let line = match line {
      Ok(line) => line,
      Err(failure) => return format!("The window could not read the output of the backend: {failure}"),
    };
    let parts: Vec<&str> = line.splitn(3, '\t').collect();
    match parts[..] {
      ["event", name, value] => on_event(name, value),
      [kind @ ("answer" | "refusal"), number, content]
        if let Ok(number) = number.parse()
          && let Some(pending) = locked(requests).pending.remove(&number) =>
      {
        settle(&pending, Ok((kind.to_string(), content.to_string())));
      }
      _ => eprintln!("The backend printed a line that is not a message for the window: {line}"),
    }
  }
  "The backend ended. The terminal that started the app shows its last messages.".to_string()
}

/// Starts the backend `program`. `on_event` gets the name and the JSON text of each event.
pub fn start(program: &Path, on_event: impl Fn(&str, &str) + Send + 'static) -> Result<Backend, String> {
  let mut process = Command::new(program)
    .stdin(Stdio::piped())
    .stdout(Stdio::piped())
    .spawn()
    .map_err(|failure| format!("Could not start the backend {}: {failure}", program.display()))?;
  let mut input = process.stdin.take().expect("the standard input of the backend is a pipe");
  let output = process.stdout.take().expect("the standard output of the backend is a pipe");
  let (lines, unsent_lines) = channel::<Option<String>>();
  std::thread::spawn(move || {
    while let Ok(Some(line)) = unsent_lines.recv() {
      // A write fails once the backend ended, which the thread that reads its output reports.
      if input.write_all(line.as_bytes()).is_err() {
        break;
      }
    }
  });
  let requests = Arc::new(Mutex::new(Requests::default()));
  let reader_requests = Arc::clone(&requests);
  std::thread::spawn(move || {
    let reason = read_messages(output, &reader_requests, on_event);
    let mut requests = locked(&reader_requests);
    for (_, pending) in requests.pending.drain() {
      settle(&pending, Err(reason.clone()));
    }
    requests.end = Some(reason);
  });
  Ok(Backend { lines, requests, process: Mutex::new(process) })
}

/// Sends a request to the backend and waits for its outcome. `value` is a JSON text.
pub async fn request(backend: &Backend, command: &str, value: &str) -> Outcome {
  if [command, value].iter().any(|part| part.contains(['\t', '\n', '\r'])) {
    return Err(format!("The command {command:?} or its JSON text has a tab or a line break."));
  }
  let pending = Arc::new(Mutex::new(Pending::default()));
  {
    let mut requests = locked(&backend.requests);
    if let Some(reason) = &requests.end {
      return Err(reason.clone());
    }
    requests.last_number += 1;
    let number = requests.last_number;
    requests.pending.insert(number, Arc::clone(&pending));
    // The line gets no answer once the backend ended, and the end of its output settles the request.
    let _ = backend.lines.send(Some(format!("{number}\t{command}\t{value}\n")));
  }
  poll_fn(|context| {
    let mut pending = locked(&pending);
    if let Some(outcome) = pending.outcome.take() {
      return Poll::Ready(outcome);
    }
    pending.waker = Some(context.waker().clone());
    Poll::Pending
  })
  .await
}

/// Ends the input of the backend, waits until it finishes its work, and stops it after `STOP_LIMIT`.
pub fn stop(backend: &Backend) -> Result<(), String> {
  // The thread that takes the lines is gone when the backend ended before.
  let _ = backend.lines.send(None);
  let mut process = locked(&backend.process);
  let limit = Instant::now() + STOP_LIMIT;
  let unknown_end = |failure| format!("Could not wait for the end of the backend: {failure}");
  while process.try_wait().map_err(unknown_end)?.is_none() {
    if Instant::now() >= limit {
      process.kill().map_err(|failure| format!("Could not stop the backend: {failure}"))?;
      process.wait().map_err(unknown_end)?;
      return Ok(());
    }
    std::thread::sleep(STOP_CHECK_INTERVAL);
  }
  Ok(())
}
