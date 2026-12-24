// Browsers are heavy on a machine without a graphics card, so tests queue for them: first come, first served.
// A ticket is an empty file named after the time and the process, so a crashed test never blocks the queue.
// WIS_FIRST=1 goes ten minutes ahead in the queue.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { connect, createServer } from 'node:net';

const alive = f => { try { process.kill(Number(f.split('-')[1]), 0); return true; } catch { return false; } };

/** Resolves when it is your turn. `light` is for runs that draw nothing. Returns a function that gives the place back. */
export async function slot({ light = false, say = console.log } = {}) {
  const dir = '/tmp/wis-queue' + (light ? '-light' : ''), places = Number(process.env.WIS_SLOTS || 4); mkdirSync(dir, { recursive: true });
  const me = `${String(Date.now() - (process.env.WIS_FIRST ? 6e5 : 0)).padStart(15, '0')}-${process.pid}`, ticket = join(dir, me); writeFileSync(ticket, '');
  const free = () => rmSync(ticket, { force: true });
  process.on('exit', free); for (const e of ['SIGINT', 'SIGTERM']) process.on(e, () => { free(); process.exit(2); });
  for (let told = false; ;) {
    const ahead = readdirSync(dir).filter(f => f < me && (alive(f) || (rmSync(join(dir, f), { force: true }), false)));
    if (ahead.length < places) return free;
    if (!told) { say(`(waiting for a browser, ${ahead.length - places + 1} ahead)`); told = true; }
    await new Promise(ok => setTimeout(ok, 600));
  }
}

/** A port that nobody is using. Two tests that guess the same number would watch each other's show. */
export const freePort = () => new Promise(ok => { const s = createServer(); s.listen(0, () => { const { port } = s.address(); s.close(() => ok(port)); }); });

/** Waits until the server on this port answers. A fixed pause is too short when the machine is busy. */
export const up = async (port, secs = 30) => {
  for (const t0 = Date.now(); Date.now() - t0 < secs * 1000;) { if (await new Promise(ok => { const c = connect(port, 'localhost', () => { c.destroy(); ok(true); }); c.on('error', () => ok(false)); })) return; await new Promise(ok => setTimeout(ok, 100)); }
  throw new Error(`the server on port ${port} did not start`);
};
