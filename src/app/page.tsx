"use client";

import Link from "next/link";
import { Icon } from "./app-shell";
import { useInvoiceDraft } from "./invoice-draft";
import { useProductCatalog } from "./use-product-catalog";
import { useLanguage } from "@/lib/i18n";

export default function DashboardPage() {
  const { t } = useLanguage();
  const { products, loading, error, retry } = useProductCatalog();
  const { lines, invoiceNumber } = useInvoiceDraft();

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">{t("dashboard.eyebrow")}</p>
          <h1>{t("nav.dashboard")}</h1>
          <p className="page-subtitle">{t("dashboard.subtitle")}</p>
        </div>
        <div className="heading-actions">
          <Link className="button button-secondary" href="/catalogue">{t("dashboard.viewCatalogue")}</Link>
          <Link className="button button-primary" href="/factures">{t("dashboard.createInvoice")}</Link>
        </div>
      </section>

      <section className="dashboard-summary-grid" aria-label={t("dashboard.summaryLabel")}>
        <article className="dashboard-card">
          <span className="summary-icon"><Icon name="box" /></span>
          <p>{t("dashboard.products")}</p>
          {loading ? (
            <strong role="status">{t("common.loading")}</strong>
          ) : error ? (
            <div>
              <strong>{t("common.unavailable")}</strong>
              <button className="text-button" type="button" onClick={retry}>{t("common.retry")}</button>
            </div>
          ) : (
            <strong>{products.length}</strong>
          )}
          <Link href="/catalogue">{t("dashboard.manageProducts")}</Link>
        </article>

        <article className="dashboard-card">
          <span className="summary-icon"><Icon name="receipt" /></span>
          <p>{t("dashboard.invoiceHistory")}</p>
          <strong>{t("common.unavailable")}</strong>
          <span>{t("dashboard.historyNotAvailable")}</span>
        </article>

        <article className="dashboard-card">
          <span className="summary-icon"><Icon name="home" /></span>
          <p>{t("dashboard.draft")}</p>
          <strong>{lines.length ? t("dashboard.references", { count: lines.length }) : t("common.none")}</strong>
          <span>{lines.length ? invoiceNumber || t("dashboard.preparing") : t("dashboard.startInvoice")}</span>
        </article>
      </section>

      <section className="recent-invoices-card" aria-labelledby="recent-invoices-title">
        <div className="catalog-heading">
          <div>
            <span className="eyebrow">{t("dashboard.activityTracking")}</span>
            <h2 id="recent-invoices-title">{t("dashboard.recentInvoices")}</h2>
          </div>
          <Link className="button button-secondary" href="/factures">{t("dashboard.openInvoices")}</Link>
        </div>
        <div className="recent-invoices-empty">
          <span className="empty-icon"><Icon name="receipt" size={23} /></span>
          <h3>{t("dashboard.noHistory")}</h3>
          <p>{t("dashboard.noHistoryText")}</p>
          <Link href="/factures">{t("dashboard.createInvoice")}</Link>
        </div>
      </section>
    </>
  );
}
