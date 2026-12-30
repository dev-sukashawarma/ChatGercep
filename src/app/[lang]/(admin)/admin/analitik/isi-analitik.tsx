import { Fragment, type ReactNode, Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, X } from "@/components/ikon";
import { BatangHari, GarisIsi, KartuGrafik } from "@/components/kartu-grafik";
import { Avatar, JudulBagian, kelasButir, kelasSegmen } from "@/components/pola";
import { LencanaUbah, emberHari } from "@/components/stat";
import { type BarisTop, type PenggunaAktif, type RincianAnalitik, type RingkasanAnalitik, rincianAnalitik, ringkasanAnalitik } from "@/lib/analitik";
import { JENIS, type Jenis, KODE_FITUR, MAKS_PANJANG_LABEL, PERIODE_ANALITIK, RETENSI_HARI, polaJalur } from "@/lib/analitik-def";
import { namaFitur } from "@/lib/analitik-fitur";
import { namaHalaman } from "@/lib/analitik-nama";
import { angka, angkaRingkas, jamWib, kunciHariWib, waktuSingkatWib } from "@/lib/format";
import { type BarisPengguna, penggunaById } from "@/lib/pengguna";
import { requireStaf } from "@/lib/session";
import { GrafikHarian, type TitikGrafik } from "./grafik-harian";
import { LeadsAnalitik } from "./leads-analitik";
import { TAHAP_LEADS, type TahapLeads } from "@/lib/leads/kunjungan";
import { modeMesin } from "@/lib/mode";
import { labelPeran, staf } from "@/lib/peran";

/**
 * Isi halaman /admin/analitik. Semua angka dari ringkasanAnalitik() (agregasi di SQL); halaman ini hanya menata.
 * Parameter URL: hari (7|30|90, bawaan 30), pengguna (id akun: mode per pengguna), admin=1 (sertakan akun admin),
 * jenis + kunci (+ label) = rincian "siapa saja" untuk satu halaman/klik/fitur.
 */

type Periode = (typeof PERIODE_ANALITIK)[number];
const HARI_BAWAAN: Periode = 30;
/** Baris yang langsung terlihat per daftar teratas; sisanya di balik "Tampilkan semua". */
const TAMPIL_AWAL = 10;

/** Satu butir yang dirinci: halaman (jenis 0), klik label di halaman (jenis 1), atau fitur (jenis 2). */
interface Rinci {
  jenis: Jenis;
  kunci: string;
  label: string;
}

interface Param {
  hari: Periode;
  pengguna: number | null;
  admin: boolean;
  rinci: Rinci | null;
  /** Saringan orang di bagian "Perjalanan leads". */
  lead: TahapLeads;
}

// Tautan di halaman ini hanya mengganti parameter URL: prefetch={false} supaya klik selalu mengambil data periode/saringan
// yang baru. Dengan partialPrefetching, navigasi dari /admin/analitik (tanpa parameter) ke ?hari=7 memakai App Shell
// yang sudah ada tanpa meminta isi dinamis, sehingga angka 30 hari tetap tampil (diukur lewat CDP di build lokal).
const satu = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Butir rincian dari URL, hanya bila bentuknya sah (pola halaman dikenal / kode fitur sah / label wajar). */
function bacaRinci(sp: Record<string, string | string[] | undefined>): Rinci | null {
  const jenis = Number(satu(sp.jenis));
  const kunci = satu(sp.kunci) ?? "";
  const label = satu(sp.label) ?? "";
  if (jenis === JENIS.halaman && polaJalur(kunci) === kunci && !label) return { jenis, kunci, label };
  if (jenis === JENIS.klik && polaJalur(kunci) === kunci && label && Array.from(label).length <= MAKS_PANJANG_LABEL + 2) return { jenis, kunci, label };
  if (jenis === JENIS.fitur && KODE_FITUR.test(kunci) && !label) return { jenis, kunci, label };
  return null;
}

function bacaParam(sp: Record<string, string | string[] | undefined>): Param {
  const h = Number(satu(sp.hari));
  const id = Number(satu(sp.pengguna));
  const pengguna = Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647 ? id : null;
  return {
    hari: PERIODE_ANALITIK.find((p) => p === h) ?? HARI_BAWAAN,
    pengguna,
    admin: satu(sp.admin) === "1",
    // Mode per pengguna tidak punya rincian "siapa saja" (isinya hanya akun itu sendiri).
    rinci: pengguna ? null : bacaRinci(sp),
    lead: TAHAP_LEADS.find((t) => t === satu(sp.lead)) ?? "semua",
  };
}

/** Tautan ke halaman ini dengan parameter yang diubah; nilai bawaan tidak ditulis supaya URL tetap pendek. */
function tautan(p: Param, ubah: Partial<Param> = {}): string {
  const x = { ...p, ...ubah };
  const q = new URLSearchParams();
  if (x.hari !== HARI_BAWAAN) q.set("hari", String(x.hari));
  if (x.pengguna) q.set("pengguna", String(x.pengguna));
  if (x.admin) q.set("admin", "1");
  if (x.rinci && !x.pengguna) {
    q.set("jenis", String(x.rinci.jenis));
    q.set("kunci", x.rinci.kunci);
    if (x.rinci.label) q.set("label", x.rinci.label);
  }
  if (x.lead !== "semua" && !x.pengguna) q.set("lead", x.lead);
  const s = q.toString();
  return s ? `/admin/analitik?${s}` : "/admin/analitik";
}

