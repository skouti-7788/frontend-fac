import type { Metadata } from "next";
import AuthGuard from "./auth-guard";
import Providers from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Atelier — Factures de gros",
  description: "Créez simplement vos factures de vente en gros.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" translate="no" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Providers>
          <AuthGuard>{children}</AuthGuard>
        </Providers>
      </body>
    </html>
  );
}
