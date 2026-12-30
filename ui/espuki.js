// The link between the page and the program of the app, which is in the folder `backend`. The window passes the requests on
// (`espuki-tauri-window`).

const { core, event } = window.__TAURI__;

// Asks the program for a command with a value, and gives the value of its answer. It throws an Error with the reason when the program
// refuses the request or ended.
export function invoke(command, value = null) {
  return core.invoke('espuki', { command, value: JSON.stringify(value) }).catch((reason) => {
    throw new Error(reason);
  });
}

// Calls a function with the value of each event with this name that the program sends. It gives a promise of the function that ends this.
export function listen(name, receive) {
  return event.listen(name, ({ payload }) => receive(payload));
}

// Calls a function with an Error once the program ended while the window is open, such as after a failure.
export function listenToEnd(receive) {
  return listen('espuki-ended', (reason) => receive(new Error(reason)));
}
