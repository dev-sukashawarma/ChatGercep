import "server-only";
import { JENIS } from "../analitik-def";
import { awalHariWib } from "../crm-def";
import { db, sekarang } from "../db";
import type { KodeLeads } from "./def";
import { kodeLeadSah } from "./tautan";

/**
 * Perjalanan lead dari Google Maps: disapa -> buka landing page -> buka form daftar -> punya akun -> bayar. Kunjungan
 * dicatat dari kiriman analitik browser (jadi robot pratinjau tautan tidak terhitung), dikenali dari cookie tautan
 * pribadinya (tautan.ts). Tabel leads_jejak: satu baris per hal berbeda per lead, bukan per kejadian.
 */

/** Kembali membuka setelah diam selama ini = kunjungan baru. */
const JEDA_KUNJUNGAN = 1800;

export interface KejadianLead {
  jenis: 0 | 1;
  halaman: string;
  label: string;
}

/** Dicatat di latar, tidak pernah melempar. Kode yang tidak dikenal tidak menulis apa pun. */
export async function catatKunjunganLead(kode: string, kejadian: KejadianLead[], kini = sekarang()): Promise<void> {
  if (!kodeLeadSah(kode) || !kejadian.length) return;
  const gabung = new Map<string, KejadianLead & { n: number }>();
  for (const k of kejadian) {
    const kunci = `${k.jenis}|${k.halaman}|${k.label}`;
    const ada = gabung.get(kunci);
    if (ada) ada.n++;
    else gabung.set(kunci, { ...k, n: 1 });
  }
  const b = [...gabung.values()];
  try {
    const sql = await db();
    await sql`
      WITH l AS (
        -- Tautannya dibuka = pesannya sampai, juga bila hasil kirimnya dulu tidak pasti.
        UPDATE leads SET status = CASE WHEN status = 'gagal' THEN 'terkirim' ELSE status END, galat = CASE WHEN status = 'gagal' THEN NULL ELSE galat END,
               disapa_pada = COALESCE(disapa_pada, kirim_pada, ${kini}::bigint), kunjung_pada = COALESCE(kunjung_pada, ${kini}::bigint), kunjung_terakhir = GREATEST(kunjung_terakhir, ${kini}::bigint),
               kunjung_n = kunjung_n + CASE WHEN kunjung_terakhir IS NULL OR ${kini}::bigint - kunjung_terakhir > ${JEDA_KUNJUNGAN} THEN 1 ELSE 0 END
         WHERE kode = ${kode} RETURNING id)
      INSERT INTO leads_jejak AS j (lead_id, jenis, halaman, label, n, pertama, terakhir)
      SELECT l.id, x.jenis, x.halaman, x.label, x.n, ${kini}, ${kini}
        FROM l, unnest(${b.map((x) => x.jenis)}::int2[], ${b.map((x) => x.halaman)}::text[], ${b.map((x) => x.label)}::text[], ${b.map((x) => x.n)}::int4[]) AS x(jenis, halaman, label, n)
      ON CONFLICT (lead_id, jenis, halaman, label) DO UPDATE SET n = j.n + EXCLUDED.n, terakhir = EXCLUDED.terakhir`;
  } catch (e) {
    console.warn("[leads] kunjungan tidak tercatat:", e instanceof Error ? e.message : e);
  }
}

/** Akun baru dibuat di peramban yang membuka tautan pribadi lead. Gagal = diabaikan: pendaftaran tidak boleh terganggu. */
export async function hubungkanLead(userId: number, kode: string | undefined | null): Promise<void> {
  if (!kodeLeadSah(kode)) return;
  try {
    const sql = await db();
    await sql`UPDATE leads SET user_id = ${userId} WHERE kode = ${kode} AND user_id IS NULL`;
  } catch (e) {
    console.warn("[leads] akun tidak terhubung ke lead:", e instanceof Error ? e.message : e);
  }
}

// ---------- Untuk panel admin ----------

export interface CorongLeads {
  disapa: number;
  dibaca: number;
  dibalas: number;
  /** Membuka landing page dari tautannya. */
  buka: number;
  /** Membuka halaman daftar atau masuk. */
  form: number;
  akun: number;
  bayar: number;
  /** Total pembayaran lunas dari akun mereka (Rp), termasuk perpanjangan. */
  uang: number;
  /** Membuka landing page tetapi belum punya akun. */
  lihat: number;
}
export const TAHAP_LEADS = ["semua", "lihat", "akun", "bayar"] as const;
export type TahapLeads = (typeof TAHAP_LEADS)[number];

export interface PengunjungLead {
  id: number;
  nama: string;
  kategori: string | null;
  kota: string | null;
  telepon: string;
  templat: KodeLeads | null;
  kunjungN: number;
  kunjungTerakhir: number | null;
  /** Halaman dan tombol yang paling sering dibuka, terbanyak dulu. */
  jejak: { jenis: 0 | 1; halaman: string; label: string; n: number }[] | null;
  userId: number | null;
  daftarPada: number | null;
  uang: number;
  paket: string | null;
}

const awalPeriode = (hari: number, kini: number): number => awalHariWib(kini) - (hari - 1) * 86400;

