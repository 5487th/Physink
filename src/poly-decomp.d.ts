declare module 'poly-decomp' {
  export function makeCCW(points: number[][]): boolean
  export function removeCollinearPoints(points: number[][], threshold?: number): number
  export function quickDecomp(points: number[][]): number[][][]
}
