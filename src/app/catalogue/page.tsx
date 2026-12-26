"use client";

import { useState } from "react";
import type { ProductDto } from "@/lib/api/products";
import { formatDirhams } from "@/lib/invoice";
import { Icon } from "../app-shell";
import ProductDialog from "../product-dialog";
import { useProductCatalog } from "../use-product-catalog";
import { useLanguage } from "@/lib/i18n";

export default function CataloguePage() {
  const { t, language, locale } = useLanguage();
  const {
    products,
    loading,
    error,
    actionError,
    clearActionError,
    retry,
    deleteProduct,
  } = useProductCatalog();
  const [search, setSearch] = useState("");
  const [editingProduct, setEditingProduct] = useState<ProductDto | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deletingProductId, setDeletingProductId] = useState<number | null>(null);
  const [notice, setNotice] = useState("");

  const filteredProducts = products.filter((product) => {
    const query = search.trim().toLocaleLowerCase(language);
    return (
      !query ||
      product.reference.toLocaleLowerCase(language).includes(query) ||
      product.name.toLocaleLowerCase(language).includes(query) ||
      (product.brand ?? "").toLocaleLowerCase(language).includes(query)
    );
  });

  function openNewProductDialog() {
    clearActionError();
    setNotice("");
    setEditingProduct(null);
    setDialogOpen(true);
  }

  function openProductEditor(product: ProductDto) {
    clearActionError();
    setNotice("");
    setEditingProduct(product);
    setDialogOpen(true);
  }

  async function handleDelete(product: ProductDto) {
    if (deletingProductId !== null) return;
    if (!window.confirm(t("catalogue.deleteConfirm", { reference: product.reference }))) return;

    clearActionError();
    setNotice("");
    setDeletingProductId(product.id);
    try {
      await deleteProduct(product);
      setNotice(t("catalogue.deleted", { reference: product.reference }));
    } catch {
      // The catalogue provider exposes the request error without removing the product.
    } finally {
      setDeletingProductId(null);
    }
  }

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">{t("catalogue.eyebrow")}</p>
          <h1>{t("catalogue.title")}</h1>
          <p className="page-subtitle">{t("catalogue.subtitle")}</p>
        </div>
        <button
          className="button button-primary"
          type="button"
          onClick={openNewProductDialog}
          disabled={loading || Boolean(error) || deletingProductId !== null}
        >
          <Icon name="plus" size={17} />
          {t("catalogue.addProduct")}
        </button>
      </section>

      {notice && <p className="notice" role="status">{notice}</p>}
      {actionError && <p className="form-error catalogue-action-error" role="alert">{actionError}</p>}

      <section className="catalogue-card" aria-labelledby="catalogue-list-title" aria-busy={loading}>
        <div className="catalogue-toolbar">
          <div>
            <h2 id="catalogue-list-title">{t("catalogue.savedProducts")}</h2>
            {!loading && !error && <p>{t("catalogue.productCount", { count: products.length })}</p>}
          </div>
          <label className="search-box">
            <Icon name="search" size={17} />
            <span className="sr-only">{t("catalogue.searchLabel")}</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("catalogue.searchPlaceholder")}
            />
          </label>
        </div>

        {loading ? (
          <div className="catalog-empty" role="status" aria-live="polite">
            <Icon name="box" size={21} />
            <p>{t("catalogue.loading")}</p>
            <span>{t("catalogue.loadingText")}</span>
          </div>
        ) : error ? (
          <div className="catalog-empty" role="alert">
            <Icon name="box" size={21} />
            <p>{t("catalogue.loadFailed")}</p>
            <span>{error}</span>
            <button className="button button-secondary" type="button" onClick={retry}>
              {t("common.retry")}
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="catalog-empty">
            <Icon name="box" size={21} />
            <p>{t("catalogue.empty")}</p>
            <span>{t("catalogue.emptyText")}</span>
          </div>
        ) : filteredProducts.length === 0 ? (
          <p className="no-results">{t("catalogue.noResults")}</p>
        ) : (
          <ul className="catalog-list catalogue-full-list">
            {filteredProducts.map((product) => (
              <li key={product.id}>
                <span className="catalog-initial">{product.reference.slice(0, 1).toUpperCase()}</span>
                <span className="catalog-product-name">
                  <strong>{product.reference}</strong>
                  <small>{product.name}{product.brand ? ` · ${product.brand}` : ""}</small>
                </span>
                <span className="catalog-price">{formatDirhams(Number(product.wholesale_price), locale)}</span>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => openProductEditor(product)}
                  disabled={deletingProductId !== null}
                  aria-label={t("catalogue.modifyProduct", { reference: product.reference })}
                  title={t("catalogue.modify")}
                >
                  <Icon name="edit" size={15} />
                </button>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => void handleDelete(product)}
                  disabled={deletingProductId !== null}
                  aria-label={t("catalogue.deleteProduct", { reference: product.reference })}
                  title={deletingProductId === product.id ? t("catalogue.deleting") : t("common.delete")}
                >
                  <Icon name="trash" size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}

        {!loading && !error && (
          <div className="catalog-footnote">
            <span className="status-dot" />
            {t("catalogue.synced")}
          </div>
        )}
      </section>

      {dialogOpen && (
        <ProductDialog
          key={editingProduct?.id ?? "new-product"}
          product={editingProduct ?? undefined}
          onClose={() => setDialogOpen(false)}
          onSaved={(product) => {
            setDialogOpen(false);
            setNotice(editingProduct
              ? t("catalogue.updated", { reference: product.reference })
              : t("catalogue.saved", { reference: product.reference }));
          }}
        />
      )}
    </>
  );
}
