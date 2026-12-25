# How to build an event for Worst in Show

Read this first, then your event's brief in `docs/EVENTS.md`, then `src/stage/game.ts` (the whole interface), then `src/stage/rounds/sumo.ts` (a finished event to copy the shape of).

## What we are making

A party game for one family in one living room: 3 to 30 people, aged 6 to 90, on Christmas. One TV shows a paper toy theatre. Everybody holds a phone. Early on, everybody drew a creature with a finger ("Draw yourself as an animal"). Those scribbles got googly eyes, noodle limbs, white gloves and coloured shoes, and they are tonight's contestants in the grandest, most badly judged village show on earth. **The contestants are the comedy.** Your event exists to make them suffer beautifully.

Two people commentate: **Sir Reginald** (R), chief judge, a walrus in a top hat, British, deadly serious, treats all of this as the Olympics; and **Dot** (D), his American co-host, warm, delighted, slightly too honest.

Every event crowns a **Best in Show** and a **Worst in Show**, and they are equal honours. The most glorious disaster is worth cheering for as much as the win.

The bar is a top shelf console party game. Not "works". People must laugh out loud, shout at each other, and ask for it again.

## Laws (from the research, not negotiable)

1. **One verb.** A six year old and a great grandmother understand it from the title card in five seconds. No tutorial, no second rule. If you need the word "but", simplify.
2. **Nobody waits, nobody is out.** Every phone has a live job from start to finish. Knocked out players keep the same gesture and get a new, meaner purpose (sumo: fall in the custard, fire cabbages). Never more than ten seconds with nothing to do.
3. **Failure must be funnier than success.** A room full of robots pressing randomly must still be worth watching. Real physics, tumbling, squashing, flailing, dizzy eyes, custard. Hurt bodies, never faces or feelings. No jokes about how somebody looks, their age, money, or their drawing being bad.
4. **Always know who and why.** When something happens to somebody, say or show their name (`g.spot`, `g.world.tag`, commentary). In a big crowd people must be able to find themselves: `g.world.tagAll(g.players)` at the start does this.
5. **Skill you can feel, with luck on top.** About 80 percent skill. The same input is as rich with 3 players as with 30. Change the grouping, the arena, the camera and the character scale, not the rules.
6. **It gets faster and worse.** Every few seconds something escalates. Something surprising happens halfway through anything longer than 30 seconds. Show hazards at least a second before they hurt.
7. **Tension, silence, release.** Big outcomes get a hush, a beat of silence, then the hit. Use `g.hush()`, slow motion (`g.world.slow = 0.35`), camera pushes, then `g.hit(...)`, confetti, `g.play('win')`. Small outcomes get small effects. Save tier 3 for one moment per event.
8. **40 to 75 seconds** from curtain up to `g.finish`, never over 90, at any number of players. With only 3 or 4 players an event can finish too quickly: play best of three, or more goes.
9. **Fair on bad Wi-Fi.** Anything about timing is judged with the timestamp from the phone (`i.t`, `p.heldAt`: already converted to TV milliseconds, corrected for that phone's connection), never by when the message arrived. Wait at least 350 ms after a deadline before you judge it. Presses can arrive up to about 300 ms late. Ties within 50 ms are ties.
10. **Readable from the sofa.** One thing to look at. Text at least 40 design pixels tall (1920 x 1080 design), on solid cards. Nobody has to read during action. Big shapes, clean silhouettes, strong colours. Use the space: contestants should be as big on screen as the number of players allows.

## What you own

You may create or change ONLY:
- `src/stage/rounds/<id>.ts` (your event, `export default` a `Round`)
- `src/phone/pads/custom/<id>.ts` (only if no built in pad does the job; `export default` a `Make`, pad `{ k: 'custom', kind: '<id>', ... }`)
- `src/stage/rounds/_<id>*.ts` (extra files; the underscore keeps them out of the registry)

Files register themselves by existing. **Never edit shared files** (game, world, hud, audio, show, proto, tools...): other people are working in this folder right now. If something shared is broken or missing, work around it in your own file and say so in your report. Never run git commands that change anything (no add, commit, stash, checkout, reset).

## The toolbox (read the source, it is short and commented)

- `g.players`, `p.name`, `p.c` (their shoe colour), `p.body` (heft, stride, grip, drag, round: 0.82 to 1.2 multipliers from the shape they drew. **Use at least one in every event** so shape matters a little), `p.bot`, `g.rng` (never `Math.random` for anything that matters).
- Time: `g.now` (s), `g.ms`, `await g.wait(s)`, `await g.loop((dt, t) => done?)`, `g.during(fn)` for physics in the background, `g.later(s, fn)`. All of it pauses, skips and cleans itself up. Never use setTimeout, setInterval, requestAnimationFrame, performance.now or Date. Never catch the `Skip` error thrown by an awaited g.wait; use try/finally if you must tidy up.
- Phones: `g.pad(p, pad)`, `g.pads(pad or p => pad)`, `g.up(p, {label, sub, note, meter, tone, lock})` to change the pad under their thumb without replacing it, `g.fx(p, {m:'SPLAT!', sub, f:'#colour', v:[60,30,60], s:'hurt', ms})`, `g.rest()` for "Look at the TV!". Pads: `btn` (hold, tap, once), `puff`, `sling`, `pick`, `throw`, `slide`, `beat`, `cut`, `draw`, `text`, `wait`. See `src/shared/proto.ts` and `src/phone/pads/`. Sounds a phone knows: see `src/phone/sound.ts`.
  Do not send `g.up` or `g.fx` to everybody many times a second: at most about 4 updates a second per phone.
- Input state lives on the player: `p.held`, `p.heldAt`, `p.taps` (read and reset), `p.aim`, `p.choice`, `p.done`, `p.slide`, `p.fainted`, `p.last`. Or react at once with `g.onInput = (p, i) => {...}`. Putting a new pad on a phone resets them.
- `await g.gather({ secs, done })` waits with a clock on the TV and never waits for people who wandered off. `g.draw`, `g.choose` build on it.
- Puppets: `const u = g.puppet(p)`; set `u.x, u.y, u.z` (feet), `u.vx, u.vy, u.vz` (only drives the animation), `u.face`, `u.spin`, `u.scale`, `u.mood` (idle run air flail cheer sad dizzy sit dance brace float freeze), `u.ghost`, `u.flash`, `u.punch(±0.3)` squash, `u.jolt(±0.3)` bend, `u.place(x,y,z)` to teleport. About 2.2 units tall at scale 1. They are flat paper facing the camera: keep the camera low (about 15 to 30 degrees down) or they look like cards on a floor. Move puppets only from `g.loop` or `g.during`, never from `world.every`, or the replay fights you.
- `g.world`: `look({x,y,z,lx,ly,lz,fov}, secs)` glide the camera, `chase({...}, k)` follow every frame, `shake`, `punch`, `slow`, `hitstop`, `add(object, x,y,z)`, `prop(doodle, height, x,y,z)` hand drawn paper scenery, `extra(doodle, colour)` a puppet that belongs to nobody (put `REGINALD` and `DOT` from `src/content/cast.ts` in the scene!), `every(fn)` for scenery that moves by itself, `bits.burst(kind, x,y,z, count, opts)`, `bits.confetti()`, `spread(r)` for the shadow area.
- Scenery: `world/kit.ts` (slab, cutShape, disc, hill, poster, sign, fence, bunting, rope, paint, TINT) and `world/sets.ts` (`green`, `theatre`, `marquee`, `crowd`, `judges`). Everything is corrugated cardboard, poster paint and paper. New creatures and props are drawn as doodles with `Pen` from `src/content/sketch.ts` so they match what people drew. Give your event its own place with its own colours: a farm, a kitchen table, a rooftop, a swamp, a cathedral of jelly. Not another green field.
- `g.moment(p)` at the exact instant something awful happens to somebody: if they end up Worst in Show, it is replayed in slow motion, close up, before the prizes. Always call it.
- `g.spot(p)` names somebody and buzzes them. `g.bonus(p, points, why)` for small extras (under 250).
- `g.hud`: `prompt(text, sub, slim)`, `timer(end)`, `await big(text, {secs, c})`, `toast(text, colour)`, `layer` (your own DOM, built with `h()`; sizes as `calc(40 * var(--u))` where `--u` is a design pixel). Prefer things in the world to boxes on top of it. The top right corner belongs to the join code, the top left to the clock, the bottom middle to captions.
- Sound: `g.play(name, {vol, rate, pan, delay})` names in `src/stage/audio/audio.ts`; `g.sound.ladder(i)` rising notes for counting; `g.sound.hurry(1.15)` speeds the music up; `g.sound.dip(0.2)` pulls it down; `g.sound.beat()` where the beat is. Everything that happens needs a sound.
- `g.finish({ order, best, worst })` once, at the end. `order` is best first with ties in the same inner array and must contain **every** player in `g.players` exactly once. `best` and `worst.why` are what appears on the prize cards: under nine words, specific to what they did just now, funny, kind, with numbers when there are numbers ("Flew eleven metres. Backwards."). `worst` goes to the most spectacular disaster, not automatically to last place, and never to the winner.
- `g.botPlay = (p, dt, send) => true` makes robots play properly using `p.bot.skill`, `.nerve`, `.speed` (0 to 1). They must look like real people: some good, some hopeless, all a little random. Families of three play against them, so they matter.

## Small families, return visits, records

- `g.players` is everybody on the stage. `g.people` leaves out the house contestants (robots that fill the stage when only three or four people play). Use `g.players` for layout and physics and for `g.finish`, and `g.people` for votes, turns, captains, who holds the pin, whose drawing is shown and who gets named. A house contestant has nobody in the room to cheer for it.
- `editions: [{ id, name, note }]` on the Round, two or three of them, best first. The first visit of the evening is always the plain one. After that the title card shows the edition's name ("The Foggy Derby") and its note (nine words or fewer), and `g.edition` holds its id. An edition changes **one** thing that you could shout across the room. The thumb, the goal and the words on the phone never change.
- `g.finish({ marks: { of: Map<Player, number>, less?: true, say: n => `${n.toFixed(1)} metres` } })` gives the evening a record to beat, with a name on it, and lets everybody beat their own last go. Only when the event has an honest number.
- Nothing may be the same twice: shuffle where the hazards stand, which gags appear and in which order. If content can run out (shapes, scribbles, prompts), keep a module level `Set` of what has been used tonight and prefer the rest.
- `g.venue` is 0 in the village and grows with every show of the evening (1 county, 2 Nationals, 3 World Finals, 4 the moon).

## Commentary

`lines: { '<id>.title': [...], '<id>.something': [...] }`, spoken with `void g.say('<id>.something', { p }).catch(() => {})`. Lines are recorded by voice actors afterwards.
- 6 to 9 keys, 3 to 5 variants each, 25 to 40 lines in total. At most 10 words each, most about 6. Every line must be able to stand alone and be funny the third time.
- `<id>.title` is spoken over the title card (about three seconds). Do not repeat the rule in it: people are reading that.
- Only R may use `{p}` (a player's name) and `{q}` (a second one), and only at the start or the end of a sentence, because names are recorded separately. D never says names.
- Write numbers as words. Plain letters and simple punctuation only. No dashes used as punctuation anywhere, in lines, code comments, or on screen: use a comma, a colon or a new sentence.
- Speak rarely: one line every 5 seconds or so. Silence after a big moment is funnier. Jokes come from the characters taking it seriously. No puns about Christmas needed.

## Working method

```bash
cd /home/user/number1/worst-in-show
export WIS_ROUNDS=<id> WIS_OUT=/tmp/out-<id>     # your own private build
node tools/build.mjs --dev                                                              # 2 seconds
node tools/see.mjs --only=<id> --bots=10 --for=75 --every=2 --draft --out=$WIS_OUT/pics # plays it with robots, takes pictures
node tools/see.mjs --only=<id> --bots=30 --nopics --speed=5 --for=30 --seed=3 --out=$WIS_OUT/fast   # quick logic check, prints the result
node tools/family.mjs --phones=3 --only=<id> --for=70 --out=$WIS_OUT/fam                # real phone pages with thumbs (slower)
npx tsc --noEmit | grep -E "rounds/_?<id>|custom/<id>"                                  # only your own errors matter
```
`see.mjs` writes `sheet-1.png`... (contact sheets of 16 pictures) and single frames `001.png`...: **look at them with the Read tool, every time**. Use `--every=0.4 --for=20` around the important moment to check motion. Add `--draft` to every run except the last beauty check: no shadows, but almost three times as fast. `--from=45 --for=25` hurries to second 45 of the event without drawing anything and takes pictures from there on: use it for everything that is not at the beginning, it saves you and the others most of the waiting. `--edition=<id>` forces a return visit, `--venue=0..4` moves the evening on. Only a few browsers may run at once on this machine and the others queue, first come first served, so think first, run second, and never start more than one at a time yourself. This machine has no graphics card: the frame rate in tests is low, judge the picture and the timing, not the smoothness.

Work in this order: get it playable end to end with 10 robots; look; fix the camera and the size of things; make the failure funny; escalate; then 3, 4, 20 and 30 players; then a real phone run; then polish set, sound cues, commentary, prize texts. Then look at it once more as a bored teenager and as a confused grandfather, and fix what they would complain about.

Checklist before you report:
- [ ] Runs clean ("clean" printed) at 3, 10 and 30 players, 40 to 75 seconds each, several seeds.
- [ ] `g.finish` always called, order complete, worst is never the winner.
- [ ] Every phone always has a live job; phones say something useful at every moment.
- [ ] Nobody can break it: nobody presses anything at all, everybody holds for ever, somebody disconnects (`p.on` false).
- [ ] The first ten seconds make sense to somebody who did not read the title card.
- [ ] No more than about 450 draw calls and 500 thousand triangles with 30 players (`see.mjs` prints it). Share geometry and materials, merge what never moves, make no new objects every frame.
- [ ] At least one moment that made you laugh. If there is none, it is not finished.

## Later additions to the toolbox

* `g.world.film(object, ...)`: replays show only creatures. Give the important props here (the knife, the parcel, the wave: the outer object, 24 at most) and the replay shows them where they were. Do not teleport anybody within one second before `g.moment`.
* House contestants (`isHouse(p)`) play, but they never win a prize. If one of them comes first the show crowns the best real person with a neutral reason, so write your reasons for the best and worst of `g.people` when you can.
* `g.sound.hasMusic('name')` tells you whether there is a recording. The tracks are in public/audio/bank.json, with their tempo.
* The puff pad can change its small line too: `g.up(p, { sub: 'The judges are looking' })`.
* Test runs: `--draft` for everything but the last beauty check, `--edition=<id>` for a return visit, `--venue=0..4`, and for the final `--traps=goose,jelly,piano --played=derby,cake`.

## Difficulty, length and a helping hand

The host can choose how hard and how long the events are, and anybody can switch on a helping hand on their own phone.

* `g.tough(gentle, normal, brutal)` picks one of three values. Use it in two to five places where difficulty really lives. Gentle: a five year old succeeds more often than not. Brutal: an adult who has played it ten times sweats, but luck never decides.
* `g.span(quick, normal, long)` does the same for the length: about 60 and 160 percent of the normal playing time. Everything that counts along ("2 of 3", "Last one!") has to follow, and nothing from a pool may repeat within one long game.
* `g.kind(p, usual, helped)` is about 30 percent kinder to people with a helping hand. Nobody is told.
* What an event remembers from one time to the next belongs in `g.memo('<id>.<what>', () => ({ ... }))`, as plain data. Then it survives a restart and travels to the other phones.

## In step

Without a TV every phone runs the stage by itself (`src/stage/tape.ts`): the same seed, the same steps of exactly 1/60 second, the same presses at the same step. So whatever can change what happens has to come out the same on every phone.

* Never let these decide a position, a time, a score, a choice, the number of calls to `g.rng`, or how often something waits: `Date`, `performance.now`, `setTimeout`, `requestAnimationFrame`, anything of the sound, the size or shape of the window or the camera, the pixels of a canvas, the width of a text.
* `cut.hull`, `cut.legs`, `cut.arms` and `cut.eyes` are measured from pixels and are for drawing only. `u.w`, `u.h`, `u.tall` and `p.body` are the same everywhere.
* Only await what runs on the show's clock: `g.wait`, `g.loop`, `g.gather`, `g.say`, the functions of the hud, and functions made of those. Never a picture, a font or a file.
* No dice inside a sort (`() => rng.next() - 0.5`): every browser compares in another order. Use `g.rng.shuffle` first.
* Pictures that are painted once and kept use `dice.aside(...)` if they need dice, or the phone that paints them first is one throw ahead. The same goes for noises: a phone without sound never mixes them. Use `chance()` from `src/shared/steady.ts` there, never `Math.random`.
* Big canvases and other things that take long and are only for the eyes belong in `w.paint(...)`, not in `w.every(...)`: a slow phone does several steps between two pictures.
* A press arrives late. `i.t` says when it happened, up to half a second ago.

`node tools/twins.mjs --only=<id>` plays an event twice, once with the sound on and once without, and compares every step, also in another browser and as a special edition (`<id>:<edition>`). `node tools/phones.mjs` does the same with real phones pages.

The build changes every scene that waits a little, because of a flaw in the engine that all browsers on an iPhone use: `tools/twice.mjs` tells the story, and `tools/engine.mjs` shows it on the bare engine. You never have to think of it, unless the build refuses a scene. Then it shows the beginning of the text, and it is one of these, nearly always together with a little function that uses the same thing:

- something made in the head of a loop is changed in its body (make it before the loop)
- a little function stands in the head of a loop
- a case of a `switch` has no braces of its own
- it uses what a `catch` has caught
- something is made with `var`, or a function or a class is given another value later (make it with `let`)
- `super` stands in an arrow function
- the head of a class waits, or a file waits outside of any function

At the end the build looks at the finished program once more (`tools/doubts.mjs`) and stops if there is anything left that the engine could be wrong about. Two shapes are known that show up only there: a class with `#private` fields inside of a waiting function, in everything but the TV page, because old phones get it in another form (make it outside), and a library that waits by itself (let `twiceIn` take that file as well).

## Grand finals

A show ends with one of the finals (`final: true` on the Round), another one every time, and nobody knows which before its card comes down. It is worth about as much as all the events before it together, and it is the last thing a family remembers. So all the laws above count double, and these come on top.

* **60 to 80 seconds** from the curtain to `g.finish` at normal length, about 60 percent of that quick and 150 percent long. Plan everything as shares of one length: `const T = g.span(42, 70, 105)`, and a table of what happens at which share of it.
* **Open big.** The first five seconds are a camera move that makes the room go "ohh": the scale of the thing, the height, the reveal. Then everybody finds themselves (`g.world.tagAll(g.players)`), and off it goes.
* **What is earned early is visible and helps at the end, and still anybody can win in the last ten seconds.** Nobody is really out before the last 20 to 25 seconds. The very end is one moment for everybody at the same time.
* **It ends in its own way.** No final may end like another one. Yours is described in your brief: keep it. The order is always the same: the music stops, a beat of silence, the thing happens, one name. Then two or three seconds of joy, and `g.finish`.
* **Its seat of honour is part of the joke, not a coronation.** The prize giving with podium, crown and family photograph comes right afterwards and must stay the bigger moment.
* **Different light.** Every final has its own time of day and its own colours.

`src/stage/rounds/_final.ts` holds what all of them share. Read it first.

* `nasties(g, from, to)` gives you tonight's traps with their time, spread out, signed ("Goose, by Ruth"). `g.traps` holds between none and six of any kind, five pianos are possible, and a final that is played on its own has none, so the house adds some. **These are the surprises in the middle: do not invent others on top**, apart from what your brief says. Work out for each of the three kinds what it does in your world: one glance must explain it, it must be visible for at least a second before it hurts, and it can hit the sender too.
* `blame(g, n, puppet?)` says whose fault it is, on the TV and on the sender's phone. `rider(g, n.by)` is a small puppet of the sender that rides on the thing.
* `leaders(g)`: the first three of the evening start with a small advantage that everybody can see. 
* `rivals(g)`: only they may win. **A creature of the house must never win while two or more real people play.** It leaves in a funny way before the end, and the end is between real people. With one real person the house plays along as a full rival, and the person has a fair chance.
* `slowed(g, dt)`: slow motion (`g.world.slow`) only slows the picture. Whatever you move yourself needs this.
* `g.world.own`: where there is no television every phone shows the show itself, in a picture about 390 by 220 points small, or fills the screen when it is turned sideways. If your place is wider than about 22 units, let every phone stay with its own contestant: `g.world.own = (u, shot) => ({ x: u.x, y: u.y + 5, z: 24, lx: u.x, ly: u.y + 1.5, lz: 0, fov: 30 })`, and set it to null for the big moments that everybody should see (the opening, the last one). It only moves the lens of that phone. Nothing in your event may ever read it. Try it with `node tools/see.mjs --only=<id> --own --w=780 --h=440 ...`, where the first contestant is "you".
* The three people who may sit in front of a phone: somebody who is six, somebody who is ninety, and somebody who is leading by a lot. All three have a real chance, and all three know at any moment how they are doing.
* `--traps=piano,piano,goose,jelly,piano` in `see.mjs` tests a bad evening, no `--traps` a good one, and `--q='rules=len:-1'` and `len:1`, `lvl:-1`, `lvl:1` the settings.

