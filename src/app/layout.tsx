import type { Metadata } from "next";
import AuthGuard from "./auth-guard";
import Providers from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Atelier",
  description: "Wholesale invoice management",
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
