"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Activity, Flame, Layers, Menu, X } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Craft Profit", icon: Flame, hint: "Buy → Craft margins" },
  { href: "/materials", label: "Material Trends", icon: Layers, hint: "Herbs, ore, dust & cloth" },
  { href: "/status", label: "AH Sync Status", icon: Activity, hint: "Hourly Blizzard dumps" },
] as const;

function BrandEmblem() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-gold/50 bg-panel shadow-sm">
        <Image
          src="/wow-coin.jpg"
          alt="Forever Ledger"
          width={32}
          height={32}
          className="h-full w-full object-cover"
          priority
        />
      </div>
      <div className="min-w-0">
        <div className="font-display text-sm font-bold tracking-tight text-ink">
          Forever <span className="text-gold">Ledger</span>
        </div>
        <div className="text-[11px] text-ink-faint">EU Normal · Alliance</div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navContent = (
    <nav className="flex flex-col gap-1" aria-label="Main navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active =
          item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setDrawerOpen(false)}
            className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors ${
              active
                ? "border-gold/40 bg-gold/12 font-semibold text-gold"
                : "border-transparent text-ink-dim hover:bg-raised hover:text-ink"
            }`}
          >
            <Icon size={16} className={active ? "text-gold" : "text-ink-faint"} />
            <div className="min-w-0">
              <div className="leading-tight">{item.label}</div>
              <div className="text-[11px] font-normal text-ink-faint">{item.hint}</div>
            </div>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      {/* Desktop Sidebar */}
      <aside className="hidden border-r border-line bg-rail lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-between lg:p-4">
        <div className="flex flex-col gap-6">
          <Link href="/" className="block rounded-lg p-1 transition-opacity hover:opacity-90">
            <BrandEmblem />
          </Link>
          {navContent}
        </div>
        <div className="rounded-xl border border-line bg-raised/70 p-3 text-xs text-ink-faint">
          <div className="flex items-center gap-2 font-medium text-ink-dim">
            <span className="h-2 w-2 rounded-full bg-profit" aria-hidden />
            WoW: Forever API
          </div>
          <p className="mt-1 leading-relaxed">
            Ruleset 2 · AH #111 (5% cut). Hourly bulk snapshots with 30-day history.
          </p>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-rail/95 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/">
          <BrandEmblem />
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          aria-label="Toggle navigation"
          className="rounded-lg border border-line bg-raised p-2 text-ink-dim hover:text-ink"
        >
          {drawerOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {drawerOpen ? (
        <div className="fixed inset-x-0 top-[61px] z-20 border-b border-line bg-rail p-4 shadow-2xl lg:hidden">
          {navContent}
        </div>
      ) : null}

      {/* Main Content */}
      <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-[1320px]">{children}</div>
      </main>
    </div>
  );
}
