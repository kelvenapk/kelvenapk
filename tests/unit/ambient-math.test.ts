import { describe, expect, it } from 'vitest';

import { calculateDpr, calculatePointBudget, mix, smooth } from '../../src/scripts/ambient-math';

describe('ambient math', () => {
  it('clamps and eases transitions', () => {
    expect(smooth(-1)).toBe(0);
    expect(smooth(0)).toBe(0);
    expect(smooth(0.5)).toBe(0.5);
    expect(smooth(1)).toBe(1);
    expect(smooth(2)).toBe(1);
  });

  it('interpolates values', () => {
    expect(mix(10, 20, 0)).toBe(10);
    expect(mix(10, 20, 0.25)).toBe(12.5);
    expect(mix(10, 20, 1)).toBe(20);
  });

  it('scales point budgets by renderer, viewport and quality', () => {
    expect(calculatePointBudget(375, true, 1)).toBe(10_500);
    expect(calculatePointBudget(1_440, true, 0.5)).toBe(11_500);
    expect(calculatePointBudget(375, false, 1)).toBe(2_200);
    expect(calculatePointBudget(1_440, false, 0.5)).toBe(2_150);
  });

  it('caps device pixel ratio using renderer and pixel budgets', () => {
    expect(calculateDpr(390, 844, 3, true, 1)).toBe(1.5);
    expect(calculateDpr(390, 844, 3, false, 1)).toBe(1.15);
    expect(calculateDpr(4_000, 3_000, 2, true, 1)).toBeCloseTo(Math.sqrt(1_900_000 / 12_000_000));
    expect(calculateDpr(1_000, 1_000, 0, true, 0.25)).toBe(0.5);
  });
});