/** Tautan rincian "siapa saja" satu butir; langsung menggulir ke kartunya. */
const keRinci = (p: Param, rinci: Rinci) => `${tautan(p, { rinci })}#rincian`;

/** Waktu terakhir: "Hari ini 06.49" untuk hari ini (WIB), tanggal singkat untuk hari lain. */
function waktuTerakhir(detik: number): string {
  const kini = Math.floor(Date.now() / 1000);
  return kunciHariWib(detik) === kunciHariWib(kini) ? `Hari ini ${jamWib(detik)}` : waktuSingkatWib(detik, kini);
}

const SATUAN: Record<Jenis, string> = { 0: "kunjungan", 1: "klik", 2: "kali" };

const fmtTgl = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const fmtTglPendek = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", day: "numeric", month: "short" });
const HARI_MS = 86_400_000;

/** Rentang tanggal kunci 'YYYY-MM-DD' -> "9 Okt – 7 Nov 2026" (tahun awal ditulis bila berbeda). */
function rentang(awal: string, akhir: string): string {
  const a = new Date(`${awal}T00:00:00Z`);
  const b = new Date(`${akhir}T00:00:00Z`);
  return `${a.getUTCFullYear() === b.getUTCFullYear() ? fmtTglPendek.format(a) : fmtTgl.format(a)} – ${fmtTgl.format(b)}`;
}

/** Periode pembanding: jumlah hari yang sama tepat sebelum `awal`. */
function rentangLalu(awal: string, hari: number): string {
  const a = Date.parse(`${awal}T00:00:00Z`);
  const kunci = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return rentang(kunci(a - hari * HARI_MS), kunci(a - HARI_MS));
}

const desimal = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 1 });
const kapital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Label klik khusus dari pelacak (instrumentation-client.ts) -> teks ramah untuk admin. */
const LABEL_KHUSUS: Record<string, string> = {
  "(isi privat)": "Elemen berisi data pelanggan (label disamarkan)",
  "(tanpa label)": "Elemen tanpa teks/label",
};
const namaKlik = (label: string) => LABEL_KHUSUS[label] ?? (label || LABEL_KHUSUS["(tanpa label)"]);

const fmtHari = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "short" });
const fmtHariPanjang = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "long", day: "numeric", month: "short", year: "numeric" });

/** Label tanggal untuk grafik, dibuat di server supaya teks server & peramban identik saat hidrasi. */
const labelGrafik = (harian: RingkasanAnalitik["harian"]): TitikGrafik[] =>
  harian.map((t) => {
    const d = new Date(`${t.tanggal}T00:00:00Z`);
    return { ...t, pendek: fmtHari.format(d).replace(".", ""), panjang: fmtHariPanjang.format(d), tglBulan: fmtTglPendek.format(d) };
  });

