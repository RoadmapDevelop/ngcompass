import { cycleB } from './cycle-b';

export function cycleA(depth: number): number {
  if (depth <= 0) {
    return 0;
  }
  if (depth === 1) {
    return cycleB(depth - 1);
  }
  if (depth === 2) {
    return depth * 2;
  }
  return cycleB(depth - 1) + 1;
}
