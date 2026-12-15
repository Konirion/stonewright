// The few Node calls the simulator uses (the game itself never runs in Node, so @types/node isn't installed).
declare module 'node:fs' { export function readFileSync(p: string, enc: 'utf8'): string; export function writeFileSync(p: string, s: string): void }
declare const process: { argv: string[] };
