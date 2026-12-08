"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Activity, Hammer, Layers, Menu, X } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Craft Ledger", icon: Hammer },
  { href: "/materials", label: "Materials", icon: Layers },
  { href: "/status", label: "Sync Status", icon: Activity },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-ground text-ink">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-line bg-rail">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Brand */}
          <div className="flex items-center gap-8">
            <Link
              href="/"
              className="ledger-interactive flex items-center gap-3 rounded py-1 hover:opacity-90"
            >
              <span className="wow-slot h-8 w-8 shrink-0 overflow-hidden rounded border border-gold/60 bg-inset">
                <Image
                  src="/wow-coin.jpg"
                  alt=""
                  width={32}
                  height={32}
                  className="h-full w-full object-cover"
                  priority
                />
              </span>
              <span className="font-display text-base font-bold tracking-tight text-ink">
                Forever <span className="text-gold">Ledger</span>
              </span>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`ledger-interactive relative inline-flex h-14 items-center gap-2 px-3 text-sm font-medium ${
                      active ? "text-gold" : "text-ink-dim hover:text-ink"
                    }`}
                  >
                    <Icon size={15} strokeWidth={1.75} aria-hidden />
                    <span>{item.label}</span>
                    {active ? (
                      <span
                        className="absolute inset-x-3 bottom-0 h-0.5 bg-gold"
                        aria-hidden
                      />
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right Realm Metadata + Mobile Menu Button */}
          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded border border-line bg-inset px-3 py-1 text-xs text-ink-dim sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-profit" aria-hidden />
              <span>EU Normal · Alliance</span>
              <span className="text-line-strong" aria-hidden>
                |
              </span>
              <span className="font-mono-num text-ink-faint">AH #111 · 5%</span>
            </div>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              className="ledger-interactive inline-flex h-11 w-11 items-center justify-center rounded border border-line bg-raised text-ink-dim hover:border-line-strong hover:text-ink md:hidden"
            >
              {menuOpen ? <X size={18} strokeWidth={1.75} /> : <Menu size={18} strokeWidth={1.75} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {menuOpen ? (
          <nav
            className="border-t border-line bg-rail px-4 py-3 md:hidden"
            aria-label="Mobile navigation"
          >
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                    className={`ledger-interactive flex min-h-11 items-center gap-3 rounded border px-3 text-sm font-medium ${
                      active
                        ? "border-gold/50 bg-panel text-gold"
                        : "border-transparent text-ink-dim hover:bg-raised hover:text-ink"
                    }`}
                  >
                    <Icon size={16} strokeWidth={1.75} aria-hidden />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
            <div className="mt-3 border-t border-line pt-3 text-xs text-ink-faint">
              EU Normal (PvE) · Alliance · AH #111 · 5% cut
            </div>
          </nav>
        ) : null}
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
      >
        {children}
      </main>
    </div>
  );
}