type Sql = Awaited<ReturnType<typeof db>>;
/** Lead yang pesannya terkirim di periode ini + akunnya: dari tautan pribadi, atau nomor WhatsApp yang sama. */
const dasar = (sql: Sql, awal: number) => sql`
  FROM leads l
  LEFT JOIN LATERAL (
    SELECT u.id, u.created_at FROM users u WHERE u.id = l.user_id
    UNION ALL
    SELECT u.id, u.created_at FROM users u WHERE l.user_id IS NULL AND u.telepon = l.telepon AND u.created_at >= l.disapa_pada
    LIMIT 1) u ON TRUE
  LEFT JOIN LATERAL (
    SELECT COALESCE(SUM(jumlah), 0)::bigint AS uang, (array_agg(nama_paket ORDER BY dibayar DESC NULLS LAST))[1] AS paket
      FROM transaksi WHERE user_id = u.id AND status = 'lunas' AND jumlah > 0) t ON TRUE
 WHERE l.disapa_pada >= ${awal} AND l.status <> 'gagal'`;

export async function corongLeads(hari: number, kini = sekarang()): Promise<{ total: CorongLeads; templat: (CorongLeads & { kode: KodeLeads })[] }> {
  const sql = await db();
  const b = await sql<(CorongLeads & { kode: KodeLeads | null; semua: number })[]>`
    WITH d AS (
      SELECT l.templat, l.ack, l.balas_pada, l.kunjung_pada, u.id AS akun, t.uang,
             EXISTS (SELECT 1 FROM leads_jejak j WHERE j.lead_id = l.id AND j.jenis = ${JENIS.halaman} AND j.halaman IN ('/daftar', '/login')) AS form
        ${dasar(sql, awalPeriode(hari, kini))})
    SELECT templat AS kode, GROUPING(templat) AS semua, COUNT(*)::int AS disapa, COUNT(*) FILTER (WHERE ack = 4)::int AS dibaca, COUNT(balas_pada)::int AS dibalas,
           COUNT(kunjung_pada)::int AS buka, COUNT(*) FILTER (WHERE form)::int AS form, COUNT(akun)::int AS akun,
           COUNT(*) FILTER (WHERE uang > 0)::int AS bayar, COALESCE(SUM(uang), 0)::bigint AS uang,
           COUNT(*) FILTER (WHERE kunjung_pada IS NOT NULL AND akun IS NULL)::int AS lihat
      FROM d GROUP BY GROUPING SETS ((templat), ())`;
  const ambil = (x?: CorongLeads): CorongLeads => ({
    disapa: x?.disapa ?? 0, dibaca: x?.dibaca ?? 0, dibalas: x?.dibalas ?? 0, buka: x?.buka ?? 0, form: x?.form ?? 0,
    akun: x?.akun ?? 0, bayar: x?.bayar ?? 0, uang: x?.uang ?? 0, lihat: x?.lihat ?? 0,
  });
  return {
    total: ambil(b.find((x) => x.semua === 1)),
    templat: b.flatMap((x) => (x.semua === 0 && x.kode ? [{ ...ambil(x), kode: x.kode }] : [])).sort((a, c) => c.disapa - a.disapa),
  };
}

export const MAKS_PENGUNJUNG = 50;
/** Orang-orangnya, terbaru dulu. Jejak halaman hanya diambil untuk baris yang tampil. */
export async function pengunjungLeads(hari: number, tahap: TahapLeads, kini = sekarang()): Promise<PengunjungLead[]> {
  const sql = await db();
  const saring =
    tahap === "lihat" ? sql`AND l.kunjung_pada IS NOT NULL AND u.id IS NULL` : tahap === "akun" ? sql`AND u.id IS NOT NULL` : tahap === "bayar" ? sql`AND t.uang > 0` : sql`AND (l.kunjung_pada IS NOT NULL OR u.id IS NOT NULL)`;
  const b = await sql<PengunjungLead[]>`
    WITH p AS (
      SELECT l.id, l.nama, l.kategori, l.kota, l.telepon, l.templat, l.kunjung_n AS "kunjungN", l.kunjung_terakhir AS "kunjungTerakhir",
             u.id AS "userId", u.created_at AS "daftarPada", t.uang, t.paket, GREATEST(l.kunjung_terakhir, u.created_at) AS urut
        ${dasar(sql, awalPeriode(hari, kini))} ${saring}
       ORDER BY urut DESC, l.id DESC LIMIT ${MAKS_PENGUNJUNG})
    SELECT p.*, j.jejak FROM p LEFT JOIN LATERAL (
      SELECT json_agg(json_build_object('jenis', x.jenis, 'halaman', x.halaman, 'label', x.label, 'n', x.n) ORDER BY x.jenis, x.n DESC, x.pertama) AS jejak
        FROM (SELECT *, row_number() OVER (PARTITION BY jenis ORDER BY n DESC, pertama) AS i FROM leads_jejak WHERE lead_id = p.id) x WHERE x.i <= 4) j ON TRUE
     ORDER BY p.urut DESC, p.id DESC`;
  return [...b];
}
