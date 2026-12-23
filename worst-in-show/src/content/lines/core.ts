import type { Lines } from './index';

/** Lines used by the show itself rather than by one round. */
export const CORE: Lines = {
  'show.open': [
    { w: 'R', t: 'Good evening, and welcome to the most prestigious competition in the world.' },
    { w: 'R', t: 'Ladies and gentlemen. Please be seated. The standards tonight could not be lower.' },
  ],
  'show.open2': [
    { w: 'D', t: 'I have seen the contestants, Reginald. I have so many questions.' },
    { w: 'D', t: 'They are all beautiful. In their own way. In a very, very private way.' },
  ],
  'join': [
    { w: 'R', t: '{p}!' }, { w: 'R', t: 'Welcome, {p}!' }, { w: 'R', t: 'It is {p}!' }, { w: 'R', t: 'Good heavens. {p}!' },
  ],
  'draw.go': [{ w: 'R', t: 'Pencils ready. Draw!' }, { w: 'R', t: 'Your time starts now.' }],
  'draw.late': [{ w: 'R', t: 'Pencils down!' }, { w: 'R', t: 'Stop drawing!' }],
};
