// The drawing engine is plain scripts sharing one scope (engine/*.js, joined into
// dist/engine.js by the build). What the desk uses of it, by name.
/* eslint-disable @typescript-eslint/no-explicit-any */
type EnginePet = any
type EngineRig = any
declare const Live: new (who: string, picture: any, stage: any) => EngineRig
declare const Stage: new (canvas: HTMLCanvasElement, options?: { keep?: boolean }) => any
declare const Glow: new (rig: EngineRig) => any
declare const Pet: new (rig: EngineRig, x?: number) => EnginePet
declare const Board: new (who: string) => any
declare const Backstage: new (source: string) => any
declare const FIELD: { x0: number; y0: number; w: number; h: number }
declare const FLOOR: { w: number; h: number; x: number; y: number }
declare const CREW: Record<number, { K: number; x: number[]; rise: number[] }>
declare const PLACES: Record<string, string[]>
declare const GRAV: number
declare const load: (who: string) => Promise<any>
