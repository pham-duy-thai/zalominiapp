import { describe, it, expect } from 'vitest';
import { todayKey, dayRange, money, timeText } from '../src/lib/format';
describe('Vietnam patient display', () => {
  it('uses Vietnam date at UTC date boundaries', () => {
    expect(todayKey(new Date('2030-01-01T18:00:00Z'))).toBe('2030-01-02');
  });
  it('maps selected local date to UTC API bounds', () => {
    expect(dayRange('2030-01-02')).toEqual({
      from: '2030-01-01T17:00:00.000Z',
      to: '2030-01-02T17:00:00.000Z',
    });
  });
  it('renders local appointment time and decimal currency', () => {
    expect(timeText('2030-01-01T02:30:00Z')).toBe('09:30');
    expect(money('150000.00')).toContain('150.000');
  });
});
