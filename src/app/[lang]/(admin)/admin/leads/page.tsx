import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BarisBatang, KartuGrafik } from "@/components/kartu-grafik";
import { JudulBagian, TautanPanah, kelasButir, kelasSegmen } from "@/components/pola";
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
    <div className="space-y-8">
      <KepalaLeads aktif="leads">Cari usaha di Google Maps, pilih yang cocok, lalu sapa lewat WhatsApp resmi.</KepalaLeads>
      <Suspense fallback={<div aria-hidden className="h-[220px] animate-denyut rounded-[20px] bg-subtle/60" />}>
        <Cari />
      </Suspense>
      <Suspense fallback={<div aria-hidden className="h-[560px] animate-denyut rounded-[20px] bg-subtle/60" />}>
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
      <section>
        <JudulBagian
          judul="2. Pilih leads"
          teks="Centang usaha yang cocok, lalu masukkan antrean. Yang membalas dilayani AI sampai berlangganan."
          aksi={<TautanPanah href="/admin/leads/kirim">3. Atur pengiriman</TautanPanah>}
        />
        <div className="space-y-3 pb-3">
          <form action="/admin/leads" className="flex w-full max-w-xl gap-2.5">
            {s.status && <input type="hidden" name="s" value={s.status} />}
            <label htmlFor="cari-lead" className="sr-only">
              Cari leads
            </label>
            <input id="cari-lead" name="q" defaultValue={s.cari} placeholder="Nama usaha, kota, atau nomor" className="field" />
            <button type="submit" className="btn btn-ghost shrink-0">
              Cari
            </button>
          </form>
          <nav aria-label="Saring status" className={kelasSegmen}>
            {TAB.map((t) => (
              <Link
                key={t || "semua"}
                prefetch={false}
                href={tautan({ s: t || undefined })}
                aria-current={s.status === t ? "page" : undefined}
                data-analitik={`Saring leads: ${t ? INFO_STATUS[t].label : "Semua"}`}
                className={kelasButir(s.status === t)}
              >
                {t ? INFO_STATUS[t].label : "Semua"}
                <span className={`tabular-nums ${s.status === t ? "text-accent" : "text-faint"}`}>{(t ? r.status[t] : r.semua).toLocaleString("id-ID")}</span>
              </Link>
            ))}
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
      </section>
      <KartuGrafik latar="putih" className="!min-h-0 gap-4" judul="Hasil sejauh ini" kanan={<p className="t-ik text-muted">{`${r.status.baru.toLocaleString("id-ID")} belum disapa · ${r.status.antre.toLocaleString("id-ID")} antre`}</p>}>
        <BarisBatang
          data={[
            { nama: "Terkumpul", nilai: r.semua, warna: "#c6b7a9" },
            { nama: "Disapa", nilai: r.disapa, warna: "#3a5ba6" },
            { nama: "Membalas", nilai: r.dibalas, warna: "#e5a41c" },
            { nama: "Mendaftar", nilai: r.daftar, warna: "#0a7a58" },
          ]}
        />
        <p className="t-ik mt-3 text-muted">
          {r.disapa ? `Membalas: ${persen(r.dibalas)}. Mendaftar: ${persen(r.daftar)}.` : "Belum ada yang disapa."}
        </p>
      </KartuGrafik>
    </>
  );
}
