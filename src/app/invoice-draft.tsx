"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import type { InvoiceLine } from "@/lib/invoice";

type InvoiceDraftContextValue = {
  lines: InvoiceLine[];
  setLines: Dispatch<SetStateAction<InvoiceLine[]>>;
  entryText: string;
  setEntryText: Dispatch<SetStateAction<string>>;
  entryError: string;
  setEntryError: Dispatch<SetStateAction<string>>;
  invoiceDate: Date | null;
  invoiceNumber: string;
  startNewInvoice: () => void;
};

const InvoiceDraftContext = createContext<InvoiceDraftContextValue | null>(null);

function createInvoiceNumber(date: Date): string {
  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("");

  return `FAC-${datePart}-${globalThis.crypto.randomUUID().slice(0, 6).toUpperCase()}`;
}

export function InvoiceDraftProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [entryText, setEntryText] = useState("");
  const [entryError, setEntryError] = useState("");
  const [invoiceDate, setInvoiceDate] = useState<Date | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState("");

  useEffect(() => {
    let cancelled = false;

    queueMicrotask(() => {
      if (cancelled) return;
      const now = new Date();
      setInvoiceDate(now);
      setInvoiceNumber(createInvoiceNumber(now));
    });

    return () => {
      cancelled = true;
    };
  }, []);

  function startNewInvoice() {
    setLines([]);
    setEntryText("");
    setEntryError("");
    const now = new Date();
    setInvoiceDate(now);
    setInvoiceNumber(createInvoiceNumber(now));
  }

  return (
    <InvoiceDraftContext.Provider
      value={{
        lines,
        setLines,
        entryText,
        setEntryText,
        entryError,
        setEntryError,
        invoiceDate,
        invoiceNumber,
        startNewInvoice,
      }}
    >
      {children}
    </InvoiceDraftContext.Provider>
  );
}

export function useInvoiceDraft(): InvoiceDraftContextValue {
  const context = useContext(InvoiceDraftContext);

  if (context === null) {
    throw new Error("useInvoiceDraft must be used inside InvoiceDraftProvider.");
  }

  return context;
}
