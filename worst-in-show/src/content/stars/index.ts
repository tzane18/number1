import type { Doodle } from '../../shared/doodle';
import { COURT } from './court';
import { DAMES } from './dames';
import { FARM } from './farm';
import { FOREST } from './forest';
import { GENTS } from './gents';
import { HEROES } from './heroes';
import { LEGENDS } from './legends';
import { ONE } from './one';
import { PANTRY } from './pantry';
import { cut, type Star } from './paper';
import { SALON } from './salon';
import { SHORE } from './shore';
import { SWEET } from './sweet';
import { WILD } from './wild';

export type { Star };
/** Everybody who can be picked instead of drawing somebody. */
const all = [...ONE, ...FOREST, ...WILD, ...SHORE, ...FARM, ...LEGENDS, ...HEROES, ...COURT, ...PANTRY, ...SALON, ...DAMES, ...GENTS, ...SWEET];
/** A good mixture on the first page, so that everybody sees at once that there is more than animals. */
const ORDER = 'fox lion unicorn shark astronaut penguin dragon pirate mermaid cat racer queen robot agent heroine panda wizard avocado dog trex ballerina hero octopus diva king giraffe flamingo tiger viking fairy quarterback bear scientist frog rocker gran owl knight bee elephant cupcake detective raccoon cactus ghost monkey cowboy pig turtle yeti chef parrot moose alien hedgehog snowman cow rabbit burger rooster gingerbread sheep pineapple'.split(' ');
export const STARS: Star[] = [...all].sort((a, b) => (ORDER.indexOf(a.id) + 1 || 99) - (ORDER.indexOf(b.id) + 1 || 99));

const made = new Map<string, Doodle>();
export function starOf(id: string): Doodle | null { const hit = made.get(id); if (hit) return hit; const s = STARS.find(q => q.id === id); if (!s) return null; const d = cut(s); made.set(id, d); return d; }
