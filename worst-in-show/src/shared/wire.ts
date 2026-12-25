/**
 * The wire format between phones, the relay and the TV ("stage").
 *
 * The relay is deliberately dumb: it never parses game payloads, it only routes them.
 * Frames are short text strings whose first character says what they are.
 *
 *   phone -> relay   any text                    forwarded to the stage as  P<slot>|<text>
 *   stage -> relay   T<slot,slot|*>|<text>       forwarded to those phones as <text>
 *   stage -> relay   M|<text>                    forwarded to every mirror screen as <text>
 *   stage -> relay   S|<text>                    saved, handed back to the stage if it reloads
 *   relay -> stage   W<json> J<json> L<slot> P<slot>|<text>
 *   relay -> phone   W<json> H0 H1, and anything the stage addressed to it
 *   anyone           "ping" is answered with "pong" without waking the room
 */

export const MAX_SLOTS = 48;
export const MAX_PHONE_FRAME = 400_000;
export const MAX_STAGE_FRAME = 2_000_000;

/** Letters that cannot be misheard across a noisy room and cannot spell anything rude. */
export const CODE_ALPHABET = 'BCDFGHJKMPQRTVWXY';
export const CODE_LENGTH = 4;
export const CODE_RE = /^[A-Z]{4}$/;

export const CLOSE = {
  NO_ROOM: 4004,
  TAKEN: 4009,
  REPLACED: 4010,
  FULL: 4013,
  BAD: 4000,
} as const;

export interface JoinInfo {
  slot: number;
  pid: string;
  /** true when this phone was already known to the room and came back */
  back: boolean;
}

export interface StageWelcome {
  code: string;
  phones: { slot: number; pid: string }[];
  /** last snapshot saved by the stage, if any */
  save: string | null;
}

export interface PhoneWelcome {
  code: string;
  slot: number;
  /** is the TV connected right now */
  stage: boolean;
}

export type Role = 'stage' | 'phone' | 'mirror';

export function cleanCode(raw: string): string {
  return (raw || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);
}

export function randomCode(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)];
  return s;
}

export function randomId(): string {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  let s = '';
  for (const b of a) s += (b % 36).toString(36);
  return s;
}
