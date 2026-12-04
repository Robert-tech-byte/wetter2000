import { describe, expect, it } from 'vitest';
import { fmt0, fmt1 } from './format';

describe('number format', () => {
  it('uses the typographic minus', () => {
    expect(fmt0(-4.2)).toBe('−4');
    expect(fmt1(-2.34)).toBe('−2,3');
  });
  it('never shows a negative zero', () => {
    expect(fmt0(-0.4)).toBe('0');
    expect(fmt1(-0.04)).toBe('0,0');
    expect(fmt0(0)).toBe('0');
  });
  it('keeps positive values and thousands', () => {
    expect(fmt0(12.6)).toBe('13');
    expect(fmt0(1040.2)).toBe('1.040');
  });
});
