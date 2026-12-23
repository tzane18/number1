import type { PadKind } from '../../shared/proto';
import { beat, cut, sling } from './aim';
import { pick, slide, text, toss, wait } from './choose';
import { draw } from './draw';
import { btn, puff } from './press';
import CUSTOM from 'virtual:pads';
import type { Make } from './types';

/** Every pad the TV can ask for. A pad that only one round needs lives in custom/<kind>.ts and registers itself. */
export const PADS = { wait, draw, btn, puff, sling, pick, throw: toss, slide, beat, cut, text } as unknown as Record<Exclude<PadKind, 'custom'>, Make>;
export { CUSTOM };
