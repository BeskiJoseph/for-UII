import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { brand } from "@magicalmails/configuration";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { StoreHydrator } from "@/components/StoreHydrator";
import { SessionProvider } from "@/lib/session";
import "./globals.css";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: `${brand.name} – ${brand.tagline}`, template: `%s | ${brand.name}` },
  description: brand.heroSub,
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
};

export const viewport: Viewport = {
  themeColor: "#FBF7F1",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${inter.variable}`}>
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        <StoreHydrator />
        <SessionProvider>
          <Header />
          <main id="main">{children}</main>
          <Footer />
        </SessionProvider>
      </body>
    </html>
  );
}
