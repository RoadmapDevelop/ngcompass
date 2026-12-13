import { cycleA } from './cycle-a';

export function cycleB(depth: number): number {
  if (depth <= 0) {
    return 1;
  }
  return cycleA(depth - 1);
}