export async function IsiAnalitik({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [, sp] = await Promise.all([requireStaf(), searchParams]);
  const p = bacaParam(sp);
  // Mode per pengguna selalu menyertakan admin: akun yang dipilih sendiri bisa saja akun admin.
  const [r, akun, rincian] = await Promise.all([
    ringkasanAnalitik({ hari: p.hari, userId: p.pengguna, sertakanAdmin: p.pengguna ? true : p.admin }),
    p.pengguna ? penggunaById(p.pengguna) : undefined,
    p.rinci ? rincianAnalitik({ hari: p.hari, sertakanAdmin: p.admin, ...p.rinci }) : undefined,
  ]);
  const perPengguna = p.pengguna !== null;
  // Kosong = tidak ada satu baris pun pada periode ini. Dicek dari daftar teratas (mencakup semua baris tiap jenis,
  // termasuk klik anonim), bukan dari total: total halaman/klik/fitur tidak menghitung anonim dan anonim hanya kunjungan.
  const kosong = r.halaman.length + r.klik.length + r.fitur.length === 0;
  const awal = r.hari[0];
  const akhir = r.hari.at(-1);

  return (
    <div className="space-y-5">
      {perPengguna && <KepalaPengguna p={p} akun={akun} />}

      {/* Satu baris saringan di atas semua yang disaringnya. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <nav aria-label="Pilih periode" className={`${kelasSegmen} self-start`}>
            {PERIODE_ANALITIK.map((h) => (
              <Link prefetch={false} key={h} href={tautan(p, { hari: h })} aria-current={p.hari === h ? "page" : undefined} className={kelasButir(p.hari === h)}>
                {h} hari
              </Link>
            ))}
          </nav>
          {awal && akhir && (
            <p className="t-ik text-muted">
              <span className="t-lk text-fg">{rentang(awal, akhir)}</span> · dibanding {rentangLalu(awal, p.hari)}
            </p>
          )}
        </div>
        {!perPengguna && <SakelarAdmin p={p} />}
      </div>

      {p.rinci && rincian && <RincianSiapa p={p} rinci={p.rinci} d={rincian} />}

      {!perPengguna && !modeMesin() && (
        <Suspense fallback={<div aria-hidden className="h-[420px] animate-denyut rounded-[20px] bg-subtle/60" />}>
          <LeadsAnalitik hari={p.hari} tahap={p.lead} tautan={(lead) => `${tautan(p, { lead, rinci: null })}#leads`} />
        </Suspense>
      )}

      {kosong ? (
        <Kosong p={p} perPengguna={perPengguna} r={r} />
      ) : (
        <>
          <KartuAngka r={r} hari={p.hari} perPengguna={perPengguna} />

          <GrafikHarian titik={labelGrafik(r.harian)} judul={`Aktivitas harian · ${p.hari} hari`} perPengguna={perPengguna} />
          <div className="space-y-5">
            <DaftarTop
              id="halaman"
              p={p}
              jenis={JENIS.halaman}
              judul="Halaman paling sering dikunjungi"
              baris={r.halaman}
              perPengguna={perPengguna}
              nama={(b) => namaHalaman(b.kunci)}
              sub={(b) => <code className="font-mono">{b.kunci}</code>}
              kosong="Belum ada kunjungan halaman tercatat."
            />
            <DaftarTop
              id="klik"
              p={p}
              jenis={JENIS.klik}
              judul="Tombol & menu paling sering diklik"
              baris={r.klik}
              perPengguna={perPengguna}
              nama={(b) => namaKlik(b.label)}
              sub={(b) => <>di {namaHalaman(b.kunci)}</>}
              kosong="Belum ada klik tercatat."
            />
            <DaftarTop
              id="fitur"
              p={p}
              jenis={JENIS.fitur}
              judul="Fitur paling sering dipakai"
              baris={r.fitur}
              perPengguna={perPengguna}
              nama={(b) => namaFitur(b.kunci)}
              sub={(b) => (namaFitur(b.kunci) === b.kunci ? "belum ada nama ramah" : <code className="font-mono">{b.kunci}</code>)}
              kosong="Belum ada pemakaian fitur tercatat (disimpan saat aksi di server berhasil)."
            />
          </div>
          {!perPengguna && <PenggunaTeraktif p={p} daftar={r.pengguna} />}
        </>
      )}

      <details>
        <summary data-analitik="Cara membaca analitik" className="t-lk cursor-pointer text-accent select-none">
          Cara membaca halaman ini
        </summary>
        <ul className="t-ik mt-2 max-w-2xl list-disc space-y-1 pl-4 text-muted">
          <li>
            Angka di atas = total {p.hari} hari terakhir (tanggal WIB), panah = naik/turun dibanding {p.hari} hari sebelumnya.
          </li>
          <li>
            <b className="t-lk text-fg">Pengguna aktif</b> = akun yang login dan memakai aplikasi minimal sekali dalam periode itu, bukan yang sedang
            online. <b className="t-lk text-fg">Sedang online</b> = ada aktivitas dalam 5 menit terakhir.
          </li>
          <li>
            <b className="t-lk text-fg">Halaman dibuka</b> = berapa kali halaman dibuka. <b className="t-lk text-fg">Klik</b> = semua klik tombol, tab, dan
            menu. <b className="t-lk text-fg">Fitur dipakai</b> = aksi yang berhasil, mis. tambah nomor atau simpan pengaturan.
          </li>
          <li>
            <b className="t-lk text-fg">Pengunjung belum login</b> = berapa kali landing page, halaman masuk, dan daftar dibuka oleh orang yang belum punya
            akun atau belum login.
          </li>
          {!perPengguna && (
            <li>
              <b className="t-lk text-fg">Perjalanan leads</b> = tiap lead mendapat tautan pribadi di pesannya, jadi kunjungan, pendaftaran, dan
              pembayarannya tercatat per orang. Akun juga dikenali dari nomor WhatsApp yang sama.
            </li>
          )}
          <li>Buka nama halaman, tombol, atau fitur untuk melihat siapa saja yang memakainya; buka nama akun untuk melihat semua aktivitas akun itu.</li>
          <li>
            Data masuk otomatis dengan jeda ±20 detik. Yang direkam hanya halaman, klik, dan fitur yang berhasil. Isi chat, teks yang diketik, dan data
            pelanggan tidak pernah direkam.
            {!perPengguna && (p.admin ? " Akun admin ikut dihitung." : " Akun admin tidak dihitung.")} Data disimpan {RETENSI_HARI} hari.
          </li>
        </ul>
      </details>
    </div>
  );
}

/** Sakelar "sertakan akun admin" berupa tautan (tanpa JavaScript); keadaannya tertulis untuk pembaca layar. */
function SakelarAdmin({ p }: { p: Param }) {
  return (
    <Link prefetch={false}
      href={tautan(p, { admin: !p.admin })}
      data-analitik="Sakelar sertakan akun admin"
      className="t-lk inline-flex min-h-9 items-center gap-2.5 self-start rounded-xl py-1 text-muted transition-colors hover:text-fg sm:self-auto"
    >
      <span aria-hidden className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${p.admin ? "bg-accent" : "bg-line-strong"}`}>
        <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white transition-transform ${p.admin ? "translate-x-5" : ""}`} />
      </span>
      Sertakan akun admin
      <span className="sr-only">{p.admin ? "(sekarang disertakan; buka untuk mengecualikan)" : "(sekarang tidak disertakan; buka untuk menyertakan)"}</span>
    </Link>
  );
}

/** Kepala mode per pengguna: siapa yang sedang dilihat + jalan ke halaman kelola akun dan kembali ke semua. */
function KepalaPengguna({ p, akun }: { p: Param; akun: BarisPengguna | undefined }) {
  const id = p.pengguna!;
  return (
    <section aria-label="Akun yang dilihat" className="kartu-bagian flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        <Avatar nama={akun ? akun.nama || akun.email : String(id)} />
        <div data-analitik-privat className="min-w-0">
          {akun ? (
            <>
              <p className="flex min-w-0 items-center gap-2">
                <span className="t-lb truncate">{akun.nama || "(tanpa nama)"}</span>
                {staf(akun.peran) && <LencanaAdmin peran={akun.peran} />}
              </p>
              <p className="t-in truncate text-muted">{akun.email}</p>
            </>
          ) : (
            <>
              <p className="t-lb">Akun #{id}</p>
              <p className="t-in text-muted">Akun tidak ditemukan (mungkin sudah dihapus); data analitiknya tetap ditampilkan.</p>
            </>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2.5">
        {akun && (
          <Link prefetch={false} href={`/admin/pengguna/${id}`} className="btn btn-ghost btn-kecil">
            Kelola pengguna <ChevronRight aria-hidden />
          </Link>
        )}
        <Link prefetch={false} href={tautan(p, { pengguna: null })} className="btn btn-ghost btn-kecil">
          <ArrowLeft aria-hidden /> Kembali ke semua
        </Link>
      </div>
    </section>
  );
}

function KartuAngka({ r, hari, perPengguna }: { r: RingkasanAnalitik; hari: number; perPengguna: boolean }) {
  const t = r.total;
  const pembanding = `${hari} hari sebelumnya`;
  const hariAktif = r.harian.filter((x) => x.aktif > 0 || x.halaman + x.klik + x.fitur > 0).length;
  const aktifHariIni = r.harian.at(-1)?.aktif ?? 0;
  // Pembagi rata-rata: per orang (semua akun) atau per hari aktif (mode per pengguna).
  const pembagi = perPengguna ? hariAktif : t.pengguna.kini;
  const rata = (n: number, satuan: string) =>
    pembagi > 0 ? `±${desimal(n / pembagi)} ${satuan} ${perPengguna ? "per hari aktif" : "per orang"}` : "belum ada yang aktif";
  const batang = (pilih: (x: RingkasanAnalitik["harian"][number]) => number, label: string) => (
    <BatangHari label={label} tinggi={70} data={emberHari(r.harian.map((x) => ({ tanggal: x.tanggal, nilai: pilih(x) })))} />
  );
  const teratas = r.fitur[0];
  const terakhir = Math.max(0, ...[...r.halaman, ...r.klik, ...r.fitur].map((b) => b.terakhir));
  const ubah = (x: { kini: number; lalu: number }, latar?: string) => <LencanaUbah kini={x.kini} lalu={x.lalu} pembanding={pembanding} latar={latar} />;

  return (
    <section aria-label={`Angka kunci ${hari} hari terakhir`} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <KartuGrafik
          latar="kuning"
          judul={perPengguna ? "Hari aktif" : "Pengguna aktif"}
          nilai={perPengguna ? angka(hariAktif) : angkaRingkas(t.pengguna.kini)}
          ket={perPengguna ? `dari ${angka(r.harian.length)} hari terakhir` : "akun yang memakai aplikasi"}
          kanan={!perPengguna && ubah(t.pengguna)}
        >
          <GarisIsi
            label={perPengguna ? "Aktivitas akun per hari" : "Akun aktif per hari"}
            data={r.harian.map((x) => (perPengguna ? x.halaman + x.klik + x.fitur : x.aktif))}
          />
        </KartuGrafik>
        <KartuGrafik latar="hijau" judul="Halaman dibuka" nilai={angkaRingkas(t.halaman.kini)} warnaNilai="text-accent-hover" ket={rata(t.halaman.kini, "kali")} kanan={ubah(t.halaman)}>
          {batang((x) => x.halaman, "Halaman dibuka")}
        </KartuGrafik>
        <KartuGrafik judul="Klik tombol & menu" nilai={angkaRingkas(t.klik.kini)} ket={rata(t.klik.kini, "klik")} kanan={ubah(t.klik)}>
          {batang((x) => x.klik, "Klik tombol dan menu")}
        </KartuGrafik>
        <KartuGrafik latar="putih" judul="Fitur dipakai" nilai={angkaRingkas(t.fitur.kini)} ket={teratas ? `paling sering: ${namaFitur(teratas.kunci)}` : "belum ada"} kanan={ubah(t.fitur, "bg-subtle")}>
          {batang((x) => x.fitur, "Fitur dipakai")}
        </KartuGrafik>
      </div>
      <dl className={`grid grid-cols-1 gap-3 ${perPengguna ? "" : "sm:grid-cols-3"}`}>
        {perPengguna ? (
          <Ringkas nama="Status sekarang" nilai={r.online > 0 ? <TitikOnline>Sedang online</TitikOnline> : terakhir > 0 ? `Terakhir aktif ${waktuTerakhir(terakhir)}` : "–"} />
        ) : (
          <>
            <Ringkas nama="Sedang online" ket="Ada aktivitas dalam 5 menit terakhir" nilai={<TitikOnline mati={r.online === 0}>{angka(r.online)}</TitikOnline>} />
            <Ringkas nama="Aktif hari ini" ket="Akun yang memakai aplikasi hari ini" nilai={angka(aktifHariIni)} />
            <Ringkas
              nama="Pengunjung belum login"
              ket="Landing page, halaman masuk, dan daftar dibuka tanpa login"
              nilai={
                <span className="flex items-center gap-3">
                  {ubah(t.anonim, "bg-subtle")}
                  {angkaRingkas(t.anonim.kini)}
                </span>
              }
            />
          </>
        )}
      </dl>
    </section>
  );
}

/** Angka tambahan sebagai kotak kecil. */
function Ringkas({ nama, ket, nilai }: { nama: string; ket?: string; nilai: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col rounded-[14px] bg-santan px-4 py-3.5">
      <dt className="t-ik text-muted">{nama}</dt>
      <dd className="t-k mt-1 tabular-nums">{nilai}</dd>
      {ket && <dd className="t-ik mt-1 text-muted">{ket}</dd>}
    </div>
  );
}

/** Penanda "sedang online": titik hijau berdenyut (abu-abu bila tidak ada yang online). */
function TitikOnline({ children, mati = false }: { children: ReactNode; mati?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className="relative grid size-2 place-items-center">
        {!mati && <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />}
        <span className={`relative inline-flex size-2 rounded-full ${mati ? "bg-line-strong" : "bg-accent"}`} />
      </span>
      {children}
      <span className="sr-only"> (ada aktivitas dalam 5 menit terakhir)</span>
    </span>
  );
}

function DaftarTop({
  id,
  p,
  jenis,
  judul,
  baris,
  perPengguna,
  nama,
  sub,
  kosong,
}: {
  id: string;
  p: Param;
  jenis: Jenis;
  judul: string;
  baris: BarisTop[];
  perPengguna: boolean;
  nama: (b: BarisTop) => string;
  sub: (b: BarisTop) => ReactNode;
  kosong: string;
}) {
  const satuan = SATUAN[jenis];
  const maks = Math.max(1, ...baris.map((b) => b.n));
  const total = baris.reduce((a, b) => a + b.n, 0);
  const idJudul = `judul-${id}`;
  const butir = (b: BarisTop, i: number) => {
    const teks = nama(b);
    const rinci: Rinci = { jenis, kunci: b.kunci, label: b.label };
    const aktif = p.rinci?.jenis === jenis && p.rinci.kunci === b.kunci && p.rinci.label === b.label;
    const lainnya = b.pengguna - b.siapa.length;
    return (
      <li key={`${b.kunci}|${b.label}`} className={`flex gap-3 border-b border-line py-3 ${aktif ? "bg-accent-soft/60" : ""}`}>
        <span className="t-lm w-6 shrink-0 pt-0.5 text-right text-faint tabular-nums">{i + 1}</span>
        <div className="min-w-0 flex-1">
          <div className="t-ln flex items-baseline justify-between gap-3">
            {perPengguna ? (
              <span className="truncate" title={teks}>
                {teks}
              </span>
            ) : (
              <Link prefetch={false}
                href={keRinci(p, rinci)}
                aria-current={aktif ? "true" : undefined}
                data-analitik={`${judul}: lihat siapa saja`}
                className="truncate hover:text-accent hover:underline"
                title={`${teks} · lihat siapa saja`}
              >
                {teks}
              </Link>
            )}
            <span className="shrink-0 tabular-nums">
              {angka(b.n)}
              <span className="sr-only"> {satuan}</span>
            </span>
          </div>
          <div aria-hidden className="mt-1.5 h-1.5 rounded-full bg-subtle">
            <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(2, (b.n / maks) * 100)}%` }} />
          </div>
          <div className="t-im mt-1 flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-faint">{sub(b)}</span>
            <span className="shrink-0 text-muted tabular-nums" title={`Terakhir ${waktuTerakhir(b.terakhir)}`}>
              {/* pengguna 0 = hanya pengunjung anonim (kolom pengguna tidak menghitung user_id 0). */}
              {perPengguna ? `terakhir ${waktuTerakhir(b.terakhir)}` : b.pengguna > 0 ? `${angka(b.pengguna)} pengguna` : "pengunjung anonim"}
            </span>
          </div>
          {/* Siapa saja: akun teratas untuk butir ini (nama = data pribadi: label klik analitik dari data-analitik). */}
          {!perPengguna && b.siapa.length > 0 && (
            <p data-analitik-privat className="t-im mt-1 flex min-w-0 flex-wrap items-baseline gap-x-1">
              <span className="text-faint">oleh</span>
              {b.siapa.map((s, j) => (
                <Fragment key={s.userId}>
                  <Link prefetch={false}
                    href={tautan(p, { pengguna: s.userId, rinci: null })}
                    data-analitik={`${judul}: buka pengguna`}
                    className="max-w-[11rem] truncate text-fg hover:text-accent hover:underline"
                  >
                    {s.nama}
                  </Link>
                  <span className="text-faint tabular-nums">
                    ({angka(s.n)}){j < b.siapa.length - 1 || lainnya > 0 ? "," : ""}
                  </span>
                </Fragment>
              ))}
              {lainnya > 0 && (
                <Link prefetch={false} href={keRinci(p, rinci)} data-analitik={`${judul}: lihat siapa saja`} className="t-lm text-accent hover:underline">
                  +{angka(lainnya)} lainnya
                </Link>
              )}
            </p>
          )}
        </div>
      </li>
    );
  };

  return (
    <section aria-labelledby={idJudul} className="min-w-0">
      <JudulBagian
        id={idJudul}
        judul={judul}
        teks={
          baris.length
            ? `${angka(total)} ${satuan} dari ${angka(baris.length)} butir${perPengguna ? "" : " · buka nama untuk melihat siapa saja"}`
            : "Belum ada data pada periode ini"
        }
      />
      {baris.length === 0 ? (
        <p className="kosong t-in text-muted">{kosong}</p>
      ) : (
        <>
          <ol>{baris.slice(0, TAMPIL_AWAL).map(butir)}</ol>
          {baris.length > TAMPIL_AWAL && (
            <details className="group">
              <summary
                data-analitik={`Tampilkan semua: ${judul}`}
                className="t-lk flex min-h-11 cursor-pointer list-none items-center gap-1 text-accent select-none [&::-webkit-details-marker]:hidden"
              >
                <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
                <span className="group-open:hidden">Tampilkan semua ({angka(baris.length)})</span>
                <span className="hidden group-open:inline">Sembunyikan</span>
              </summary>
              <ol start={TAMPIL_AWAL + 1}>
                {baris.slice(TAMPIL_AWAL).map((b, i) => butir(b, i + TAMPIL_AWAL))}
              </ol>
            </details>
          )}
        </>
      )}
    </section>
  );
}

/** Judul rincian satu butir. */
function judulRinci(r: Rinci): { utama: string; sub: string } {
  if (r.jenis === JENIS.halaman) return { utama: namaHalaman(r.kunci), sub: `Kunjungan halaman ${r.kunci}` };
  if (r.jenis === JENIS.klik) return { utama: `Klik “${namaKlik(r.label)}”`, sub: `di ${namaHalaman(r.kunci)} (${r.kunci})` };
  return { utama: namaFitur(r.kunci), sub: `Pemakaian fitur · ${r.kunci}` };
}

const KOLOM_RINCI = "sm:grid-cols-[2rem_minmax(0,1fr)_5.5rem_5.5rem_8.5rem_4.5rem]";

/**
 * Siapa saja yang membuka halaman / mengeklik / memakai fitur yang dipilih: semua akun (sampai 500), terbanyak dulu.
 * Satu daftar responsif (bukan tabel + kartu terpisah) supaya isinya tidak dirender dua kali.
 */
function RincianSiapa({ p, rinci, d }: { p: Param; rinci: Rinci; d: RincianAnalitik }) {
  const j = judulRinci(rinci);
  const satuan = SATUAN[rinci.jenis];
  const label = (u: RincianAnalitik["daftar"][number]) => u.nama || u.email || `Akun #${u.userId}`;
  return (
    <section id="rincian" aria-labelledby="judul-rincian" className="kartu-bagian scroll-mt-24">
      <div className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 id="judul-rincian" className="t-k break-words">
            {j.utama}
          </h2>
          <p className="t-in mt-0.5 break-words text-muted">
            Siapa saja dalam {p.hari} hari · {j.sub}
          </p>
          <p className="t-ik mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted">
            <span>
              <b className="t-lk text-fg tabular-nums">{angka(d.n)}</b> {satuan}
            </span>
            <span>
              <b className="t-lk text-fg tabular-nums">{angka(d.pengguna)}</b> pengguna
            </span>
            {d.anonim > 0 && (
              <span>
                <b className="t-lk text-fg tabular-nums">{angka(d.anonim)}</b> oleh pengunjung belum login
              </span>
            )}
          </p>
        </div>
        <Link prefetch={false} href={tautan(p, { rinci: null })} data-analitik="Tutup rincian siapa saja" className="btn btn-ghost btn-kecil shrink-0 self-start">
          <X aria-hidden /> Tutup
        </Link>
      </div>
      {d.daftar.length === 0 ? (
        <p className="kosong t-in text-muted">
          {d.anonim > 0 ? "Hanya dilakukan pengunjung yang belum login pada periode ini." : "Belum ada akun yang melakukannya pada periode ini."}
        </p>
      ) : (
        <>
          <div aria-hidden className={`t-ik hidden gap-x-3 border-b border-line py-2.5 text-muted sm:grid ${KOLOM_RINCI}`}>
            <span className="text-right">#</span>
            <span>Akun</span>
            <span className="text-right">{kapital(satuan)}</span>
            <span className="text-right">Hari aktif</span>
            <span>Terakhir</span>
            <span />
          </div>
          <ol data-analitik-privat aria-label={`Akun yang ${rinci.jenis === JENIS.fitur ? "memakai" : rinci.jenis === JENIS.klik ? "mengeklik" : "membuka"} ${j.utama}`} >
            {d.daftar.map((u, i) => (
              <li key={u.userId} className={`grid min-h-[76px] grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 border-b border-line py-3 ${KOLOM_RINCI}`}>
                <span className="t-lm text-right text-faint tabular-nums">{i + 1}</span>
                <Link prefetch={false} href={tautan(p, { pengguna: u.userId, rinci: null })} data-analitik="Rincian siapa saja: buka pengguna" className="group/akun min-w-0">
                  <span className="flex items-center gap-1.5">
                    <span className="t-ln truncate group-hover/akun:text-accent group-hover/akun:underline">{label(u)}</span>
                    {staf(u.peran) && <LencanaAdmin peran={u.peran} />}
                  </span>
                  {u.nama && u.email && <span className="t-ik block truncate text-muted">{u.email}</span>}
                </Link>
                <span className="t-ln text-right tabular-nums">
                  {angka(u.n)}
                  <span className="t-im text-muted sm:hidden"> {satuan}</span>
                </span>
                <span className="t-ik hidden text-right tabular-nums sm:block">{angka(u.hariAktif)}</span>
                <span className="t-ik hidden whitespace-nowrap text-muted tabular-nums sm:block">{waktuTerakhir(u.terakhir)}</span>
                <span className="hidden text-right sm:block">
                  {u.email ? (
                    <Link prefetch={false} href={`/admin/pengguna/${u.userId}`} data-analitik="Rincian siapa saja: kelola" className="t-lk text-accent hover:underline">
                      Kelola<span className="sr-only"> {label(u)}</span>
                    </Link>
                  ) : (
                    <span className="t-im text-faint">terhapus</span>
                  )}
                </span>
                <span className="t-im col-span-2 col-start-2 text-muted sm:hidden">
                  {angka(u.hariAktif)} hari aktif · terakhir {waktuTerakhir(u.terakhir)}
                </span>
              </li>
            ))}
          </ol>
          {d.terpotong && <p className="t-ik py-3 text-muted">Ditampilkan {angka(d.daftar.length)} akun teratas.</p>}
        </>
      )}
    </section>
  );
}

const ANALITIK_LIHAT = "Pengguna paling aktif: lihat analitik";

/** 20 akun paling aktif: kartu di HP, tabel di layar lebar. Nama akun membuka mode per pengguna. */
function PenggunaTeraktif({ p, daftar }: { p: Param; daftar: PenggunaAktif[] }) {
  const label = (u: PenggunaAktif) => u.nama || u.email || `Akun #${u.userId}`;
  const keAnalitik = (u: PenggunaAktif) => tautan(p, { pengguna: u.userId });
  return (
    <section aria-labelledby="judul-teraktif" className="min-w-0">
      <JudulBagian id="judul-teraktif" judul="Pengguna paling aktif" teks="Diurutkan dari jumlah aktivitas. Buka nama akun untuk melihat analitik akun itu saja." />
      {daftar.length === 0 ? (
        <p className="kosong t-in text-muted">Belum ada akun yang aktif pada periode ini.</p>
      ) : (
        <>
          {/* HP & tablet: baris per akun (tabel lebar memaksa geser ke samping). */}
          {/* Email & nama akun = data pribadi: label klik analitik diambil dari data-analitik, bukan teks tautan. */}
          <ol data-analitik-privat className="xl:hidden">
            {daftar.map((u, i) => (
              <li key={u.userId} className="flex gap-3 border-b border-line py-3">
                <span className="t-lm w-6 shrink-0 pt-1 text-right text-faint tabular-nums">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <Link prefetch={false} href={keAnalitik(u)} data-analitik={ANALITIK_LIHAT} className="min-w-0 rounded-md hover:text-accent">
                      <span className="flex items-center gap-1.5">
                        <span className="t-lb truncate">{label(u)}</span>
                        {staf(u.peran) && <LencanaAdmin peran={u.peran} />}
                      </span>
                      {u.nama && u.email && <span className="t-ik block truncate text-muted">{u.email}</span>}
                    </Link>
                    <span className="t-im shrink-0 text-faint tabular-nums">{waktuTerakhir(u.terakhir)}</span>
                  </div>
                  <p className="t-ik mt-1 text-muted tabular-nums">
                    {angkaRingkas(u.halaman)} halaman · {angkaRingkas(u.klik)} klik · {angkaRingkas(u.fitur)} fitur · {angka(u.hariAktif)} hari aktif
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <div data-analitik-privat className="hidden xl:block">
            <table className="w-full table-fixed text-left">
              <caption className="sr-only">Pengguna paling aktif</caption>
              <thead className="t-ik text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="w-9 py-2.5 font-normal">
                    <span className="sr-only">Peringkat</span>#
                  </th>
                  <th scope="col" className="py-2.5 font-normal">Akun</th>
                  <th scope="col" className="w-24 py-2.5 text-right font-normal">Halaman</th>
                  <th scope="col" className="w-20 py-2.5 text-right font-normal">Klik</th>
                  <th scope="col" className="w-20 py-2.5 text-right font-normal">Fitur</th>
                  <th scope="col" className="w-24 py-2.5 text-right font-normal">Hari aktif</th>
                  <th scope="col" className="w-36 py-2.5 pl-5 font-normal">Terakhir aktif</th>
                  <th scope="col" className="w-16 py-2.5">
                    <span className="sr-only">Tindakan</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {daftar.map((u, i) => (
                  <tr key={u.userId} className="h-[76px] border-b border-line">
                    <td className="t-lm text-faint tabular-nums">{i + 1}</td>
                    <td className="pr-3">
                      <Link prefetch={false} href={keAnalitik(u)} data-analitik={ANALITIK_LIHAT} className="group/akun block min-w-0">
                        <span className="flex items-center gap-1.5">
                          <span className="t-ln truncate group-hover/akun:text-accent group-hover/akun:underline">{label(u)}</span>
                          {staf(u.peran) && <LencanaAdmin peran={u.peran} />}
                        </span>
                        {u.nama && u.email && <span className="t-ik block truncate text-muted">{u.email}</span>}
                      </Link>
                    </td>
                    <td className="t-ik text-right tabular-nums">{angka(u.halaman)}</td>
                    <td className="t-ik text-right tabular-nums">{angka(u.klik)}</td>
                    <td className="t-ik text-right tabular-nums">{angka(u.fitur)}</td>
                    <td className="t-ik text-right tabular-nums">{angka(u.hariAktif)}</td>
                    <td className="t-ik pl-5 text-muted tabular-nums">{waktuTerakhir(u.terakhir)}</td>
                    <td className="text-right">
                      {u.email ? (
                        <Link prefetch={false} href={`/admin/pengguna/${u.userId}`} data-analitik="Pengguna paling aktif: kelola" className="t-lk text-accent hover:underline">
                          Kelola<span className="sr-only"> {label(u)}</span>
                        </Link>
                      ) : (
                        <span className="t-im text-faint">terhapus</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function LencanaAdmin({ peran }: { peran: string | null }) {
  return <span className="t-lm inline-flex h-6 shrink-0 items-center rounded-lg bg-accent-soft px-2 text-accent-hover">{labelPeran(peran)}</span>;
}

/** Keadaan kosong: menjelaskan bahwa pencatatan berjalan otomatis + jalan pintas ke periode/saringan yang lebih luas. */
function Kosong({ p, perPengguna, r }: { p: Param; perPengguna: boolean; r: RingkasanAnalitik }) {
  const t = r.total;
  const lalu = t.halaman.lalu + t.klik.lalu + t.fitur.lalu + t.anonim.lalu;
  const lebihPanjang = PERIODE_ANALITIK.find((h) => h > p.hari);
  return (
    <section className="kartu-bagian">
      <h2 className="t-k">Belum ada data analitik pada periode ini</h2>
      <p className="t-in mt-1.5 max-w-2xl text-muted">
        {perPengguna
          ? "Akun ini belum membuka halaman, mengeklik, atau memakai fitur dalam periode yang dipilih."
          : "Pencatatan berjalan otomatis: setiap halaman yang dibuka, tombol yang diklik, dan fitur yang dipakai pengguna akan muncul di sini dalam beberapa detik. Tidak ada yang perlu dinyalakan."}
        {lalu > 0 && ` Periode sebelumnya tercatat ${angka(lalu)} aktivitas.`}
      </p>
      <div className="mt-5 flex flex-wrap gap-2.5">
        {lebihPanjang && (
          <Link prefetch={false} href={tautan(p, { hari: lebihPanjang })} className="btn btn-ghost">
            Lihat {lebihPanjang} hari
          </Link>
        )}
        {!perPengguna && !p.admin && (
          <Link prefetch={false} href={tautan(p, { admin: true })} className="btn btn-ghost">
            Sertakan akun admin
          </Link>
        )}
      </div>
    </section>
  );
}

/** Kerangka saat data dimuat: bentuk & tinggi mengikuti isi supaya tidak ada lompatan tata letak. */
export function KerangkaAnalitik() {
  return (
    <div className="space-y-5">
      <p role="status" className="sr-only">
        Memuat data analitik…
      </p>
      <div aria-hidden className="space-y-5">
        <div className="h-11 animate-denyut rounded-xl bg-subtle sm:w-64" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-[212px] animate-denyut rounded-[20px] bg-kunyit-soft" />
          <div className="h-[212px] animate-denyut rounded-[20px] bg-accent-soft/60" />
          <div className="h-[212px] animate-denyut rounded-[20px] bg-santan" />
          <div className="h-[212px] animate-denyut rounded-[20px] bg-subtle/60" />
        </div>
        <div className="h-[470px] animate-denyut rounded-[20px] bg-subtle/60" />
        <div>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="mt-4 h-16 animate-denyut border-b border-line" />
          ))}
        </div>
      </div>
    </div>
  );
}
