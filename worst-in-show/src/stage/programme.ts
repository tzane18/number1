import all from 'virtual:rounds';

/** Every event in src/stage/rounds, except the finale which always comes last. */
export const FINALE = all.find(r => r.id === 'climb')!;
export const ROUNDS = all.filter(r => r !== FINALE);
