export type Product = {
  reference: string;
  name: string;
  brand: string;
  category: string;
  wholesalePrice: number;
  barcode?: string;
  qrCode?: string;
};

export type InvoiceLine = {
  product: Product;
  quantity: number;
};

export type EntryRequest = {
  quantity: number;
  reference: string;
};

export type ProductDraft = {
  reference: string;
  name: string;
  brand: string;
  category: string;
  wholesalePrice: string;
  barcode: string;
  qrCode: string;
};

export type EntryRequestError =
  | { code: "empty" }
  | { code: "invalid"; line: number };

export function normalizeReference(reference: string): string {
  return reference.trim().toUpperCase();
}

export function parseEntryRequests(
  value: string,
): { requests: EntryRequest[]; error: EntryRequestError | null } {
  const lines = value.split(/\r?\n/).filter((line) => line.trim().length > 0);

  if (lines.length === 0) {
    return { requests: [], error: { code: "empty" } };
  }

  const requests: EntryRequest[] = [];

  for (const [index, line] of lines.entries()) {
    const match = line.trim().match(/^([1-9]\d*)\s+([A-Za-z0-9][A-Za-z0-9._/-]*)$/);
    const quantity = match ? Number(match[1]) : NaN;

    if (!match || !Number.isSafeInteger(quantity)) {
      return {
        requests: [],
        error: { code: "invalid", line: index + 1 },
      };
    }

    requests.push({ quantity, reference: match[2] });
  }

  return { requests, error: null };
}

export function calculateInvoice(lines: InvoiceLine[]): {
  totalQuantity: number;
  totalAmount: number;
} {
  return lines.reduce(
    (totals, line) => ({
      totalQuantity: totals.totalQuantity + line.quantity,
      totalAmount: totals.totalAmount + line.quantity * line.product.wholesalePrice,
    }),
    { totalQuantity: 0, totalAmount: 0 },
  );
}

export function formatDirhams(amount: number, locale = "fr-MA"): string {
  return `${new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)} DH`;
}
