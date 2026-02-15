/**
 * Belgian-specific utilities for BTP SaaS
 */

// TVA (VAT) calculation
export function calculateTVA(subtotal: number, tvaRate: number): number {
  return Math.round(subtotal * (tvaRate / 100) * 100) / 100;
}

export function calculateTTC(subtotal: number, tvaRate: number): number {
  return subtotal + calculateTVA(subtotal, tvaRate);
}

export function calculateSubtotalFromTTC(ttc: number, tvaRate: number): number {
  return Math.round((ttc / (1 + tvaRate / 100)) * 100) / 100;
}

// Belgian structured communication for invoices
// Format: +++XXX/XXXX/XXXXX+++
export function generateStructuredCommunication(invoiceNumber: number): string {
  // The format is: 12 digits where last 2 are check digits
  // Base number (10 digits padded)
  const base = invoiceNumber.toString().padStart(10, "0");
  const baseNum = parseInt(base, 10);

  // Check digit: modulo 97, if 0 then 97
  let check = baseNum % 97;
  if (check === 0) check = 97;

  const full = base + check.toString().padStart(2, "0");

  // Format: +++XXX/XXXX/XXXXX+++
  return `+++${full.slice(0, 3)}/${full.slice(3, 7)}/${full.slice(7)}+++`;
}

// Validate Belgian TVA number
export function isValidBelgianTVA(tva: string): boolean {
  // Format: BE0123.456.789 or BE 0123 456 789
  const cleaned = tva.replace(/[\s.]/g, "");
  if (!/^BE\d{10}$/.test(cleaned)) return false;

  // Check digit validation
  const number = parseInt(cleaned.slice(2, 10), 10);
  const check = parseInt(cleaned.slice(10), 10);
  return 97 - (number % 97) === check;
}

// Format Belgian TVA number
export function formatBelgianTVA(tva: string): string {
  const cleaned = tva.replace(/[\s.]/g, "");
  if (cleaned.length !== 12) return tva;
  return `${cleaned.slice(0, 2)}${cleaned.slice(2, 6)}.${cleaned.slice(6, 9)}.${cleaned.slice(9)}`;
}

// Belgian postal code validation (4 digits)
export function isValidBelgianPostalCode(code: string): boolean {
  return /^\d{4}$/.test(code) && parseInt(code, 10) >= 1000 && parseInt(code, 10) <= 9999;
}

// Belgian IBAN validation
export function isValidBelgianIBAN(iban: string): boolean {
  const cleaned = iban.replace(/\s/g, "").toUpperCase();
  return /^BE\d{14}$/.test(cleaned);
}

// Format Belgian IBAN
export function formatBelgianIBAN(iban: string): string {
  const cleaned = iban.replace(/\s/g, "").toUpperCase();
  return cleaned.replace(/(.{4})/g, "$1 ").trim();
}

// Calculate devis/facture totals
export interface LineItem {
  quantity: number;
  unit_price: number;
}

export function calculateLineTotal(item: LineItem): number {
  return Math.round(item.quantity * item.unit_price * 100) / 100;
}

export function calculateDocumentTotals(
  items: LineItem[],
  tvaRate: number,
  discountPercent: number = 0
) {
  const subtotal = items.reduce(
    (sum, item) => sum + calculateLineTotal(item),
    0
  );
  const discountAmount = Math.round(subtotal * (discountPercent / 100) * 100) / 100;
  const subtotalAfterDiscount = subtotal - discountAmount;
  const tvaAmount = calculateTVA(subtotalAfterDiscount, tvaRate);
  const total = subtotalAfterDiscount + tvaAmount;

  return {
    subtotal: Math.round(subtotal * 100) / 100,
    discountAmount: Math.round(discountAmount * 100) / 100,
    subtotalAfterDiscount: Math.round(subtotalAfterDiscount * 100) / 100,
    tvaAmount: Math.round(tvaAmount * 100) / 100,
    total: Math.round(total * 100) / 100,
  };
}
