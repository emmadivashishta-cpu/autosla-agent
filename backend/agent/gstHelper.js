/**
 * Computes an Indian B2B GST-compliant credit note breakdown (18% GST inclusive, SAC 998314).
 */
export function computeGstCreditBreakdown(totalCreditInr) {
  const total = Math.max(0, Number(Number(totalCreditInr || 0).toFixed(2)));
  if (total === 0) {
    return {
      sacCode: '998314',
      taxableBaseInr: 0,
      cgst9PercentInr: 0,
      sgst9PercentInr: 0,
      totalGst18PercentInr: 0,
      totalCreditInr: 0,
    };
  }

  const taxableBaseInr = Number((total / 1.18).toFixed(2));
  const totalGst18PercentInr = Number((total - taxableBaseInr).toFixed(2));
  const cgst9PercentInr = Number((totalGst18PercentInr / 2).toFixed(2));
  const sgst9PercentInr = Number((totalGst18PercentInr - cgst9PercentInr).toFixed(2));

  return {
    sacCode: '998314',
    taxableBaseInr,
    cgst9PercentInr,
    sgst9PercentInr,
    totalGst18PercentInr,
    totalCreditInr: total,
  };
}
