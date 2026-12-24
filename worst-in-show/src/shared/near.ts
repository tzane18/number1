/**
 * One phone with everything on it: the show above, the buttons below, and no television anywhere.
 * The page around the two halves (src/solo/main.ts for one person, src/phones/main.ts for several) offers them this.
 * In an ordinary game there is nobody to offer it.
 */
export interface Near {
  /** a line to the other half that behaves like a WebSocket */
  line(url: string): WebSocket;
  /** the show is ready. `unlock` wakes the sound and only works inside a press, `begin` opens the doors */
  enter(show: { unlock(): void; begin(): void; /** this phone makes the noise of the show, or keeps quiet */ noise(on: boolean): void }): void;
  /** somebody types a name, draws or reads a list, and needs the whole screen for it */
  full(on: boolean): void;
  /** the whole screen belongs to the buttons right now, so nobody can see the show */
  covered: boolean;
  /** this browser cannot draw the show at all */
  broken(): void;
  /** a finger came up: phones put the sound to sleep at every opportunity, and this is the moment to wake it */
  touched(): void;
  /** Several people play, each on their own phone. The first phone runs the show (lead), the others show the same one (follow) */
  many?: 'lead' | 'follow';
  /** this phone makes the noise of the show itself. Otherwise somebody in the same room does */
  loud?: boolean;
  /** the name tag of the phone below: `pid` of whoever holds it. Nothing before it has a line */
  me?(): string;
  /** the code of the room, when several people play */
  code?: string;
  /** the phone that runs the show has its room, and these people are in it from last time */
  room?(code: string, who: string[]): void;
  /** a phone that follows can take lines from the leader now */
  mirror?(m: Mirror): void;
  /** it has missed something: everything after thing number `i` of scene `k` */
  ask?(k: number, i: number): void;
  /** what time the show above has, for the buttons of a phone that follows. Null when it has none */
  time?(): number | null;
  /** bring the others in: the code, and a link to send */
  invite?(): void;
  /** switch the noise of the show on or off, on this phone only */
  noise?(on: boolean): void;
  /** the key to the room, for the day when the phone that runs the show is gone */
  trust?(p: Pass): void;
  /** that day has come: what to call when somebody wants to carry on from here, or null when this phone has no key or no line */
  heir?(): (() => void) | null;
  /** this page is older than the one that everybody else gets now, which has this name */
  renew?(to: string): void;
  /** somebody else carries on with the show of this phone, which is a guest from now on */
  resign?(code: string): void;
}
/** What it takes to run a show on several phones: the room, the key to it, and how often it has changed hands. The phone with the highest number is right. */
export interface Pass { code: string; key: string; gen: number }
/** The stage of a phone that follows, as the page around it sees it. */
export interface Mirror {
  /** a line from the leader */ take(line: string): void;
  /** the line to the leader is there, for the first time or again */ back(): void;
  /** what time it is in the show up there, or null when there is none */ time(): number | null;
  /** seconds since the leader was heard */ silent(): number;
  /** a few seconds behind, and running to catch up */ late(): boolean;
}

export const NEAR: Near | null = (() => { try { return window === parent ? null : (parent as unknown as { wisNear?: Near }).wisNear ?? null; } catch { return null; /* framed by a stranger */ } })();
/** one phone, one person, and the house creatures as rivals */
export const ALONE = !!NEAR && !NEAR.many;

/** There is no television to look at when everything is on one phone. */
export const stageWords = (s: string) => (NEAR ? s.replace(/\bLook at the TV\b/g, 'Look at the stage').replace(/\bat the TV\b/g, 'at the stage').replace(/\bDo not trust the TV\b/g, 'Do not trust a word we say').replace(/\bthe (TV|television)\b/g, 'the screen') : s);
