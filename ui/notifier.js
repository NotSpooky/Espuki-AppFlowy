// Messages of the system for the reminders that come (`SystemMessages` in `backend/page_view.espuki`). The browser shows them when
// the person allowed it, and a press on one goes to its page. Otherwise the program shows them, with a program of the desktop.
// While the person has the page in front of them, its own message is enough.
// @contract system-messages

export default function draw(element, first, send) {
  // The keys of the ones that this page took care of, since the program can say them again before it hears about it.
  const done = new Set();
  let wasOn = first.isOn;

  function show({ key, title, text }) {
    const message = new Notification(title, { body: text, tag: JSON.stringify(key) });
    message.addEventListener('click', () => {
      message.close();
      globalThis.focus();
      send({ opened: key });
    });
  }

  function update({ isOn = false, messages = [] }) {
    // The browser only asks the person right after a press, such as the one that turned the messages on.
    if (isOn && !wasOn && globalThis.Notification?.permission === 'default') Notification.requestPermission();
    wasOn = isOn;
    const news = messages.filter(({ key }) => !done.has(JSON.stringify(key)));
    if (news.length === 0) return;
    for (const { key } of news) done.add(JSON.stringify(key));
    let left = [];
    if (!document.hasFocus()) {
      if (globalThis.Notification?.permission === 'granted') for (const message of news) show(message);
      else left = news.map(({ key }) => key);
    }
    send({ told: { left } });
  }

  update(first);
  return { update };
}
