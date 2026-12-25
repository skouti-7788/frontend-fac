"use client";

import { useState } from "react";
import type { ProductDto } from "@/lib/api/products";
import { formatDirhams } from "@/lib/invoice";
import { Icon } from "../app-shell";
import ProductDialog from "../product-dialog";
import { useProductCatalog } from "../use-product-catalog";

export default function CataloguePage() {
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
    const query = search.trim().toLocaleLowerCase("fr");
    return (
      !query ||
      product.reference.toLocaleLowerCase("fr").includes(query) ||
      product.name.toLocaleLowerCase("fr").includes(query) ||
      (product.brand ?? "").toLocaleLowerCase("fr").includes(query)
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
    if (!window.confirm(`Supprimer ${product.reference} du catalogue ?`)) return;

    clearActionError();
    setNotice("");
    setDeletingProductId(product.id);
    try {
      await deleteProduct(product);
      setNotice(`${product.reference} a été supprimé du catalogue.`);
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
          <p className="eyebrow">VOS ARTICLES</p>
          <h1>Catalogue produits</h1>
          <p className="page-subtitle">Gérez les références et les prix de gros associés à votre compte.</p>
        </div>
        <button
          className="button button-primary"
          type="button"
          onClick={openNewProductDialog}
          disabled={loading || Boolean(error) || deletingProductId !== null}
        >
          <Icon name="plus" size={17} />
          Ajouter un produit
        </button>
      </section>

      {notice && <p className="notice" role="status">{notice}</p>}
      {actionError && <p className="form-error catalogue-action-error" role="alert">{actionError}</p>}

      <section className="catalogue-card" aria-labelledby="catalogue-list-title" aria-busy={loading}>
        <div className="catalogue-toolbar">
          <div>
            <h2 id="catalogue-list-title">Produits enregistrés</h2>
            {!loading && !error && <p>{products.length} produit{products.length === 1 ? "" : "s"}</p>}
          </div>
          <label className="search-box">
            <Icon name="search" size={17} />
            <span className="sr-only">Rechercher un produit</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Rechercher un modèle..."
            />
          </label>
        </div>

        {loading ? (
          <div className="catalog-empty" role="status" aria-live="polite">
            <Icon name="box" size={21} />
            <p>Chargement du catalogue…</p>
            <span>Récupération des produits associés à votre compte.</span>
          </div>
        ) : error ? (
          <div className="catalog-empty" role="alert">
            <Icon name="box" size={21} />
            <p>Le catalogue n’a pas pu être chargé</p>
            <span>{error}</span>
            <button className="button button-secondary" type="button" onClick={retry}>
              Réessayer
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="catalog-empty">
            <Icon name="box" size={21} />
            <p>Aucun produit enregistré</p>
            <span>Ajoutez un produit pour le retrouver lors de vos prochaines factures.</span>
          </div>
        ) : filteredProducts.length === 0 ? (
          <p className="no-results">Aucun produit ne correspond à cette recherche.</p>
        ) : (
          <ul className="catalog-list catalogue-full-list">
            {filteredProducts.map((product) => (
              <li key={product.id}>
                <span className="catalog-initial">{product.reference.slice(0, 1).toUpperCase()}</span>
                <span className="catalog-product-name">
                  <strong>{product.reference}</strong>
                  <small>{product.name}{product.brand ? ` · ${product.brand}` : ""}</small>
                </span>
                <span className="catalog-price">{formatDirhams(Number(product.wholesale_price))}</span>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => openProductEditor(product)}
                  disabled={deletingProductId !== null}
                  aria-label={`Modifier ${product.reference}`}
                  title="Modifier"
                >
                  <Icon name="edit" size={15} />
                </button>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => void handleDelete(product)}
                  disabled={deletingProductId !== null}
                  aria-label={`Supprimer ${product.reference}`}
                  title={deletingProductId === product.id ? "Suppression…" : "Supprimer"}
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
            Données du compte synchronisées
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
              ? `${product.reference} a été mis à jour dans le catalogue.`
              : `${product.reference} a été enregistré dans le catalogue.`);
          }}
        />
      )}
    </>
  );
}
