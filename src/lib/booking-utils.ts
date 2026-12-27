export function calculateBookingTotal(hourlyPrice: number, hours: number): number {
  if (!Number.isFinite(hourlyPrice) || hourlyPrice < 0) {
    throw new Error('The turf price is not valid.');
  }
  if (!Number.isInteger(hours) || hours < 1 || hours > 24) {
    throw new Error('Choose a booking duration between 1 and 24 hours.');
  }
  return Math.round(hourlyPrice * hours * 100) / 100;
}

export function formatRupees(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}
