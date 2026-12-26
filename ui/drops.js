// Lets a person drop a card or a column at once. A board shows it where it goes, which is right under the pointer, and there it is a
// new element. The browser only takes a drop on that one after the next `dragover`, some time later, so a quick drop went back. An
// answer to `dragenter` says at once that the board takes it (`backend/board_view.espuki`).
export default function draw(element) {
  element.closest('.board').addEventListener('dragenter', (event) => event.preventDefault());
}
