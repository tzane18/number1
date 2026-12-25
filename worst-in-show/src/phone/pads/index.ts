import type { PadKind } from '../../shared/proto';
import { beat, cut, sling } from './aim';
import { pick, slide, text, toss, wait } from './choose';
import type { DrawPad } from '../../shared/proto';
import { draw as pen } from './draw';
import { dress } from './dress';
import { btn, puff } from './press';
import CUSTOM from 'virtual:pads';
import type { Make } from './types';

/** A pen and a sheet of paper, or a whole wardrobe as well. */
const draw: Make<DrawPad> = (pad, ctx) => (pad.dress ? dress(pad, ctx) : pen(pad, ctx));

/** Every pad the TV can ask for. A pad that only one round needs lives in custom/<kind>.ts and registers itself. */
export const PADS = { wait, draw, btn, puff, sling, pick, throw: toss, slide, beat, cut, text } as unknown as Record<Exclude<PadKind, 'custom'>, Make>;
export { CUSTOM };
