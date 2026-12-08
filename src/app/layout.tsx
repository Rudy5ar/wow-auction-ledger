import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Sora } from "next/font/google";

import { AppShell } from "@/components/AppShell";
import "./globals.css";

const sora = Sora({
  subsets: ["latin"],
  variable: "--font-sora",
  weight: ["500", "600", "700"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: {
    default: "Forever Ledger — WoW: Forever Crafting & AH Trends",
    template: "%s — Forever Ledger",
  },
  description:
    "Live WoW: Forever (EU Normal · Alliance) crafting profit calculator, reagent buy lists, and hourly Auction House price trend graphs.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${sora.variable} ${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-ground text-ink">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
