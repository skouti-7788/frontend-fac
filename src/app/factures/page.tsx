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
} from "@/lib/invoice";
import type { ProductDto } from "@/lib/api/products";

export default function FacturesPage() {
  const {
    products,
    loading: catalogLoading,
    error: catalogError,
    retry,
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
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const pendingRequests = useRef<EntryRequest[]>([]);
  const totals = calculateInvoice(lines);

  const formattedDate = invoiceDate
    ? new Intl.DateTimeFormat("fr-MA", {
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
    setNotice("Les produits ont été ajoutés à la facture.");
  }

  function handleEntrySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (catalogLoading || catalogError) {
      setEntryError("Le catalogue doit être chargé avant d’ajouter des produits.");
      return;
    }

    const result = parseEntryRequests(entryText);
    if (result.error) {
      setEntryError(result.error);
      return;
    }

    setEntryError("");
    setNotice("");
    setEntryText("");
    processEntries(result.requests, products);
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
  }

  function handleProductSaved(product: ProductDto) {
    setDialogOpen(false);

    if (!pendingRequest) {
      setNotice(`${product.reference} a été enregistré dans le catalogue.`);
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
      setNotice(`${product.reference} enregistré et ajouté à la facture.`);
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
    setNotice("Une nouvelle facture est prête.");
    startNewInvoice();
  }

  return (
    <>
      <section className="page-heading no-print">
        <div>
          <p className="eyebrow">VOTRE ACTIVITÉ, EN TOUTE SIMPLICITÉ</p>
          <h1>Factures</h1>
          <p className="page-subtitle">Créez et imprimez une facture de gros.</p>
        </div>
        <div className="heading-actions">
          <button className="button button-secondary" type="button" onClick={handleStartNewInvoice}>
            Nouvelle facture
          </button>
          <button
            className="button button-primary"
            type="button"
            onClick={() => window.print()}
            disabled={lines.length === 0}
          >
            <Icon name="printer" size={17} />
            Imprimer / PDF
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
                <h2 id="entry-title">Ajouter des produits</h2>
                <p>Saisissez une quantité suivie de la référence du modèle.</p>
              </div>
            </div>
            <form className="entry-form" onSubmit={handleEntrySubmit}>
              <label className="sr-only" htmlFor="product-entries">Quantités et références</label>
              <textarea
                id="product-entries"
                rows={2}
                value={entryText}
                onChange={(event) => setEntryText(event.target.value)}
                placeholder={"50 R676\n40 D-15"}
                aria-describedby={entryError ? "entry-error" : "entry-hint"}
              />
              <button
                className="button button-primary entry-button"
                type="submit"
                disabled={catalogLoading || Boolean(catalogError)}
              >
                <Icon name="plus" size={18} />
                Ajouter
              </button>
            </form>
            <div className="entry-footer">
              {entryError ? (
                <p className="form-error" id="entry-error" role="alert">{entryError}</p>
              ) : catalogLoading ? (
                <p id="entry-hint" role="status">Chargement du catalogue du compte…</p>
              ) : catalogError ? (
                <div id="entry-hint" className="entry-error-actions">
                  <p>Le catalogue est indisponible. Réessayez avant de continuer.</p>
                  <button className="text-button" type="button" onClick={retry}>Réessayer</button>
                </div>
              ) : (
                <p id="entry-hint">Une ligne par produit · Exemple : <code>50 R676</code></p>
              )}
              <span>Le prix de gros enregistré sera appliqué.</span>
            </div>
          </section>

          <section className="invoice-card" aria-labelledby="invoice-title">
            <div className="invoice-card-header">
              <div>
                <span className="eyebrow">DOCUMENT DE VENTE</span>
                <h2 id="invoice-title">Détail de la facture</h2>
              </div>
              <span className="invoice-number">{invoiceNumber || "FAC-—"}</span>
            </div>
            <div className="print-header">
              <div className="print-brand">atelier <span>· Vente en gros</span></div>
              <div className="print-meta">
                <span>Facture <strong>{invoiceNumber || "—"}</strong></span>
                <span>Date <strong>{formattedDate}</strong></span>
              </div>
            </div>

            {lines.length === 0 ? (
              <div className="empty-invoice">
                <div className="empty-icon"><Icon name="receipt" size={25} /></div>
                <h3>Votre facture est vide</h3>
                <p>Ajoutez des produits avec leur quantité et leur référence pour commencer.</p>
              </div>
            ) : (
              <div className="table-scroll">
                <table className="invoice-table">
                  <thead>
                    <tr>
                      <th>PRODUIT</th>
                      <th className="align-right">PRIX UNIT.</th>
                      <th className="align-center">QUANTITÉ</th>
                      <th className="align-right">TOTAL</th>
                      <th className="action-column no-print"><span className="sr-only">Actions</span></th>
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
                        <td className="align-right price-cell">{formatDirhams(line.product.wholesalePrice)}</td>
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
                            aria-label={`Quantité pour ${line.product.reference}`}
                          />
                        </td>
                        <td className="align-right total-cell">
                          {formatDirhams(line.quantity * line.product.wholesalePrice)}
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
                            aria-label={`Retirer ${line.product.reference} de la facture`}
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
                <span>Total pièces</span>
                <strong>{totals.totalQuantity}</strong>
              </div>
              <div className="grand-total">
                <span>Total facture</span>
                <strong>{formatDirhams(totals.totalAmount)}</strong>
              </div>
            </div>
          </section>

          <div className="print-only print-bottom">
            <span>Arrêtée la présente facture à la somme de :</span>
            <strong>{formatDirhams(totals.totalAmount)}</strong>
          </div>
        </div>

        <aside className="side-column no-print">
          <section className="summary-card">
            <div className="summary-heading">
              <span className="summary-icon"><Icon name="receipt" size={18} /></span>
              <div>
                <h2>Résumé</h2>
                <p>{formattedDate}</p>
              </div>
            </div>
            <div className="summary-line"><span>Références</span><strong>{lines.length}</strong></div>
            <div className="summary-line"><span>Total pièces</span><strong>{totals.totalQuantity}</strong></div>
            <div className="summary-total">
              <span>Montant total</span>
              <strong>{formatDirhams(totals.totalAmount)}</strong>
            </div>
            <button
              className="button button-primary summary-print"
              type="button"
              onClick={() => window.print()}
              disabled={lines.length === 0}
            >
              <Icon name="printer" size={17} />
              Imprimer la facture
            </button>
            <p className="summary-footnote">Choisissez « Enregistrer au format PDF » dans la fenêtre d’impression.</p>
          </section>
        </aside>
      </div>

      <section className="recent-invoices-card invoice-history-note no-print" aria-labelledby="invoice-history-title">
        <div className="catalog-heading">
          <div>
            <span className="eyebrow">SUIVI DE L’ACTIVITÉ</span>
            <h2 id="invoice-history-title">Historique des factures</h2>
          </div>
        </div>
        <p>L’enregistrement et la consultation des factures ne sont pas encore disponibles. La facture affichée reste un brouillon en mémoire.</p>
      </section>

      {dialogOpen && (
        <ProductDialog
          key={pendingRequest?.reference ?? "invoice-product"}
          initialReference={pendingRequest?.reference ?? ""}
          isNewInvoiceProduct={pendingRequest !== null}
          onClose={closeProductDialog}
          onSaved={handleProductSaved}
        />
      )}
    </>
  );
}
