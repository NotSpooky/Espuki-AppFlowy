// The link between the page and the backend, the Espuki program in the folder `backend`. The window
// passes the messages on (`src-tauri/src/main.rs`).

const { core, event } = window.__TAURI__;

// Asks the backend for a command with a value, and gives the value of its answer. It throws an Error
// with the reason when the backend refuses the request or does not run.
export async function invoke(command, value = null) {
  const [kind, content] = await core
    .invoke('espuki', { command, value: JSON.stringify(value) })
    .catch((reason) => {
      throw new Error(reason);
    });
  if (kind === 'refusal') {
    throw new Error(JSON.parse(content));
  }
  return JSON.parse(content);
}

// Calls a function with the value of each event with this name that the backend sends. It gives a
// promise of the function that ends this.
export function listen(name, receive) {
  return event.listen(name, ({ payload }) => receive(JSON.parse(payload)));
}
