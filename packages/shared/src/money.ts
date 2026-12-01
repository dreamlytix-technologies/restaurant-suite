// All money is stored and computed in integer minor units (paise) to avoid float drift.

export interface PricedLine {
  unitPrice: number; // minor units, includes add-ons
  quantity: number;
}

export type Discount = { type: 'percent'; value: number } | { type: 'amount'; value: number };

export interface Totals {
  subtotal: number;
  discount: number;
  taxableAmount: number;
  tax: number;
  total: number;
}

/**
 * subtotal → discount → tax on the discounted amount → total.
 * taxRateBps: basis points (500 = 5%).
 */
export function computeTotals(lines: PricedLine[], taxRateBps: number, discount?: Discount | null): Totals {
  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  let discountAmount = 0;
  if (discount) {
    discountAmount =
      discount.type === 'percent'
        ? Math.round((subtotal * Math.min(Math.max(discount.value, 0), 100)) / 100)
        : Math.round(discount.value);
    discountAmount = Math.min(Math.max(discountAmount, 0), subtotal);
  }
  const taxableAmount = subtotal - discountAmount;
  const tax = Math.round((taxableAmount * taxRateBps) / 10_000);
  return { subtotal, discount: discountAmount, taxableAmount, tax, total: taxableAmount + tax };
}

export function formatMoney(minor: number, currency = 'INR', locale = 'en-IN'): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(minor / 100);
}
