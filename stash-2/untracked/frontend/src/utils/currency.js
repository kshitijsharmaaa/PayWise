const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const inrCompactFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

function numericAmount(value) {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

export function formatINR(value) {
  const amount = numericAmount(value);
  return amount === null ? '—' : inrFormatter.format(amount);
}

export function formatINRCompact(value) {
  const amount = numericAmount(value);
  return amount === null ? '—' : inrCompactFormatter.format(amount);
}
