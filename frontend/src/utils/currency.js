export function formatINR(amount, { minimumFractionDigits = 0, maximumFractionDigits = 2 } = {}) {
  const num = Number(amount || 0);
  const hasFraction = Math.abs(num % 1) > 0.001;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasFraction ? 2 : minimumFractionDigits,
    maximumFractionDigits,
  }).format(num);
}
