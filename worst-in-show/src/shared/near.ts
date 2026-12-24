/**
 * One phone with everything on it: the show above, the buttons below, and no television anywhere.
 * The page around the two halves (src/solo/main.ts for one person, src/phones/main.ts for several) offers them this.
 * In an ordinary game there is nobody to offer it.
 */
export interface Near {
  /** a line to the other half that behaves like a WebSocket */
  line(url: string): WebSocket;
  /** the show is ready. `unlock` wakes the sound and only works inside a press, `begin` opens the doors */
  enter(show: { unlock(): void; begin(): void }): void;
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
  /** the code of the room, when several people play */
  code?: string;
}

export const NEAR: Near | null = (() => { try { return window === parent ? null : (parent as unknown as { wisNear?: Near }).wisNear ?? null; } catch { return null; /* framed by a stranger */ } })();
/** one phone, one person, and the house creatures as rivals */
export const ALONE = !!NEAR && !NEAR.many;

/** There is no television to look at when everything is on one phone. */
export const stageWords = (s: string) => (NEAR ? s.replace(/\bLook at the TV\b/g, 'Look at the stage').replace(/\bat the TV\b/g, 'at the stage').replace(/\bDo not trust the TV\b/g, 'Do not trust a word we say').replace(/\bthe (TV|television)\b/g, 'the screen') : s);
