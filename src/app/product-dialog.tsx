"use client";

import { useState, type FormEvent } from "react";
import type { ProductDto } from "@/lib/api/products";
import type { ProductDraft } from "@/lib/invoice";
import {
  getProductErrorMessage,
  ProductValidationError,
  useProductCatalog,
} from "./use-product-catalog";
import { Icon } from "./app-shell";

function emptyProductDraft(reference = ""): ProductDraft {
  return {
    reference,
    name: "",
    brand: "",
    category: "",
    wholesalePrice: "",
    barcode: "",
    qrCode: "",
  };
}

function draftFromProduct(product: ProductDto): ProductDraft {
  return {
    reference: product.reference,
    name: product.name,
    brand: product.brand ?? "",
    category: product.category ?? "",
    wholesalePrice: product.wholesale_price,
    barcode: product.barcode ?? "",
    qrCode: "",
  };
}

export default function ProductDialog({
  product,
  initialReference = "",
  isNewInvoiceProduct = false,
  onClose,
  onSaved,
}: {
  product?: ProductDto;
  initialReference?: string;
  isNewInvoiceProduct?: boolean;
  onClose: () => void;
  onSaved: (product: ProductDto) => void;
}) {
  const { saveProduct } = useProductCatalog();
  const [draft, setDraft] = useState<ProductDraft>(() =>
    product ? draftFromProduct(product) : emptyProductDraft(initialReference),
  );
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isEditing = product !== undefined;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    setError("");

    try {
      const savedProduct = await saveProduct(draft, product?.id ?? null);
      onSaved(savedProduct);
    } catch (requestError) {
      setError(requestError instanceof ProductValidationError
        ? requestError.message
        : getProductErrorMessage(requestError, "save"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="dialog-backdrop"
      onMouseDown={(event) => {
        if (!isSubmitting && event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="product-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-dialog-title"
      >
        <div className="dialog-heading">
          <div>
            <span className="eyebrow">Catalogue produit</span>
            <h2 id="product-dialog-title">
              {isNewInvoiceProduct
                ? "Produit introuvable"
                : isEditing
                  ? "Modifier le produit"
                  : "Nouveau produit"}
            </h2>
            <p>
              {isNewInvoiceProduct
                ? "Enregistrez ses informations et son prix de gros pour l’ajouter à la facture."
                : isEditing
                  ? "Mettez à jour les informations enregistrées dans votre catalogue."
                  : "Enregistrez un produit pour le retrouver lors de vos prochaines factures."}
            </p>
          </div>
          <button
            className="icon-button"
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            disabled={isSubmitting}
          >
            <Icon name="close" />
          </button>
        </div>
        <form className="product-form" onSubmit={handleSubmit} aria-busy={isSubmitting}>
          <label>
            Référence / modèle
            <input
              autoFocus
              required
              maxLength={50}
              value={draft.reference}
              onChange={(event) => setDraft({ ...draft, reference: event.target.value })}
              placeholder="Ex. R676"
            />
          </label>
          <label>
            Nom du produit
            <input
              required
              maxLength={100}
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              placeholder="Ex. Batterie smartphone"
            />
          </label>
          <div className="form-row">
            <label>
              Marque
              <input
                maxLength={60}
                value={draft.brand}
                onChange={(event) => setDraft({ ...draft, brand: event.target.value })}
                placeholder="Ex. Samsung"
              />
            </label>
            <label>
              Catégorie
              <input
                maxLength={60}
                value={draft.category}
                onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                placeholder="Ex. Batterie"
              />
            </label>
          </div>
          <label>
            Prix de gros (DH)
            <div className="price-input">
              <input
                required
                inputMode="decimal"
                value={draft.wholesalePrice}
                onChange={(event) => setDraft({ ...draft, wholesalePrice: event.target.value })}
                placeholder="0,00"
                aria-label="Prix de gros en dirhams"
              />
              <span>DH</span>
            </div>
          </label>
          <details className="optional-fields">
            <summary>Code-barres optionnel</summary>
            <div className="form-row optional-row">
              <label>
                Code-barres
                <input
                  maxLength={100}
                  value={draft.barcode}
                  onChange={(event) => setDraft({ ...draft, barcode: event.target.value })}
                  placeholder="Code-barres"
                />
              </label>
            </div>
          </details>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button
              className="button button-secondary"
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Annuler
            </button>
            <button className="button button-primary" type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? "Enregistrement…"
                : isNewInvoiceProduct
                  ? "Enregistrer et ajouter"
                  : isEditing
                    ? "Enregistrer les modifications"
                    : "Enregistrer le produit"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
