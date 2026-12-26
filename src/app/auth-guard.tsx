"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "./providers";
import AppShell from "./app-shell";
import { ProductCatalogProvider } from "./use-product-catalog";
import { InvoiceDraftProvider } from "./invoice-draft";
import { useLanguage } from "@/lib/i18n";

function RedirectingScreen({ destination }: { destination: string }) {
  const { t } = useLanguage();
  return (
    <main
      className="flex min-h-screen items-center justify-center bg-[var(--canvas)] px-4"
      aria-busy="true"
    >
      <p
        className="text-sm text-[var(--muted)]"
        role="status"
        aria-live="polite"
      >
        {destination === "/login"
          ? t("auth.redirectLogin")
          : t("auth.redirectHome")}
      </p>
    </main>
  );
}

export default function AuthGuard({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const normalizedPathname =
    pathname === "/" ? pathname : pathname.replace(/\/+$/, "") || "/";
  const isPublicRoute =
    normalizedPathname === "/login" || normalizedPathname === "/register";
  const redirectTo =
    isLoading
      ? null
      : isPublicRoute
        ? isAuthenticated
          ? "/"
          : null
        : isAuthenticated
          ? null
          : "/login";

  useEffect(() => {
    if (redirectTo) {
      router.replace(redirectTo);
    }
  }, [redirectTo, router]);

  if (redirectTo) {
    return <RedirectingScreen destination={redirectTo} />;
  }

  if (isLoading) {
    return (
      <main
        className="flex min-h-screen items-center justify-center bg-[var(--canvas)] px-4"
        aria-busy="true"
      >
        <p
          className="text-sm text-[var(--muted)]"
          role="status"
          aria-live="polite"
        >
          {t("common.loading")}
        </p>
      </main>
    );
  }

  if (isPublicRoute) {
    return children;
  }

  return (
    <InvoiceDraftProvider>
      <ProductCatalogProvider>
        <AppShell>{children}</AppShell>
      </ProductCatalogProvider>
    </InvoiceDraftProvider>
  );
}
