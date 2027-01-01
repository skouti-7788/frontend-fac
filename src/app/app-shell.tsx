"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { LanguageSelector, useLanguage } from "@/lib/i18n";
import { useProductCatalog } from "./use-product-catalog";
import PwaInstallButton from "./pwa-install";

type IconName = "home" | "receipt" | "box" | "plus" | "printer" | "trash" | "search" | "close" | "edit" | "camera";

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const shared = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  if (name === "home") {
    return <svg {...shared}><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" /></svg>;
  }
  if (name === "plus") {
    return <svg {...shared}><path d="M12 5v14M5 12h14" /></svg>;
  }
  if (name === "printer") {
    return <svg {...shared}><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><path d="M6 14h12v7H6zM18 12h.01" /></svg>;
  }
  if (name === "trash") {
    return <svg {...shared}><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6" /></svg>;
  }
  if (name === "box") {
    return <svg {...shared}><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 8 9 5 9-5M3 8v9l9 5 9-5V8M12 13v9" /></svg>;
  }
  if (name === "search") {
    return <svg {...shared}><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>;
  }
  if (name === "close") {
    return <svg {...shared}><path d="m18 6-12 12M6 6l12 12" /></svg>;
  }
  if (name === "edit") {
    return <svg {...shared}><path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z" /></svg>;
  }
  if (name === "camera") {
    return <svg {...shared}><path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9H2V9a2 2 0 0 1 2-2Z" /><circle cx="12" cy="13" r="3" /></svg>;
  }
  return <svg {...shared}><path d="M5 3h11l4 4v14H5z" /><path d="M8 3v6h8V3M8 21v-7h8v7M8 12h.01" /></svg>;
}

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const { products, loading, error } = useProductCatalog();
  const currentPath = pathname === "/" ? pathname : pathname.replace(/\/+$/, "");
  const activeLabel = currentPath === "/factures"
    ? t("nav.invoices")
    : currentPath === "/catalogue"
      ? t("nav.catalogue")
      : currentPath === "/"
        ? t("nav.dashboard")
        : t("common.application");

  const links = [
    { href: "/", label: t("nav.dashboard"), icon: "home" as const },
    { href: "/factures", label: t("nav.invoices"), icon: "receipt" as const },
    { href: "/catalogue", label: t("nav.catalogue"), icon: "box" as const, count: true },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar no-print">
        <Link className="brand" href="/" aria-label={t("nav.home")}>
          <span className="brand-mark"><Icon name="box" size={21} /></span>
          <span>
            <strong>atelier</strong>
            <small>{t("nav.wholesaleManagement")}</small>
          </span>
        </Link>
        <div className="sidebar-label">{t("nav.workspace")}</div>
        <nav className="main-nav" aria-label={t("nav.primary")}>
          {links.map((link) => {
            const isActive = currentPath === link.href;

            return (
              <Link
                key={link.href}
                className={`nav-link${isActive ? " nav-link-active" : ""}`}
                href={link.href}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon name={link.icon} />
                <span>{link.label}</span>
                {link.count && (
                  <span className="nav-count">
                    {loading ? "…" : error ? "—" : products.length}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="store-status"><span className="status-dot" /> {t("nav.accountCatalogue")}</div>
          <p>{t("nav.accountProducts")}</p>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar no-print">
          <span className="breadcrumb">{t("common.management")} <span>/</span> {activeLabel}</span>
          <span className="topbar-actions">
            <LanguageSelector />
            <PwaInstallButton />
            <span className="local-badge"><span className="status-dot" /> {t("nav.accountCatalogue")}</span>
          </span>
        </header>
        <main className="page-content">{children}</main>
      </section>
    </div>
  );
}
