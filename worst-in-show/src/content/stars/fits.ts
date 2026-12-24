import type { Fit } from '../../shared/fit';
import { HATS } from './fits_hat';
import { LIPS } from './fits_lip';
import { NECKS } from './fits_neck';

/** Places that the tailor would not find by themselves, in the coordinates of the character as it is drawn. */
export const FITS: Record<string, Fit> = {};
for (const [id, hat] of Object.entries(HATS)) FITS[id] = { ...FITS[id], hat };
for (const [id, lip] of Object.entries(LIPS)) FITS[id] = { ...FITS[id], lip };
for (const [id, neck] of Object.entries(NECKS)) FITS[id] = { ...FITS[id], neck };
