import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BarisBatang, KartuGrafik } from "@/components/kartu-grafik";
import { ArrowRight, Search } from "@/components/ikon";
import { TautanPanah } from "@/components/pola";
import { BATAS_GOOGLE_BULAN, INFO_STATUS, type StatusLead, statusLeadSah } from "@/lib/leads/def";
import { type Saringan, daftarLeads, pakaiGoogle, pencarianTerakhir, ringkasanLeads, setelanLeads, statusKirim } from "@/lib/leads/leads";
import { KOTA, kunciMaps } from "@/lib/leads/maps";
import { requireStaf } from "@/lib/session";
import { statusOtomatis } from "@/lib/leads/otomatis";
import { FormCari } from "./form-cari";
import { KepalaLeads } from "./kepala-leads";
import { KartuOtomatis } from "./kartu-otomatis";
import { PanelLangkah } from "./panel";
import { TabelLeads } from "./tabel-leads";

export const metadata: Metadata = { title: "Cari leads" };

export default function HalamanLeads(props: PageProps<"/[lang]/admin/leads">) {
  return (
    <div className="space-y-7">
      <KepalaLeads aktif="leads">Cari usaha di Google Maps, pilih yang cocok, lalu sapa lewat WhatsApp resmi.</KepalaLeads>
      <Suspense fallback={<div aria-hidden className="h-[262px] animate-denyut rounded-[20px] bg-subtle/60" />}>
        <Otomatis />
      </Suspense>
      <Suspense fallback={<div aria-hidden className="h-[294px] animate-denyut rounded-[20px] bg-subtle/60" />}>
        <Cari />
      </Suspense>
      <Suspense fallback={<div aria-hidden className="h-[760px] animate-denyut rounded-[20px] bg-subtle/60" />}>
        <Daftar searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Otomatis() {
  await requireStaf();
  const [o, k] = await Promise.all([statusOtomatis(), statusKirim()]);
  return <KartuOtomatis key={`${o.setelan.otomatis}|${o.setelan.jumlahOtomatis}`} {...o} rem={k.rem} tahan={k.tahan} siap={!!kunciMaps()} />;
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
      <PanelLangkah
        nomor={2}
        nada="santan"
        judul="Pilih leads"
        teks="Klik kartu yang cocok, lalu masukkan antrean. Yang membalas dilayani AI."
        kanan={
          <Link prefetch={false} href="/admin/leads/kirim" className="t-lk inline-flex h-[42px] items-center justify-center gap-2 rounded-xl bg-surface px-4 text-accent transition-colors hover:bg-accent-soft max-sm:w-full">
            3. Atur pengiriman <ArrowRight className="size-4" aria-hidden />
          </Link>
        }
      >
        <div className="mb-4 space-y-3.5">
          <form action="/admin/leads" className="relative">
            {s.status && <input type="hidden" name="s" value={s.status} />}
            <label htmlFor="cari-lead" className="sr-only">
              Cari leads
            </label>
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
            <input id="cari-lead" name="q" defaultValue={s.cari} placeholder="Nama, kota, atau nomor" className="field !pr-[84px] !pl-[46px]" />
            <button type="submit" className="t-lk absolute top-1.5 right-1.5 h-[38px] rounded-[9px] bg-subtle px-4 transition-colors hover:bg-line">
              Cari
            </button>
          </form>
          <nav aria-label="Saring status" className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-xl bg-surface p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {TAB.map((t) => {
              const aktif = s.status === t;
              return (
                <Link
                  key={t || "semua"}
                  prefetch={false}
                  href={tautan({ s: t || undefined })}
                  aria-current={aktif ? "page" : undefined}
                  data-analitik={`Saring leads: ${t ? INFO_STATUS[t].label : "Semua"}`}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[9px] px-[13px] whitespace-nowrap transition-colors ${aktif ? "t-lk bg-accent text-white" : "t-ik text-muted hover:bg-santan hover:text-fg"}`}
                >
                  {t ? INFO_STATUS[t].label : "Semua"}
                  <span className={`tabular-nums ${aktif ? "" : "text-faint"}`}>{(t ? r.status[t] : r.semua).toLocaleString("id-ID")}</span>
                </Link>
              );
            })}
          </nav>
          {s.cariId && (
            <p className="t-ik text-muted">
              Menampilkan hasil satu pencarian.{" "}
              <Link href={tautan({ cari: undefined })} className="t-lk text-accent hover:underline">
                Tampilkan semua
              </Link>
            </p>
          )}
        </div>
        <TabelLeads key={`${s.status}|${s.cari}|${s.cariId}|${daftar[0]?.id ?? 0}`} daftar={daftar} saringan={s} baru={r.status.baru} kosongSemua={r.semua === 0} kirimAktif={set.aktif} />
        {(berikut || sp.sebelum) && (
          <div className="flex justify-between gap-2.5 pt-4">
            {sp.sebelum ? (
              <Link prefetch={false} href={tautan({})} className="btn btn-ghost">
                Ke awal
              </Link>
            ) : (
              <span />
            )}
            {berikut && (
              <Link prefetch={false} href={tautan({ sebelum: String(berikut) })} className="btn btn-ghost">
                Berikutnya
              </Link>
            )}
          </div>
        )}
      </PanelLangkah>
      <KartuGrafik latar="putih" className="!min-h-0 gap-4" judul="Hasil sejauh ini" kanan={<p className="t-ik text-muted">{`${r.status.baru.toLocaleString("id-ID")} belum disapa · ${r.status.antre.toLocaleString("id-ID")} antre`}</p>}>
        <BarisBatang
          data={[
            { nama: "Terkumpul", nilai: r.semua, warna: "#c6b7a9" },
            { nama: "Disapa", nilai: r.disapa, warna: "#3a5ba6" },
            { nama: "Buka web", nilai: r.buka, warna: "#7d95cf" },
            { nama: "Membalas", nilai: r.dibalas, warna: "#e5a41c" },
            { nama: "Mendaftar", nilai: r.daftar, warna: "#0a7a58" },
          ]}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="t-ik text-muted">{r.disapa ? `Membalas: ${persen(r.dibalas)}. Mendaftar: ${persen(r.daftar)}.` : "Belum ada yang disapa."}</p>
          <TautanPanah href="/admin/analitik#leads">Lihat sampai bayar di Analitik</TautanPanah>
        </div>
      </KartuGrafik>
    </>
  );
}
