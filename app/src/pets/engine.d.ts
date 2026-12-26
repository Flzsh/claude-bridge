// The drawing engine is plain scripts sharing one scope (engine/*.js, joined into
// dist/engine.js by the build). What the desk uses of it, by name.
/* eslint-disable @typescript-eslint/no-explicit-any */
type EnginePet = any
type EngineRig = any
declare const Live: new (who: string, picture: any, stage: any) => EngineRig
declare const Stage: new (canvas: HTMLCanvasElement, options?: { keep?: boolean }) => any
declare const Glow: new (rig: EngineRig) => any
/** Her picture on up to three glasses: what is behind her, herself, what she works with. */
declare const Glasses: new (rig: EngineRig) => { split(on: boolean): void; show(): void; two: (HTMLCanvasElement | null)[]; used: boolean[]; top: number }
declare const ASIDE: number
declare const Pet: new (rig: EngineRig, x?: number) => EnginePet
declare const Board: new (who: string) => any
declare const Pals: new (ok: (one: any) => boolean) => any
declare const ENDLESS: Record<string, Record<string, unknown>>
declare const Backstage: new (source: string) => any
declare const FIELD: { x0: number; y0: number; w: number; h: number }
declare const FLOOR: { w: number; h: number; x: number; y: number }
declare const CREW: Record<number, { K: number; x: number[]; rise: number[] }>
declare const PLACES: Record<string, string[]>
/** Who builds the next floor of this maker's, and which of her ways: [who, way, her part, of how many]. */
/** Her arms' pieces, made one at a time before a hand leaves its place. */
declare function limbs(rig: any): Generator<void>
declare const planOf: (pet: EnginePet, maker: string, desk?: any) => [string, number, number, number][]
declare const GRAV: number
declare const load: (who: string) => Promise<any>
