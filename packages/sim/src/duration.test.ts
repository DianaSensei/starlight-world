import { describe, expect, it } from 'vitest';
import { fmtMinutes, fmtMinutesShort } from './duration';

describe('durations', () => {
  it('reads as whole seconds, minutes and hours', () => {
    expect(fmtMinutes(0.060000000000000005)).toBe('4 giây'); // 3.6 s rounds up
    expect(fmtMinutes(0.05)).toBe('3 giây');
    expect(fmtMinutes(0)).toBe('1 giây');
    expect(fmtMinutes(4)).toBe('4 phút');
    expect(fmtMinutes(2.5)).toBe('2 phút 30 giây');
    expect(fmtMinutes(14.2)).toBe('15 phút');
    expect(fmtMinutes(65)).toBe('1 giờ 5 phút');
    expect(fmtMinutes(120)).toBe('2 giờ');
  });
  it('has a short form', () => {
    expect(fmtMinutesShort(0.2)).toBe('12s');
    expect(fmtMinutesShort(2.5)).toBe("2'30");
    expect(fmtMinutesShort(45)).toBe("45'");
    expect(fmtMinutesShort(65)).toBe('1h05');
  });
});
