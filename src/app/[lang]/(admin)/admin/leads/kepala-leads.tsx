import type { ReactNode } from "react";
import Link from "next/link";

/** Judul + tab halaman Cari Leads: daftar leads | pengiriman. */
export function KepalaLeads({ aktif, children }: { aktif: "leads" | "kirim"; children: ReactNode }) {
  const tab = [
    { id: "leads", href: "/admin/leads", label: "Leads" },
    { id: "kirim", href: "/admin/leads/kirim", label: "Pengiriman" },
  ] as const;
  return (
    <div>
      <p className="text-[11.5px] font-semibold tracking-[0.08em] text-accent uppercase">Panel admin</p>
      <h1 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-[28px]">Cari leads</h1>
      <p className="mt-1 max-w-2xl text-muted">{children}</p>
      <nav aria-label="Bagian Cari leads" className="mt-4 flex gap-1 border-b border-line">
        {tab.map((t) => (
          <Link
            key={t.id}
            prefetch={false}
            href={t.href}
            aria-current={aktif === t.id ? "page" : undefined}
            data-analitik={`Leads: tab ${t.label}`}
            className={`-mb-px inline-flex min-h-10 items-center border-b-2 px-3.5 text-[13.5px] font-semibold whitespace-nowrap transition-colors ${aktif === t.id ? "border-accent text-accent" : "border-transparent text-muted hover:text-fg"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
