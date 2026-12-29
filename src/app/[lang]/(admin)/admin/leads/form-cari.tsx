"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleAlert, Loader2, MapPin, Search } from "@/components/ikon";
import { JudulBagian } from "@/components/pola";
import { kecamatanAction, leadsBatalCariAction, leadsCariAction } from "@/app/actions-leads";
import { JENIS_USAHA, KOTA_SEMUA, PILIHAN_MAKS } from "@/lib/leads/def";
import type { Pencarian } from "@/lib/leads/leads";

const angka = (n: number) => n.toLocaleString("id-ID");
const tempat = (p: Pencarian) => (p.kota ? `${p.kecamatan ? `${p.kecamatan}, ` : ""}${p.kota}` : `${KOTA_SEMUA} kota terbesar`);

export function FormCari({ kota, riwayat, pakai, batas, siap }: { kota: string[]; riwayat: Pencarian[]; pakai: number; batas: number; siap: boolean }) {
  const router = useRouter();
  const [jenis, setJenis] = useState<string>(JENIS_USAHA[0].kode);
  const [kata, setKata] = useState("");
  const [pilihKota, setPilihKota] = useState("Jakarta");
  const [kecamatan, setKecamatan] = useState("");
  const [daftarKec, setDaftarKec] = useState<string[]>([]);
  const [maks, setMaks] = useState<number>(60);
  const [galat, setGalat] = useState("");
  const [sibuk, mulai] = useTransition();
  const jalan = riwayat.some((r) => r.status === "antre" || r.status === "jalan");

  // Selama ada pencarian berjalan, halaman disegarkan tiap 3 detik; berhenti sendiri begitu selesai.
  useEffect(() => {
    if (!jalan) return;
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), 3_000);
    return () => clearInterval(t);
  }, [jalan, router]);
  useEffect(() => {
    let batal = false;
    void kecamatanAction(pilihKota).then((k) => !batal && setDaftarKec(k));
    return () => {
      batal = true;
    };
  }, [pilihKota]);

  return (
    <section>
      <JudulBagian judul="1. Cari usaha" teks="Pilih jenis usaha dan lokasinya. Hasilnya diambil dari Google Maps." />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mulai(async () => {
            const r = await leadsCariAction({ jenis: jenis === "lain" ? "" : jenis, kata, kota: pilihKota, kecamatan, maks });
            setGalat(r.ok ? "" : (r.pesan ?? "Gagal mencari."));
          });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="leads-jenis" className="label">
              Jenis usaha
            </label>
            <select id="leads-jenis" value={jenis} onChange={(e) => setJenis(e.target.value)} className="field">
              {JENIS_USAHA.map((j) => (
                <option key={j.kode} value={j.kode}>
                  {j.label}
                </option>
              ))}
              <option value="lain">Lainnya, tulis sendiri</option>
            </select>
          </div>
          <div>
            <label htmlFor="leads-kota" className="label">
              Kota
            </label>
            <select
              id="leads-kota"
              value={pilihKota}
              onChange={(e) => {
                setPilihKota(e.target.value);
                setKecamatan("");
              }}
              className="field"
            >
              <option value="">{KOTA_SEMUA} kota terbesar</option>
              {kota.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="leads-kecamatan" className="label">
              Kecamatan
            </label>
            <select id="leads-kecamatan" value={kecamatan} disabled={!daftarKec.length} onChange={(e) => setKecamatan(e.target.value)} className="field disabled:opacity-60">
              <option value="">{daftarKec.length ? "Semua kecamatan" : "Tidak tersedia"}</option>
              {daftarKec.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="leads-maks" className="label">
              Jumlah
            </label>
            <select id="leads-maks" value={maks} onChange={(e) => setMaks(Number(e.target.value))} className="field tabular-nums">
              {PILIHAN_MAKS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={sibuk || !siap} className="btn btn-primary justify-self-start sm:col-span-2 lg:col-span-4">
            {sibuk ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Search aria-hidden />} Cari di Maps
          </button>
        </div>
        {jenis === "lain" && (
          <div className="mt-4 max-w-md">
            <label htmlFor="leads-kata" className="label">
              Kata kunci Google Maps
            </label>
            <input id="leads-kata" value={kata} onChange={(e) => setKata(e.target.value)} required minLength={3} maxLength={80} placeholder="misalnya toko bangunan" className="field" />
          </div>
        )}
        {galat && (
          <p role="alert" className="t-ik mt-3 text-danger">
            {galat}
          </p>
        )}
        {!siap && (
          <p className="t-ik mt-3 flex items-start gap-2 text-kunyit-tua">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> Kunci Google Maps belum dipasang di server (GOOGLE_PLACES_API_KEY).
          </p>
        )}
        <p className="t-ik mt-3 text-muted">
          Hanya usaha buka yang punya nomor HP. Permintaan Google bulan ini {angka(pakai)} dari {angka(batas)}.
        </p>
      </form>
      {riwayat.length > 0 && (
        <ul aria-label="Pencarian terakhir" className="mt-4 border-t border-line">
          {riwayat.map((r) => {
            const aktif = r.status === "antre" || r.status === "jalan";
            return (
              <li key={r.id} className="t-ik flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-2.5">
                <span className="flex min-w-0 flex-1 basis-56 items-center gap-2">
                  {aktif ? <Loader2 className="size-4 shrink-0 animate-spin text-accent" aria-hidden /> : <MapPin className="size-4 shrink-0 text-muted" aria-hidden />}
                  <span className="truncate">
                    <b className="t-ln">{r.kata}</b> <span className="text-muted">di {tempat(r)}</span>
                  </span>
                </span>
                <span className={r.status === "gagal" ? "text-danger" : "text-muted"}>
                  {r.status === "antre"
                    ? "Menunggu giliran"
                    : r.status === "gagal"
                      ? r.galat
                      : `${angka(r.baru)} lead baru dari ${angka(r.dilihat)} usaha${r.status === "batal" ? ", dibatalkan" : ""}`}
                </span>
                {aktif ? (
                  <button type="button" disabled={sibuk} onClick={() => mulai(async () => void (await leadsBatalCariAction(r.id)))} className="t-lk min-h-8 text-muted hover:text-danger">
                    Hentikan
                  </button>
                ) : (
                  r.baru > 0 && (
                    <Link prefetch={false} href={`/admin/leads?cari=${r.id}`} className="t-lk inline-flex min-h-8 items-center text-accent hover:underline">
                      Lihat hasil
                    </Link>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
