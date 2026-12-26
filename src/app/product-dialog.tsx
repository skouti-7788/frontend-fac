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
import { useLanguage } from "@/lib/i18n";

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
  const { t } = useLanguage();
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
        : getProductErrorMessage(requestError, "save", t));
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
            <span className="eyebrow">{t("dialog.catalogEyebrow")}</span>
            <h2 id="product-dialog-title">
              {isNewInvoiceProduct
                ? t("dialog.notFound")
                : isEditing
                  ? t("dialog.edit")
                  : t("dialog.new")}
            </h2>
            <p>
              {isNewInvoiceProduct
                ? t("dialog.notFoundText")
                : isEditing
                  ? t("dialog.editText")
                  : t("dialog.newText")}
            </p>
          </div>
          <button
            className="icon-button"
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            disabled={isSubmitting}
          >
            <Icon name="close" />
          </button>
        </div>
        <form className="product-form" onSubmit={handleSubmit} aria-busy={isSubmitting}>
          <label>
            {t("dialog.reference")}
            <input
              autoFocus
              required
              maxLength={50}
              value={draft.reference}
              onChange={(event) => setDraft({ ...draft, reference: event.target.value })}
              placeholder={t("dialog.referenceExample")}
            />
          </label>
          <label>
            {t("dialog.name")}
            <input
              required
              maxLength={100}
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              placeholder={t("dialog.nameExample")}
            />
          </label>
          <div className="form-row">
            <label>
              {t("dialog.brand")}
              <input
                maxLength={60}
                value={draft.brand}
                onChange={(event) => setDraft({ ...draft, brand: event.target.value })}
                placeholder={t("dialog.brandExample")}
              />
            </label>
            <label>
              {t("dialog.category")}
              <input
                maxLength={60}
                value={draft.category}
                onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                placeholder={t("dialog.categoryExample")}
              />
            </label>
          </div>
          <label>
            {t("dialog.price")}
            <div className="price-input">
              <input
                required
                inputMode="decimal"
                value={draft.wholesalePrice}
                onChange={(event) => setDraft({ ...draft, wholesalePrice: event.target.value })}
                placeholder={t("dialog.priceExample")}
                aria-label={t("dialog.priceAria")}
              />
              <span>DH</span>
            </div>
          </label>
          <details className="optional-fields">
            <summary>{t("dialog.optionalBarcode")}</summary>
            <div className="form-row optional-row">
              <label>
                {t("dialog.barcode")}
                <input
                  maxLength={100}
                  value={draft.barcode}
                  onChange={(event) => setDraft({ ...draft, barcode: event.target.value })}
                  placeholder={t("dialog.barcode")}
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
              {t("common.cancel")}
            </button>
            <button className="button button-primary" type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? t("dialog.saving")
                : isNewInvoiceProduct
                  ? t("dialog.saveAdd")
                  : isEditing
                    ? t("dialog.saveChanges")
                    : t("dialog.saveProduct")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
