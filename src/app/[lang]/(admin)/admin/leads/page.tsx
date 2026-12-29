import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BATAS_GOOGLE_BULAN, INFO_STATUS, type StatusLead, statusLeadSah } from "@/lib/leads/def";
import { type Saringan, daftarLeads, pakaiGoogle, pencarianTerakhir, ringkasanLeads, setelanLeads } from "@/lib/leads/leads";
import { KOTA, kunciMaps } from "@/lib/leads/maps";
import { requireStaf } from "@/lib/session";
import { FormCari } from "./form-cari";
import { KepalaLeads } from "./kepala-leads";
import { TabelLeads } from "./tabel-leads";

export const metadata: Metadata = { title: "Cari leads" };

export default function HalamanLeads(props: PageProps<"/[lang]/admin/leads">) {
  return (
    <div className="space-y-6">
      <KepalaLeads aktif="leads">Cari usaha di Google Maps, pilih yang cocok, lalu sapa lewat WhatsApp resmi. Yang membalas dilayani AI sampai berlangganan.</KepalaLeads>
      <Suspense fallback={<div aria-hidden className="card h-[220px] animate-denyut" />}>
        <Cari />
      </Suspense>
      <Suspense fallback={<div aria-hidden className="card h-[560px] animate-denyut" />}>
        <Daftar searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Cari() {
  await requireStaf();
  const [riwayat, pakai] = await Promise.all([pencarianTerakhir(), pakaiGoogle()]);
  return <FormCari kota={KOTA.map((k) => k.nama)} riwayat={riwayat} pakai={pakai} batas={BATAS_GOOGLE_BULAN} siap={!!kunciMaps()} />;
}

const TAB: (StatusLead | "")[] = ["", "baru", "antre", "terkirim", "dibalas", "gagal", "stop", "lewati"];

async function Daftar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaf();
  const sp = await searchParams;
  const angka = (v: unknown) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : null);
  const s: Saringan = { status: statusLeadSah(sp.s) ? sp.s : "", cari: typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "", cariId: angka(sp.cari) };
  const [{ daftar, berikut }, r, set] = await Promise.all([daftarLeads(s, angka(sp.sebelum) ?? undefined), ringkasanLeads(), setelanLeads()]);
  const tautan = (ubah: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: s.cari || undefined, s: s.status || undefined, cari: s.cariId ? String(s.cariId) : undefined, ...ubah })) if (v) q.set(k, v);
    const t = q.toString();
    return t ? `/admin/leads?${t}` : "/admin/leads";
  };
  const persen = (n: number) => (r.disapa ? `${Math.round((n / r.disapa) * 100)}% dari yang disapa` : "Belum ada yang disapa");
  return (
    <>
      <dl className="card grid grid-cols-2 divide-line max-lg:gap-y-5 max-lg:py-5 lg:grid-cols-4 lg:divide-x lg:py-5">
        {[
          ["Leads terkumpul", r.semua, `${r.status.baru.toLocaleString("id-ID")} belum disapa`],
          ["Disapa", r.disapa, `${r.status.antre.toLocaleString("id-ID")} masih antre`],
          ["Membalas", r.dibalas, persen(r.dibalas)],
          ["Mendaftar", r.daftar, persen(r.daftar)],
        ].map(([k, v, ket]) => (
          <div key={k} className="min-w-0 px-5 sm:px-6">
            <dt className="text-[12.5px] text-muted">{k}</dt>
            <dd className="mt-0.5 text-[24px] leading-tight font-bold tracking-tight tabular-nums">{v.toLocaleString("id-ID")}</dd>
            <dd className="mt-0.5 text-[12px] text-muted">{ket}</dd>
          </div>
        ))}
      </dl>
      <section className="card min-w-0 overflow-hidden">
        <div className="space-y-3 border-b border-line p-4 sm:p-5">
          <form action="/admin/leads" className="flex w-full gap-2 sm:max-w-md">
            {s.status && <input type="hidden" name="s" value={s.status} />}
            <label htmlFor="cari-lead" className="sr-only">
              Cari leads
            </label>
            <input id="cari-lead" name="q" defaultValue={s.cari} placeholder="Nama usaha, kota, atau nomor" className="field" />
            <button type="submit" className="btn btn-ghost min-h-[2.75rem] border border-line">
              Cari
            </button>
          </form>
          <nav aria-label="Saring status" className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-subtle p-1">
            {TAB.map((t) => (
              <Link
                key={t || "semua"}
                prefetch={false}
                href={tautan({ s: t || undefined })}
                aria-current={s.status === t ? "page" : undefined}
                data-analitik={`Saring leads: ${t ? INFO_STATUS[t].label : "Semua"}`}
                className={`inline-flex min-h-9 shrink-0 items-center rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${s.status === t ? "bg-surface text-fg shadow-card" : "text-muted hover:text-fg"}`}
              >
                {t ? INFO_STATUS[t].label : "Semua"}
                <span className={`ml-1.5 tabular-nums ${s.status === t ? "text-accent" : "text-faint"}`}>{(t ? r.status[t] : r.semua).toLocaleString("id-ID")}</span>
              </Link>
            ))}
          </nav>
          {s.cariId && (
            <p className="text-[12.5px] text-muted">
              Menampilkan hasil satu pencarian.{" "}
              <Link href={tautan({ cari: undefined })} className="font-semibold text-accent hover:underline">
                Tampilkan semua
              </Link>
            </p>
          )}
        </div>
        <TabelLeads key={`${s.status}|${s.cari}|${s.cariId}|${daftar[0]?.id ?? 0}`} daftar={daftar} saringan={s} baru={r.status.baru} kosongSemua={r.semua === 0} kirimAktif={set.aktif} />
        {(berikut || sp.sebelum) && (
          <div className="flex justify-between gap-2 border-t border-line p-4 sm:px-5">
            {sp.sebelum ? (
              <Link prefetch={false} href={tautan({})} className="btn btn-ghost">
                Ke awal
              </Link>
            ) : (
              <span />
            )}
            {berikut && (
              <Link prefetch={false} href={tautan({ sebelum: String(berikut) })} className="btn btn-ghost border border-line">
                Berikutnya
              </Link>
            )}
          </div>
        )}
      </section>
    </>
  );
}
