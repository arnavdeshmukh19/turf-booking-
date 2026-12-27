import { describe, expect, it } from 'vitest';
import { calculateBookingTotal } from '@/lib/booking-utils';

describe('TurfBook booking totals', () => {
  it('calculates the customer total from the stored hourly price and duration', () => {
    expect(calculateBookingTotal(900, 2)).toBe(1800);
  });

  it('rounds a multi-hour total to paise precision', () => {
    expect(calculateBookingTotal(325.335, 3)).toBe(976.01);
  });

  it('rejects invalid prices or booking durations', () => {
    expect(() => calculateBookingTotal(-1, 1)).toThrow('price is not valid');
    expect(() => calculateBookingTotal(800, 0)).toThrow('duration');
  });
});
