// Writes the emojis of Unicode with their names and their groups for the picker of icons:
//
//   node tools/emojis.mjs <emoji-test.txt of https://unicode.org/Public/emoji/15.0/>
//
// It writes `backend/emoji_names.espuki`. It says which ones have skin tones, when the letter of the tone goes after the
// first one. The components, such as hair without a head, are no emojis of their own.

import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const [path] = process.argv.slice(2);
assert(path, 'Write the path of the file with the emojis.');

// More words for some of them, which people write and the names of Unicode do not have.
const MORE = `
😀 grinning happy smile
😃 smiley happy
😄 smile laugh
😁 grin beam
😆 laughing
😅 sweat relief
🤣 rolling laugh
😂 joy tears laugh
🙂 slight smile
😉 wink
😊 blush smile
😍 heart eyes love
🤩 star struck
😘 kiss
😎 cool sunglasses
🤓 nerd glasses
🤔 thinking
😐 neutral
😴 sleeping
😢 cry sad
😭 sob sad
😡 angry
🤯 mind blown
😱 scream fear
🥳 party celebrate
🤖 robot
👻 ghost
💀 skull
👋 wave hello
👍 thumbs up yes
👎 thumbs down no
👏 clap
🙌 raised hands
🙏 pray thanks
💪 strong muscle
👀 eyes look
🧠 brain
👶 baby
🧑 person
👩 woman
👨 man
👪 family
🧑‍💻 developer computer
🧑‍🎓 student
🧑‍🏫 teacher
🧑‍🍳 cook
🐶 dog
🐱 cat
🐭 mouse
🐰 rabbit
🦊 fox
🐻 bear
🐼 panda
🐨 koala
🦁 lion
🐸 frog
🐵 monkey
🐔 chicken
🐧 penguin
🐦 bird
🦉 owl
🐝 bee
🦋 butterfly
🐢 turtle
🐍 snake
🐙 octopus
🐬 dolphin
🐳 whale
🌵 cactus
🌲 tree
🌴 palm
🌱 seedling plant
🍀 clover luck
🌸 blossom flower
🌹 rose flower
🌻 sunflower
🌍 earth world
🌙 moon
⭐ star favorite
🌟 glowing star
⚡ lightning fast
🔥 fire hot
🌈 rainbow
☀️ sun
☁️ cloud
❄️ snow
🌊 wave sea
🍎 apple
🍌 banana
🍓 strawberry
🍋 lemon
🥑 avocado
🍞 bread
🧀 cheese
🍔 burger
🍕 pizza
🍣 sushi
🍪 cookie
🎂 cake birthday
☕ coffee
🍵 tea
🍺 beer
🍷 wine
⚽ football soccer
🏀 basketball
🎾 tennis
🏆 trophy win
🥇 medal first
🎮 game
🎲 dice
🎨 art paint
🎬 film movie
🎵 music
🎧 headphones
🎸 guitar
🚗 car
🚌 bus
🚲 bicycle
✈️ airplane travel
🚀 rocket launch
⛵ boat
🏠 house home
🏢 office building
🏫 school
🏥 hospital
🏖️ beach
⛰️ mountain
🗺️ map
⌚ watch
📱 phone
💻 laptop computer
⌨️ keyboard
🖥️ screen
📷 camera
💡 idea light bulb
🔋 battery
🔧 wrench tool
🔨 hammer
⚙️ gear settings
🧪 test tube science
🔬 microscope
💊 pill medicine
🔑 key
🔒 lock
📦 box package
✉️ letter mail
📥 inbox
📌 pin
📍 place
📎 clip
✂️ scissors
📝 memo note write
✏️ pencil
📖 book read
📚 books library
📅 calendar date
📈 chart up
📉 chart down
📊 chart bars
📋 clipboard
📁 folder
🗑️ trash
💰 money
💳 card
🛒 cart shop
🎁 gift
🎉 party celebrate
🎈 balloon
❤️ heart love red
🧡 heart orange
💛 heart yellow
💚 heart green
💙 heart blue
💜 heart purple
🖤 heart black
💔 broken heart
✅ check done
☑️ checkbox
❌ cross no
❓ question
❗ exclamation important
⚠️ warning
🚧 construction progress
🔴 red circle
🟠 orange circle
🟡 yellow circle
🟢 green circle
🔵 blue circle
🟣 purple circle
⚫ black circle
⚪ white circle
🏁 finish flag
🚩 flag
🔔 bell
🔍 search
⏰ alarm clock
⏳ hourglass time
♻️ recycle
➡️ arrow right
🔗 link
🇨🇷 costa rica flag
`;

const TONE = '\u{1f3fb}';
const groups = [];
const tones = new Map();
for (const line of (await readFile(path, 'utf8')).split('\n')) {
  const group = /^# group: (.*)$/.exec(line);
  if (group) groups.push({ title: group[1], emojis: [] });
  const found = /^([0-9A-F ]+?) *; fully-qualified +# \S+ E\d+\.\d+ (.*)$/.exec(line);
  if (!found) continue;
  const emoji = found[1].split(' ').map((code) => String.fromCodePoint(Number.parseInt(code, 16))).join('');
  const [name, tone] = found[2].split(': ');
  if (!/skin tone/.test(tone ?? '')) groups.at(-1).emojis.push({ emoji, name: found[2] });
  else if (tone === 'light skin tone') tones.set(name, emoji);
}

const more = new Map(MORE.trim().split('\n').map((line) => { const [emoji, ...words] = line.split(' '); return [emoji, words.join(' ')]; }));
for (const emoji of more.keys()) assert(groups.some(({ emojis }) => emojis.some((each) => each.emoji === emoji)), `${emoji} is not in the file.`);

const toned = (emoji) => { const [first, ...rest] = [...emoji]; return first + TONE + rest.join('').replace(/^\ufe0f/, ''); };
const shown = groups.filter(({ emojis }) => emojis.length > 0);
const lines = shown.map(({ title, emojis }) => {
  const parts = emojis.map(({ emoji, name }) => {
    assert(!/["\\]/.test(name), name);
    const words = [name.toLowerCase(), more.get(emoji)].filter(Boolean).join(' ');
    return `      emoji "${emoji}" called "${name}"${words === name ? '' : ` found by "${words}"`}${tones.get(name) === toned(emoji) ? ' with tones true' : ''}`;
  });
  return `    # ${title}\n    [\n${parts.join(',\n')}\n    ]`;
});
await writeFile(fileURLToPath(new URL('../backend/emoji_names.espuki', import.meta.url)), `# The emojis of Unicode 15.0 with their names, in the order and the groups of https://unicode.org/Public/emoji/15.0/emoji-test.txt
# (© 2022 Unicode, Inc., https://www.unicode.org/license.txt). \`tools/emojis.mjs\` made this file. An emoji has tones when it has
# a skin whose letter goes after the first one.

# The words that find an emoji are in small letters and have its name too.
Struct [$emoji U8String, $title U8String, $words U8String, $hasTones Boolean] → EmojiChoice.

core {
  emoji U8String $emoji called U8String $title (found by U8String $words or title) (with tones Boolean $hasTones or false)
} EmojiChoice {EmojiChoice [$emoji emoji, $title title, $words words, $hasTones hasTones]}.

core {emoji groups} (List of (List of EmojiChoice)) {
  [
${lines.join(',\n')}
  ]
}.
`);
console.log(`${shown.reduce((sum, { emojis }) => sum + emojis.length, 0)} emojis in ${shown.length} groups, ${lines.join('').split(' with tones').length - 1} with skin tones, and ${tones.size} have them`);
