export type GstType = 'intra' | 'inter' | 'zero';

export interface InvoiceLineInput {
  description: string;
  quantity: number;
  rate: number;
  taxPercent?: number;
  amount?: number;
}

export interface InvoiceCalculationResult {
  gstType: GstType;
  items: Array<{
    description: string;
    quantity: number;
    rate: number;
    taxPercent: number;
    amount: number;
  }>;
  subtotal: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  taxAmount: number;
  totalAmount: number;
}

export interface InvoicePaymentEntry {
  id: string;
  amount: number;
  method: string;
  reference: string;
  date: string;
  recordedBy: string;
}

export function normalizeGstType(raw?: string | null): GstType {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'inter' || val === 'igst' || val === 'interstate') return 'inter';
  if (val === 'zero' || val === 'export' || val === 'exempt') return 'zero';
  return 'intra';
}

export function calculateInvoiceGst(
  rawItems: InvoiceLineInput[] | undefined,
  rawGstType?: string | null,
  rawSubtotalFallback = 0
): InvoiceCalculationResult {
  const gstType = normalizeGstType(rawGstType);

  const items = Array.isArray(rawItems) && rawItems.length > 0
    ? rawItems.map(it => {
        const quantity = Math.max(0, Number(it.quantity) || 0);
        const rate = Math.max(0, Number(it.rate) || 0);
        const amount = Math.round(quantity * rate * 100) / 100;
        const taxPercent = gstType === 'zero' ? 0 : (typeof it.taxPercent === 'number' ? it.taxPercent : 18);
        return {
          description: String(it.description || 'Enterprise Services'),
          quantity,
          rate,
          taxPercent,
          amount
        };
      })
    : [
        {
          description: 'Enterprise Consulting & Technology Services',
          quantity: 1,
          rate: Math.max(0, Math.round(Number(rawSubtotalFallback) * 100) / 100),
          taxPercent: gstType === 'zero' ? 0 : 18,
          amount: Math.max(0, Math.round(Number(rawSubtotalFallback) * 100) / 100)
        }
      ];

  const subtotal = Math.round(items.reduce((acc, it) => acc + it.amount, 0) * 100) / 100;
  let taxAmount = 0;

  if (gstType !== 'zero') {
    taxAmount = Math.round(
      items.reduce((acc, it) => acc + (it.amount * (it.taxPercent ?? 18)) / 100, 0) * 100
    ) / 100;
  }

  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  if (gstType === 'intra') {
    cgstAmount = Math.round((taxAmount / 2) * 100) / 100;
    sgstAmount = Math.round((taxAmount - cgstAmount) * 100) / 100;
  } else if (gstType === 'inter') {
    igstAmount = taxAmount;
  }

  const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;

  return {
    gstType,
    items,
    subtotal,
    cgstAmount,
    sgstAmount,
    igstAmount,
    taxAmount,
    totalAmount
  };
}
