import Link from "next/link";
import { ChevronDown } from "@/components/ikon";
import { kelasBaris, kelasButir, kelasSegmen } from "@/components/pola";

/** Tab halaman Follow-up WA: akun gratis yang kuotanya habis | prospek yang diam | jalur WhatsApp (Baileys / resmi). */
export function TabFollowup({ aktif }: { aktif: "akun" | "prospek" | "jalur" }) {
  const tab = [
    { id: "akun", href: "/admin/followup", label: "Akun gratis" },
    { id: "prospek", href: "/admin/followup/prospek", label: "Prospek" },
    { id: "jalur", href: "/admin/followup/jalur", label: "Jalur WhatsApp" },
  ] as const;
  return (
    <nav aria-label="Jenis follow-up" className={`${kelasSegmen} mb-8`}>
      {tab.map((t) => (
        <Link key={t.id} prefetch={false} href={t.href} aria-current={aktif === t.id ? "page" : undefined} data-analitik={`Follow-up: tab ${t.label}`} className={kelasButir(aktif === t.id)}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Label status (dipakai ketiga tab). */
export const kelasLabel = "t-lm inline-flex h-7 shrink-0 items-center gap-1 rounded-lg px-2.5 whitespace-nowrap";

/** Satu angka keadaan mesin sebagai baris: nama + keterangan di kiri, nilainya di kanan. */
export function BarisKeadaan({ judul, isi, catatan }: { judul: string; isi: string; catatan: string }) {
  return (
    <div className={`${kelasBaris} justify-between`}>
      <dt className="min-w-0">
        <span className="t-lb block">{judul}</span>
        <span className="t-in block text-muted">{catatan}</span>
      </dt>
      <dd className="t-k shrink-0 text-right tabular-nums">{isi}</dd>
    </div>
  );
}

/** Penjelasan aturan yang dilipat: isinya utuh, dibuka bila perlu. */
export function Lipatan({ judul, children }: { judul: string; children: React.ReactNode }) {
  return (
    <details className="group border-b border-line">
      <summary data-analitik={`Follow-up: ${judul}`} className="t-lb flex min-h-20 cursor-pointer list-none items-center justify-between gap-4 select-none [&::-webkit-details-marker]:hidden">
        {judul}
        <ChevronDown className="size-5 shrink-0 text-faint transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pb-5">{children}</div>
    </details>
  );
}
