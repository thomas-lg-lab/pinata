/** How many 60 Hz frames went by since the last one, so motion keeps its speed at any refresh rate. */
export function frameStep(now: number, last: number): number {
  return last ? Math.min((now - last) / (1000 / 60), 4) : 1
}
