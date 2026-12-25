import all from 'virtual:rounds';

/** Every event in src/stage/rounds that may come up in the middle of a show. */
export const ROUNDS = all.filter(r => !r.final);
/** The grand finals. A show ends with one of them, and with another one every time. */
export const FINALS = all.filter(r => r.final);
/** The whole drawer, ordinary ones first. */
export const GAMES = [...ROUNDS, ...FINALS];
export const gameOf = (id?: string) => GAMES.find(r => r.id === id) ?? null;

/** Which finals this screen has seen on earlier evenings, the latest one last. */
export function pastFinals(): { l: string[] } { try { return { l: (localStorage.getItem('wis.finals') ?? '').split(',').filter(Boolean).slice(-24) }; } catch { return { l: [] }; /* private window */ } }
export function keepFinals(l: string[]) { try { localStorage.setItem('wis.finals', l.slice(-24).join(',')); } catch { /* private window */ } }
