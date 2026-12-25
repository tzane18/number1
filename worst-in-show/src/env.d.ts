declare module '*.css';
declare module '*.svg' { const s: string; export default s; }
declare const __DEV__: boolean;

declare module 'virtual:rounds' { const rounds: import('./stage/game').Round[]; export default rounds; }
declare module 'virtual:pads' { const pads: Record<string, import('./phone/pads/types').Make>; export default pads; }
