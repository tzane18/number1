# Putting it on the internet

The live game has two parts, both on Cloudflare's free plan and both used by nothing else:

| Part | Name | What it does |
| --- | --- | --- |
| Worker | `worst-in-show` | The relay. One Durable Object (`ShowRoom`) per room code. Rooms forget everything two weeks after they fall silent |
| Pages project | `worstinshow` | The site, <https://worstinshow.pages.dev>. A small `_worker.js` hands `/ws/ABCD` over to the relay and serves files for everything else |

## With wrangler

```bash
npm install && npm run build
npx wrangler deploy --config tools/deploy/wrangler.jsonc           # the relay first: an old TV page works with a new relay, not the other way round
node tools/deploy/pages.mjs keep <folder of the last build>          # optional: files that only the last version had stay online, for TV pages that are still open
node tools/deploy/pages.mjs folder /tmp/wis-site                   # puts the site, _worker.js and _routes.json into one folder
npx wrangler pages deploy /tmp/wis-site --project-name worstinshow --branch main
```

The Pages project needs one binding, once: a Durable Object binding called `ROOMS` that points at the class `ShowRoom` in the Worker `worst-in-show`.

## Rules for the night

* **Do not deploy on the day of the party.** A new version is only picked up by a page that is reloaded, but why risk it.
* **Check** with `node tools/family.mjs --url=https://worstinshow.pages.dev --phones=3 --for=100`, which plays with three real phone pages over the internet, and with `node tools/crowd.mjs --url=https://worstinshow.pages.dev --phones=30 --for=60` for a full room.
* **The daily allowance** of the free plan (100,000 requests, counted from midnight UTC) is shared by everything in the same account. A show of ten minutes with thirty people who never stop tapping needs 12,000 to 15,500 of them, depending on the events, if every message counts as one, which is the most careful way to read the rules (Cloudflare counts twenty incoming messages as one for billing, but does not say so for the free limit).

## Without the internet

`npm run build && npm start` on the laptop. It prints two addresses: one for the TV (open it on the laptop itself) and one for phones on the same Wi-Fi. Nothing in the game needs the outside world.
