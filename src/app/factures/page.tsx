"use client";

import { useRef, useState, type FormEvent } from "react";
import { Icon } from "../app-shell";
import { useInvoiceDraft } from "../invoice-draft";
import ProductDialog from "../product-dialog";
import { toInvoiceProduct, useProductCatalog } from "../use-product-catalog";
import {
  calculateInvoice,
  formatDirhams,
  normalizeReference,
  parseEntryRequests,
  type EntryRequest,
  type Product,
  type ProductDraft,
} from "@/lib/invoice";
import type { ProductDto } from "@/lib/api/products";
import { createProductService } from "@/lib/api/products";
import { ApiError } from "@/lib/api/client";
import { useLanguage } from "@/lib/i18n";
import { useAuth } from "../providers";
import BarcodeScanner from "../barcode-scanner";

export default function FacturesPage() {
  const { t, locale } = useLanguage();
  const { authenticatedRequest } = useAuth();
  const {
    products,
    loading: catalogLoading,
    error: catalogError,
    retry,
    saveProduct,
  } = useProductCatalog();
  const {
    lines,
    setLines,
    entryText,
    setEntryText,
    entryError,
    setEntryError,
    invoiceDate,
    invoiceNumber,
    startNewInvoice,
  } = useInvoiceDraft();
  const [pendingRequest, setPendingRequest] = useState<EntryRequest | null>(null);
  const [pendingBarcode, setPendingBarcode] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [unknownBarcode, setUnknownBarcode] = useState("");
  const [unknownDialogOpen, setUnknownDialogOpen] = useState(false);
  const [selectedLinkProductId, setSelectedLinkProductId] = useState("");
  const [linkingBarcode, setLinkingBarcode] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const pendingRequests = useRef<EntryRequest[]>([]);
  const totals = calculateInvoice(lines);

  const formattedDate = invoiceDate
    ? new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(invoiceDate)
    : "—";

  function addInvoiceLine(product: Product, quantity: number) {
    setLines((currentLines) => {
      const existingLine = currentLines.find(
        (line) =>
          normalizeReference(line.product.reference) === normalizeReference(product.reference),
      );

      if (!existingLine) return [...currentLines, { product, quantity }];

      return currentLines.map((line) =>
        normalizeReference(line.product.reference) === normalizeReference(product.reference)
          ? { ...line, quantity: line.quantity + quantity }
          : line,
      );
    });
  }

  function processEntries(requests: EntryRequest[], currentProducts: ProductDto[]) {
    for (const [index, request] of requests.entries()) {
      const product = currentProducts.find(
        (item) =>
          normalizeReference(item.reference) === normalizeReference(request.reference),
      );

      if (!product) {
        pendingRequests.current = requests.slice(index);
        setPendingRequest(request);
        setDialogOpen(true);
        return;
      }

      addInvoiceLine(toInvoiceProduct(product), request.quantity);
    }

    pendingRequests.current = [];
    setEntryText("");
    setNotice(t("invoice.addedNotice"));
  }

  function handleEntrySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (catalogLoading || catalogError) {
      setEntryError(t("invoice.catalogLoadRequired"));
      return;
    }

    const result = parseEntryRequests(entryText);
    if (result.error) {
      setEntryError(
        result.error.code === "empty"
          ? t("invoice.entryEmpty")
          : t("invoice.entryInvalid", { line: result.error.line }),
      );
      return;
    }

    setEntryError("");
    setNotice("");
    setEntryText("");
    processEntries(result.requests, products);
  }

  async function handleBarcodeDetected(barcode: string) {
    setScannerOpen(false);
    setNotice("");
    setEntryError("");

    if (catalogLoading || catalogError) {
      setEntryError(t("invoice.catalogLoadRequired"));
      return;
    }

    try {
      const productService = createProductService(authenticatedRequest);
      const product = await productService.getProductByBarcode(barcode);
      addInvoiceLine(toInvoiceProduct(product), 1);
      setNotice(t("invoice.scannedAdded", { reference: product.reference }));
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 404) {
        setUnknownBarcode(barcode);
        setSelectedLinkProductId("");
        setUnknownDialogOpen(true);
        return;
      }

      setEntryError(
        requestError instanceof ApiError && requestError.status === 422
          ? t("scanner.invalidBarcode")
          : t("scanner.lookupFailed"),
      );
    }
  }

  function openScanner() {
    if (catalogLoading || catalogError) {
      setEntryError(t("invoice.catalogLoadRequired"));
      return;
    }
    setEntryError("");
    setNotice("");
    setScannerOpen(true);
  }

  async function handleLinkBarcode() {
    if (linkingBarcode || !selectedLinkProductId) return;

    const product = products.find(
      (item) => item.id === Number(selectedLinkProductId),
    );
    if (!product) return;

    const draft: ProductDraft = {
      reference: product.reference,
      name: product.name,
      brand: product.brand ?? "",
      category: product.category ?? "",
      wholesalePrice: product.wholesale_price,
      barcode: unknownBarcode,
      qrCode: "",
    };

    setLinkingBarcode(true);
    setEntryError("");
    try {
      const updatedProduct = await saveProduct(draft, product.id);
      setUnknownDialogOpen(false);
      setUnknownBarcode("");
      addInvoiceLine(toInvoiceProduct(updatedProduct), 1);
      setNotice(t("invoice.barcodeLinked", { reference: updatedProduct.reference }));
    } catch (requestError) {
      setEntryError(
        requestError instanceof Error
          ? requestError.message
          : t("scanner.linkFailed"),
      );
    } finally {
      setLinkingBarcode(false);
    }
  }

  function openCreateForBarcode() {
    setUnknownDialogOpen(false);
    setPendingRequest(null);
    setPendingBarcode(unknownBarcode);
    setDialogOpen(true);
  }

  function closeProductDialog() {
    if (pendingRequests.current.length > 0) {
      setEntryText(
        pendingRequests.current
          .map((request) => `${request.quantity} ${request.reference}`)
          .join("\n"),
      );
      pendingRequests.current = [];
    }
    setDialogOpen(false);
    setPendingRequest(null);
    setPendingBarcode("");
    setUnknownBarcode("");
  }

  function handleProductSaved(product: ProductDto) {
    setDialogOpen(false);

    if (pendingBarcode) {
      addInvoiceLine(toInvoiceProduct(product), 1);
      setPendingBarcode("");
      setUnknownBarcode("");
      setNotice(t("invoice.savedAddedNotice", { reference: product.reference }));
      return;
    }

    if (!pendingRequest) {
      setNotice(t("invoice.savedNotice", { reference: product.reference }));
      return;
    }

    addInvoiceLine(toInvoiceProduct(product), pendingRequest.quantity);
    const remainingRequests = pendingRequests.current.slice(1);
    pendingRequests.current = [];
    setPendingRequest(null);

    if (remainingRequests.length > 0) {
      processEntries(remainingRequests, [...products, product]);
    } else {
      setEntryText("");
      setNotice(t("invoice.savedAddedNotice", { reference: product.reference }));
    }
  }

  function updateQuantity(reference: string, quantity: number) {
    if (!Number.isSafeInteger(quantity) || quantity < 1) return;
    setLines((currentLines) =>
      currentLines.map((line) =>
        normalizeReference(line.product.reference) === normalizeReference(reference)
          ? { ...line, quantity }
          : line,
      ),
    );
  }

  function handleStartNewInvoice() {
    pendingRequests.current = [];
    setPendingRequest(null);
    setDialogOpen(false);
    setNotice(t("invoice.newReady"));
    startNewInvoice();
  }

  return (
    <>
      <section className="page-heading no-print">
        <div>
          <p className="eyebrow">{t("dashboard.eyebrow")}</p>
          <h1>{t("invoice.title")}</h1>
          <p className="page-subtitle">{t("invoice.subtitle")}</p>
        </div>
        <div className="heading-actions">
          <button className="button button-secondary" type="button" onClick={handleStartNewInvoice}>
            {t("invoice.new")}
          </button>
          <button
            className="button button-primary"
            type="button"
            onClick={() => window.print()}
            disabled={lines.length === 0}
          >
            <Icon name="printer" size={17} />
            {t("invoice.printPdf")}
          </button>
        </div>
      </section>

      {notice && <p className="notice no-print" role="status">{notice}</p>}

      <div className="dashboard-grid">
        <div className="main-column">
          <section className="entry-card no-print" aria-labelledby="entry-title">
            <div className="section-heading">
              <div className="step-number">01</div>
              <div>
                <h2 id="entry-title">{t("invoice.addProducts")}</h2>
                <p>{t("invoice.addHint")}</p>
              </div>
            </div>
            <form className="entry-form" onSubmit={handleEntrySubmit}>
              <label className="sr-only" htmlFor="product-entries">{t("invoice.entryLabel")}</label>
              <textarea
                id="product-entries"
                rows={2}
                value={entryText}
                onChange={(event) => setEntryText(event.target.value)}
                placeholder={"50 R676\n40 D-15"}
                aria-describedby={entryError ? "entry-error" : "entry-hint"}
              />
              <button
                className="button button-secondary entry-scanner-button"
                type="button"
                onClick={openScanner}
                disabled={catalogLoading || Boolean(catalogError)}
              >
                <Icon name="camera" size={18} />
                {t("invoice.scan")}
              </button>
              <button
                className="button button-primary entry-button"
                type="submit"
                disabled={catalogLoading || Boolean(catalogError)}
              >
                <Icon name="plus" size={18} />
                {t("invoice.add")}
              </button>
            </form>
            <div className="entry-footer">
              {entryError ? (
                <p className="form-error" id="entry-error" role="alert">{entryError}</p>
              ) : catalogLoading ? (
                <p id="entry-hint" role="status">{t("invoice.catalogLoading")}</p>
              ) : catalogError ? (
                <div id="entry-hint" className="entry-error-actions">
                  <p>{t("invoice.catalogUnavailable")}</p>
                  <button className="text-button" type="button" onClick={retry}>{t("common.retry")}</button>
                </div>
              ) : (
                <p id="entry-hint">{t("invoice.entryExample")} <code>50 R676</code></p>
              )}
              <span>{t("invoice.priceApplied")}</span>
            </div>
          </section>

          <section className="invoice-card" aria-labelledby="invoice-title">
            <div className="invoice-card-header">
              <div>
                <span className="eyebrow">{t("invoice.document")}</span>
                <h2 id="invoice-title">{t("invoice.detail")}</h2>
              </div>
              <span className="invoice-number">{invoiceNumber || "FAC-—"}</span>
            </div>
            <div className="print-header">
              <div className="print-brand">atelier <span>· {t("invoice.wholesaleSale")}</span></div>
              <div className="print-meta">
                <span>{t("invoice.invoice")} <strong>{invoiceNumber || "—"}</strong></span>
                <span>{t("invoice.date")} <strong>{formattedDate}</strong></span>
              </div>
            </div>

            {lines.length === 0 ? (
              <div className="empty-invoice">
                <div className="empty-icon"><Icon name="receipt" size={25} /></div>
                <h3>{t("invoice.empty")}</h3>
                <p>{t("invoice.emptyText")}</p>
              </div>
            ) : (
              <div className="table-scroll">
                <table className="invoice-table">
                  <thead>
                    <tr>
                      <th>{t("invoice.product")}</th>
                      <th className="align-right">{t("invoice.unitPrice")}</th>
                      <th className="align-center">{t("invoice.quantity")}</th>
                      <th className="align-right">{t("invoice.total")}</th>
                      <th className="action-column no-print"><span className="sr-only">{t("invoice.actions")}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line) => (
                      <tr key={normalizeReference(line.product.reference)}>
                        <td>
                          <div className="product-cell">
                            <span className="product-initial">{line.product.reference.slice(0, 1).toUpperCase()}</span>
                            <span>
                              <strong>{line.product.name}</strong>
                              <small>{line.product.reference} <span>·</span> {line.product.brand}</small>
                            </span>
                          </div>
                        </td>
                        <td className="align-right price-cell">{formatDirhams(line.product.wholesalePrice, locale)}</td>
                        <td className="align-center">
                          <input
                            className="quantity-input"
                            type="number"
                            min={1}
                            step={1}
                            value={line.quantity}
                            onChange={(event) =>
                              updateQuantity(line.product.reference, event.currentTarget.valueAsNumber)
                            }
                            aria-label={t("invoice.quantityFor", { reference: line.product.reference })}
                          />
                        </td>
                        <td className="align-right total-cell">
                          {formatDirhams(line.quantity * line.product.wholesalePrice, locale)}
                        </td>
                        <td className="action-column no-print">
                          <button
                            className="icon-button remove-button"
                            type="button"
                            onClick={() => setLines((current) => current.filter(
                              (item) =>
                                normalizeReference(item.product.reference) !==
                                normalizeReference(line.product.reference),
                            ))}
                            aria-label={t("invoice.remove", { reference: line.product.reference })}
                          >
                            <Icon name="trash" size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="invoice-footer">
              <div className="total-pieces">
                <span>{t("invoice.totalPieces")}</span>
                <strong>{totals.totalQuantity}</strong>
              </div>
              <div className="grand-total">
                <span>{t("invoice.invoiceTotal")}</span>
                <strong>{formatDirhams(totals.totalAmount, locale)}</strong>
              </div>
            </div>
          </section>

          <div className="print-only print-bottom">
            <span>{t("invoice.sumText")}</span>
            <strong>{formatDirhams(totals.totalAmount, locale)}</strong>
          </div>
        </div>

        <aside className="side-column no-print">
          <section className="summary-card">
            <div className="summary-heading">
              <span className="summary-icon"><Icon name="receipt" size={18} /></span>
              <div>
                <h2>{t("invoice.summary")}</h2>
                <p>{formattedDate}</p>
              </div>
            </div>
            <div className="summary-line"><span>{t("invoice.references")}</span><strong>{lines.length}</strong></div>
            <div className="summary-line"><span>{t("invoice.totalPieces")}</span><strong>{totals.totalQuantity}</strong></div>
            <div className="summary-total">
              <span>{t("invoice.totalAmount")}</span>
              <strong>{formatDirhams(totals.totalAmount, locale)}</strong>
            </div>
            <button
              className="button button-primary summary-print"
              type="button"
              onClick={() => window.print()}
              disabled={lines.length === 0}
            >
              <Icon name="printer" size={17} />
              {t("invoice.printInvoice")}
            </button>
            <p className="summary-footnote">{t("invoice.printHint")}</p>
          </section>
        </aside>
      </div>

      <section className="recent-invoices-card invoice-history-note no-print" aria-labelledby="invoice-history-title">
        <div className="catalog-heading">
          <div>
            <span className="eyebrow">{t("dashboard.activityTracking")}</span>
            <h2 id="invoice-history-title">{t("invoice.history")}</h2>
          </div>
        </div>
        <p>{t("invoice.historyText")}</p>
      </section>

      {dialogOpen && (
        <ProductDialog
          key={pendingRequest?.reference ?? "invoice-product"}
          initialReference={pendingRequest?.reference ?? ""}
          initialBarcode={pendingBarcode}
          isNewInvoiceProduct={pendingRequest !== null || pendingBarcode !== ""}
          onClose={closeProductDialog}
          onSaved={handleProductSaved}
        />
      )}

      {unknownDialogOpen && (
        <div className="dialog-backdrop">
          <section
            className="barcode-link-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="barcode-link-title"
          >
            <div className="dialog-heading">
              <div>
                <span className="eyebrow">{t("scanner.unknownEyebrow")}</span>
                <h2 id="barcode-link-title">{t("scanner.unknownTitle")}</h2>
                <p>{t("scanner.unknownText", { barcode: unknownBarcode })}</p>
              </div>
              <button
                className="icon-button"
                type="button"
                onClick={() => {
                  setUnknownDialogOpen(false);
                  setUnknownBarcode("");
                }}
                aria-label={t("common.close")}
              >
                <Icon name="close" />
              </button>
            </div>

            <div className="barcode-link-actions">
              <label>
                {t("scanner.selectProduct")}
                <select
                  value={selectedLinkProductId}
                  onChange={(event) => setSelectedLinkProductId(event.target.value)}
                  disabled={linkingBarcode}
                >
                  <option value="">—</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.reference} · {product.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="button button-primary"
                type="button"
                onClick={() => void handleLinkBarcode()}
                disabled={!selectedLinkProductId || linkingBarcode}
              >
                {linkingBarcode ? t("scanner.linking") : t("scanner.link")}
              </button>
            </div>

            <div className="barcode-link-create">
              <p>{t("scanner.orCreate")}</p>
              <button
                className="button button-secondary"
                type="button"
                onClick={openCreateForBarcode}
              >
                <Icon name="plus" size={17} />
                {t("scanner.createProduct")}
              </button>
            </div>
          </section>
        </div>
      )}

      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(barcode) => void handleBarcodeDetected(barcode)}
      />
    </>
  );
}
