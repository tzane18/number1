# Worst in Show

The most prestigious competition for terrible drawings. A party game for 3 to 30 people in one room: one TV, everybody's phone, nothing to install.

You draw yourself, badly, on your phone. Two seconds later your scribble has legs, a name tag and stage fright, and it spends the evening competing on the television against the scribbles of your relatives (or you pick one of sixty characters, if you would rather look good while losing): hanging from balloons, creeping past a sleeping Grandma, running from a bull, dancing slightly out of time. Every show ends with another grand final. Two announcers take it all extremely seriously. Best in Show and Worst in Show are equal honours.

**Play:** open <https://worstinshow.pages.dev/tv> on a laptop that is connected to the TV. Phones point their camera at the code.
**Without a TV:** <https://worstinshow.pages.dev/phones> on one phone, and a link for the others. Everybody has the show on the upper half of their own phone and the buttons below, in the same room or far apart. No picture travels: every phone works out the very same show by itself (`src/stage/tape.ts`).
**Alone:** <https://worstinshow.pages.dev/solo> puts everything on one phone, the show above and the buttons below, with the house creatures as rivals. Nothing leaves the phone: the relay runs inside the page.
**Host it:** <https://worstinshow.pages.dev/host> is one printable page, with rosettes to cut out. The same text is in [docs/HOST_GUIDE.md](docs/HOST_GUIDE.md).

## Run it yourself

```bash
npm install
npm run build
npm start          # prints the address for the TV and for the phones
```

That is also the plan for an evening without internet, or for a party so big that the free server might run out of its daily allowance (see the [host guide](docs/HOST_GUIDE.md)): the laptop is the server, and phones join over the house Wi-Fi.

You need [Node.js](https://nodejs.org) 20 or newer and this folder on the laptop. Do it the day before, because the first line fetches a few packages from the internet. Phones and laptop must be on the same Wi-Fi (not a guest network), and if the laptop asks whether Node may accept connections, say yes.

## Where things are

| Folder | What lives there |
| --- | --- |
| `src/stage` | The TV: the show, the paper theatre (three.js), sound, commentary |
| `src/stage/rounds` | One file per event. A new file here is a new event: nothing else to register |
| `src/stage/acts` | Everything between the events: arriving, opening, makeover, objections, prizes |
| `src/phone` | The phone: one screen, a handful of controls ("pads"), no knowledge of the rules |
| `src/solo` | Everything on one phone: the page that holds the TV and the phone, with the relay running inside it |
| `src/phones` | Several phones without a TV: the same two halves, the invitation, and the line that brings the news for the picture |
| `src/server` | The relay. The same class runs on Cloudflare and on a laptop |
| `src/content` | What the announcers say, `stars`: more than sixty ready made characters, and `wardrobe`: everything they can wear at half time, all of it cut out of coloured paper in code |
| `tools` | Build, robots that play the game, pictures of every moment, load tests |
| `docs` | [Why it is the way it is](docs/DESIGN.md), [research](docs/research.md), [how to build an event](docs/ROUND_GUIDE.md), [the prompts behind the decisions](docs/prompts/README.md), [deploying](docs/DEPLOY.md), [sound credits](docs/audio-credits.md) |

## Watching robots play

```bash
npm run build
node tools/see.mjs --only=derby --bots=10 --out=/tmp/derby        # a sheet of pictures of one event
node tools/family.mjs --phones=3 --for=120 --out=/tmp/family      # real phone pages next to the TV
node tools/solo.mjs --phone="iPhone 13" --out=/tmp/solo           # everything on one phone, played with one thumb
node tools/phones.mjs --phones=3 --for=120 --out=/tmp/phones      # no TV: three phones, and is the show the same on all of them, step by step?
node tools/menu.mjs --out=/tmp/menu                               # the list of games and the settings
node tools/gallery.mjs --out=/tmp/gallery                         # picking a character, two people who want the same one, changing one's mind
node tools/stars.mjs --out=/tmp/stars.png                         # all the ready made characters in one picture
node tools/wardrobe.mjs --out=/tmp/wardrobe.png                   # all the clothes, on several kinds of people
node tools/crowd.mjs --phones=30 --for=100 --speed=3 --chaos      # a full living room over the real relay
node tools/engine.mjs <jsc> 1 200                                 # random scenes on the bare engine of Safari, with and without the way around its flaw
node tools/doubts.mjs dist/web/a/*.js                             # is there anything left that this engine could be wrong about? (every build asks this)
npm test                                                          # the relay, which must never fail on the night, the names, the characters, their clothes, and the way around the flaw
```
