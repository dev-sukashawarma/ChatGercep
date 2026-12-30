import type { ReactNode } from "react";
import Link from "next/link";
import { KepalaHalaman, kelasButir, kelasSegmen } from "@/components/pola";

/** Judul + tab halaman Cari Leads: daftar leads | pengiriman. */
export function KepalaLeads({ aktif, children }: { aktif: "leads" | "kirim"; children: ReactNode }) {
  const tab = [
    { id: "leads", href: "/admin/leads", label: "Leads" },
    { id: "kirim", href: "/admin/leads/kirim", label: "Pengiriman" },
  ] as const;
  return (
    <KepalaHalaman
      judul="Cari leads"
      teks={children}
      aksi={
        <nav aria-label="Bagian Cari leads" className={kelasSegmen}>
          {tab.map((t) => (
            <Link key={t.id} prefetch={false} href={t.href} aria-current={aktif === t.id ? "page" : undefined} data-analitik={`Leads: tab ${t.label}`} className={kelasButir(aktif === t.id)}>
              {t.label}
            </Link>
          ))}
        </nav>
      }
    />
  );
}
