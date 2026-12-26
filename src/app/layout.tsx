import type { Metadata, Viewport } from "next";
import AuthGuard from "./auth-guard";
import Providers from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Atelier",
  description: "Wholesale invoice management",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icons/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", type: "image/png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Mobile Invoice",
  },
};

export const viewport: Viewport = {
  themeColor: "#1f6b50",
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
