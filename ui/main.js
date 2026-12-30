// The page in the window of the app. It passes the messages of the page to its program (`backend/window.espuki`) and back.
// A browser gets the same page from `backend/browser.espuki` without this file.

import { openPage } from './client.js';
import { invoke, listen, listenToEnd } from './espuki.js';

const root = document.getElementById('page');

// The program ended. Its report is in the terminal, and everything until the last change is on the disk.
function fail(problem) {
  const notice = document.createElement('p');
  notice.setAttribute('role', 'alert');
  notice.textContent = `The app stopped. Close the window and open it again. ${problem.message}`;
  document.body.replaceChildren(notice);
  console.error(problem);
}

// One message after another, in their order.
let last = Promise.resolve();
const page = openPage(root, (message) => {
  last = last.then(() => invoke('page', message)).catch(fail);
});
await listenToEnd(fail);
await listen('page', page.receive);
await invoke('open').catch(fail);
