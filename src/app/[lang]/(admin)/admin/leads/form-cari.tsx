"use client";

import { type ComponentProps, type ReactNode, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronDown, CircleAlert, ListRows, Loader2, LokasiIsi, MapPin, Search, Store, Target } from "@/components/ikon";
import { kecamatanAction, leadsBatalCariAction, leadsCariAction } from "@/app/actions-leads";
import { JENIS_USAHA, KOTA_SEMUA, PILIHAN_MAKS } from "@/lib/leads/def";
import type { Pencarian } from "@/lib/leads/leads";
import { PanelLangkah, bayangKartu } from "./panel";

const angka = (n: number) => n.toLocaleString("id-ID");
const tempat = (p: Pencarian) => (p.kota ? `${p.kecamatan ? `${p.kecamatan}, ` : ""}${p.kota}` : `${KOTA_SEMUA} kota terbesar`);

/** Satu ruas kotak pencarian: seluruh bidangnya adalah <select>, nama dan ikonnya menumpang di atas. */
function Ruas({ id, label, ikon, children, ...props }: { id: string; label: string; ikon: ReactNode; children: ReactNode } & ComponentProps<"select">) {
  return (
    <div className="relative min-w-0 border-line @max-md:border-b-[1.5px] @md:@max-4xl:border-b-[1.5px] @md:@max-4xl:odd:border-r-[1.5px] @4xl:not-first:before:absolute @4xl:not-first:before:inset-y-[18px] @4xl:not-first:before:left-0 @4xl:not-first:before:w-[1.5px] @4xl:not-first:before:bg-line">
      <span aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-accent [&>svg]:size-5">
        {ikon}
      </span>
      <label htmlFor={id} className="t-im pointer-events-none absolute top-[13px] left-12 text-muted">
        {label}
      </label>
      <select id={id} {...props} className="t-ln h-[70px] w-full cursor-pointer appearance-none truncate rounded-xl bg-transparent pt-[24px] pr-9 pb-1.5 pl-12 text-fg -outline-offset-2 disabled:cursor-not-allowed disabled:text-faint">
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted" />
    </div>
  );
}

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
    <PanelLangkah
      nomor={1}
      nada="hijau"
      judul="Cari usaha"
      teks="Hanya usaha buka yang punya nomor HP, dari Google Maps."
      kanan={
        <div className="w-full sm:w-[210px]">
          <p className="t-im flex justify-between gap-3 text-muted">
            Kuota bulan ini{" "}
            <b className="t-lm text-fg tabular-nums">
              {angka(pakai)} dari {angka(batas)}
            </b>
          </p>
          <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface">
            <span className={`block h-full min-w-1.5 rounded-full ${pakai >= batas * 0.9 ? "bg-danger" : "bg-accent"}`} style={{ width: `${Math.min(100, (pakai / batas) * 100)}%` }} />
          </div>
        </div>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mulai(async () => {
            const r = await leadsCariAction({ jenis: jenis === "lain" ? "" : jenis, kata, kota: pilihKota, kecamatan, maks });
            setGalat(r.ok ? "" : (r.pesan ?? "Gagal mencari."));
          });
        }}
      >
        <div className={`rounded-2xl bg-surface ${bayangKartu}`}>
          <div className="grid items-center @md:grid-cols-2 @4xl:grid-cols-[1.45fr_1.15fr_1.35fr_0.75fr_auto]">
            <Ruas id="leads-jenis" label="Jenis usaha" ikon={<Store />} value={jenis} onChange={(e) => setJenis(e.target.value)}>
              {JENIS_USAHA.map((j) => (
                <option key={j.kode} value={j.kode}>
                  {j.label}
                </option>
              ))}
              <option value="lain">Lainnya, tulis sendiri</option>
            </Ruas>
            <Ruas
              id="leads-kota"
              label="Kota"
              ikon={<MapPin />}
              value={pilihKota}
              onChange={(e) => {
                setPilihKota(e.target.value);
                setKecamatan("");
              }}
            >
              <option value="">{KOTA_SEMUA} kota terbesar</option>
              {kota.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </Ruas>
            <Ruas id="leads-kecamatan" label="Kecamatan" ikon={<Target />} value={kecamatan} disabled={!daftarKec.length} onChange={(e) => setKecamatan(e.target.value)}>
              <option value="">{daftarKec.length ? "Semua kecamatan" : "Tidak tersedia"}</option>
              {daftarKec.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </Ruas>
            <Ruas id="leads-maks" label="Jumlah" ikon={<ListRows />} value={maks} onChange={(e) => setMaks(Number(e.target.value))}>
              {PILIHAN_MAKS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Ruas>
            <div className="p-2.5 @md:@max-4xl:col-span-2 @4xl:py-0 @4xl:pr-3 @4xl:pl-1">
              <button type="submit" disabled={sibuk || !siap} className="btn btn-primary w-full">
                {sibuk ? <Loader2 className="animate-spin" aria-hidden /> : <Search aria-hidden />} Cari di Maps
              </button>
            </div>
          </div>
          {jenis === "lain" && (
            <div className="border-t-[1.5px] border-line p-4">
              <label htmlFor="leads-kata" className="label">
                Kata kunci Google Maps
              </label>
              <input id="leads-kata" value={kata} onChange={(e) => setKata(e.target.value)} required minLength={3} maxLength={80} placeholder="misalnya toko bangunan" className="field max-w-md" />
            </div>
          )}
        </div>
        {galat && (
          <p role="alert" className="t-ik mt-3 flex items-start gap-2 rounded-xl bg-danger-soft px-4 py-3 text-danger">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {galat}
          </p>
        )}
        {!siap && (
          <p className="t-ik mt-3 flex items-start gap-2 rounded-xl bg-kunyit-soft px-4 py-3 text-kunyit-tua">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> Kunci Google Maps belum dipasang di server (GOOGLE_PLACES_API_KEY).
          </p>
        )}
      </form>
      {riwayat.length > 0 && (
        <>
          <h3 id="leads-riwayat" className="t-lm mt-5 mb-2.5 !font-[family-name:inherit] text-muted">
            Pencarian terakhir
          </h3>
          <ul aria-labelledby="leads-riwayat" className="grid gap-3 @md:grid-cols-2 @4xl:grid-cols-3">
            {riwayat.map((r) => (
              <li key={r.id} className="min-w-0 @max-md:nth-[n+4]:hidden">
                <Petak r={r} sibuk={sibuk} hentikan={() => mulai(async () => void (await leadsBatalCariAction(r.id)))} />
              </li>
            ))}
          </ul>
        </>
      )}
    </PanelLangkah>
  );
}

/** Satu pencarian terakhir. Yang ada hasilnya seluruh kotaknya tautan ke leads dari pencarian itu. */
function Petak({ r, sibuk, hentikan }: { r: Pencarian; sibuk: boolean; hentikan: () => void }) {
  const aktif = r.status === "antre" || r.status === "jalan";
  const gagal = r.status === "gagal";
  const kelas = "flex h-full min-h-[62px] items-center gap-3 rounded-[14px] bg-surface px-3.5 py-3";
  const ket =
    r.status === "antre" ? "Menunggu giliran" : r.status === "jalan" && !r.dilihat ? "Sedang mencari" : gagal ? (r.galat ?? "Gagal mencari") : `${angka(r.baru)} lead baru dari ${angka(r.dilihat)} usaha${r.status === "batal" ? ", dibatalkan" : ""}`;
  const isi = (
    <>
      <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-[10px] [&>svg]:size-5 ${gagal ? "bg-danger-soft text-danger" : "bg-accent-soft text-accent"}`}>
        {aktif ? <Loader2 className="animate-spin" /> : gagal ? <CircleAlert /> : <LokasiIsi />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="t-lk block truncate" title={`${r.kata}, ${tempat(r)}`}>
          <span className="inline-block first-letter:uppercase">{r.kata}</span>, {tempat(r)}
        </span>
        <span className={`t-im block tabular-nums ${gagal ? "line-clamp-2 text-danger" : "truncate text-muted"}`}>{ket}</span>
      </span>
    </>
  );
  if (!aktif && r.baru > 0)
    return (
      <Link prefetch={false} href={`/admin/leads?cari=${r.id}`} className={`group ${kelas} transition-shadow hover:shadow-[inset_0_0_0_1.5px_var(--c-accent)]`}>
        {isi}
        <ArrowRight className="size-4 shrink-0 text-accent transition-transform group-hover:translate-x-0.5" aria-hidden />
        <span className="sr-only">Lihat hasil</span>
      </Link>
    );
  return (
    <div className={kelas}>
      {isi}
      {aktif && (
        <button type="button" disabled={sibuk} onClick={hentikan} className="t-lm min-h-9 shrink-0 rounded-lg bg-subtle px-3 text-muted transition-colors hover:bg-danger-soft hover:text-danger">
          Hentikan
        </button>
      )}
    </div>
  );
}
