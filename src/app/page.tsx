"use client";

import Link from "next/link";
import { Icon } from "./app-shell";
import { useInvoiceDraft } from "./invoice-draft";
import { useProductCatalog } from "./use-product-catalog";

export default function DashboardPage() {
  const { products, loading, error, retry } = useProductCatalog();
  const { lines, invoiceNumber } = useInvoiceDraft();

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">VOTRE ACTIVITÉ, EN TOUTE SIMPLICITÉ</p>
          <h1>Dashboard</h1>
          <p className="page-subtitle">Retrouvez les raccourcis et les informations disponibles de votre activité.</p>
        </div>
        <div className="heading-actions">
          <Link className="button button-secondary" href="/catalogue">Voir le catalogue</Link>
          <Link className="button button-primary" href="/factures">Créer une facture</Link>
        </div>
      </section>

      <section className="dashboard-summary-grid" aria-label="Résumé de l’activité">
        <article className="dashboard-card">
          <span className="summary-icon"><Icon name="box" /></span>
          <p>Produits au catalogue</p>
          {loading ? (
            <strong role="status">Chargement…</strong>
          ) : error ? (
            <div>
              <strong>Indisponible</strong>
              <button className="text-button" type="button" onClick={retry}>Réessayer</button>
            </div>
          ) : (
            <strong>{products.length}</strong>
          )}
          <Link href="/catalogue">Gérer les produits</Link>
        </article>

        <article className="dashboard-card">
          <span className="summary-icon"><Icon name="receipt" /></span>
          <p>Historique des factures</p>
          <strong>Non disponible</strong>
          <span>Les factures ne sont pas encore enregistrées dans l’application.</span>
        </article>

        <article className="dashboard-card">
          <span className="summary-icon"><Icon name="home" /></span>
          <p>Brouillon en cours</p>
          <strong>{lines.length ? `${lines.length} référence${lines.length > 1 ? "s" : ""}` : "Aucun"}</strong>
          <span>{lines.length ? invoiceNumber || "Préparation en cours" : "Commencez une nouvelle facture."}</span>
        </article>
      </section>

      <section className="recent-invoices-card" aria-labelledby="recent-invoices-title">
        <div className="catalog-heading">
          <div>
            <span className="eyebrow">SUIVI DE L’ACTIVITÉ</span>
            <h2 id="recent-invoices-title">Factures récentes</h2>
          </div>
          <Link className="button button-secondary" href="/factures">Ouvrir les factures</Link>
        </div>
        <div className="recent-invoices-empty">
          <span className="empty-icon"><Icon name="receipt" size={23} /></span>
          <h3>Aucun historique disponible</h3>
          <p>L’enregistrement et l’historique des factures ne sont pas encore disponibles.</p>
          <Link href="/factures">Créer une facture</Link>
        </div>
      </section>
    </>
  );
}
