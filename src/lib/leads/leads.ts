import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { type Tx, db, getSetting, sekarang, setSetting, transaksi } from "../db";
import { awalHariWib } from "../crm-def";
import { batalkanKiriman, daftarKiriman, konfirmasiKiriman } from "../konteks-luar";
import { daftarPaket } from "../langganan";
import { kirimNotifAdmin } from "../notifikasi";
import { type Nomor, nomorById } from "../numbers";
import { PenggunaError } from "../pengguna";
import { dengar } from "../peristiwa";
import { uang } from "../format";
import { kirimTemplat, jalurSesi } from "../wa";
import {
  ARAHAN_LEADS,
  BATAS_GOOGLE_BULAN,
  JEDA_PENGINGAT_HARI,
  KODE_LEADS,
  KODE_PEMBUKA,
  type KodeLeads,
  type Lead,
  PILIHAN_MAKS,
  type SetelanLeads,
  type StatusCari,
  type StatusLead,
  TEMPLAT_LEADS,
  FOOTER_LEADS,
  contohTemplat,
  jenisUsaha,
  nilaiLeads,
  pilihPembuka,
  uraiSetelan,
} from "./def";
import { isiTombolLead, kodeLeadBaru } from "./tautan";
import { GalatMaps, type UsahaMaps, cariKota, daftarKecamatan, kunciMaps, sapuMaps } from "./maps";

/**
 * Cari Leads untuk ChatGerCep sendiri (admin): usaha dari Google Maps -> template pembuka dari nomor CS yang memakai
 * WhatsApp resmi (SendWia) -> balasannya dijawab AI di chat yang sama.
 *
 *   - Yang menjawab adalah AI nomor CS. Pembukanya didaftarkan lebih dulu (konteks-luar.ts, sumber "maps"), jadi balasan
 *     sependek "mau" dipahami sebagai "ya, tunjukkan untuk usaha saya".
 *   - Tidak pernah lewat nomor QR: chat duluan dari nomor biasa berisiko diblokir WhatsApp.
 *   - Pengaman: bawaan MATI, jam kerja WIB, batas per hari, jarak acak, satu nomor satu pembuka (paling banyak satu
 *     pengingat), pengguna & orang yang pernah chat dilewati, "stop" dihormati selamanya, dan rem otomatis bila banyak
 *     yang gagal atau menolak. Kiriman yang hasilnya tidak pasti tidak pernah diulang.
 *   - Dua sumber lead: antrean pilihan admin (sakelar `aktif`) dan yang dicari sendiri tiap hari (`otomatis`, otomatis.ts).
 *   - Hemat: putaran tanpa pekerjaan hanya membaca memori.
 */
export const SUMBER_LEADS = "maps";
const KUNCI = "leads_kirim";
const KUNCI_REM = "leads_rem";
/** Sidik kunci SendWia yang terakhir dipasang: kunci di .env berganti = dipasang ulang. */
const KUNCI_SIDIK = "leads_sendwia_sidik";
const JEDA_SAMBUNG_MS = 10 * 60_000;
const PUTARAN_MS = 20_000;
const JARAK_MS: readonly [number, number] = [60_000, 180_000];
const REM_MIN = 10;
const REM_GAGAL = 0.3;
const REM_TOLAK = 0.15;
const UMUR_ACK_DTK = 3 * 86400;

interface Memori {
  timer: ReturnType<typeof setInterval> | null;
  mencari: boolean;
  /** Ada pencarian yang mungkin menunggu (dibaca sekali saat mulai, lalu diperbarui saat membuat pencarian). */
  adaCari: boolean;
  mengirim: boolean;
  kirimPada: number;
  tahan: string | null;
  /** Penyambungan nomor resmi dari .env: percobaan berikutnya (ms; Infinity = sudah beres) dan galat terakhirnya. */
  sambungPada: number;
  galatSambung: string | null;
  /** Id pesan WhatsApp milik leads: status kiriman nomor lain tidak menyentuh database. */
  wa: Set<string> | null;
  /** Hari (awal hari WIB) terakhir admin diberi tahu saldo habis. */
  kabarSaldo?: number;
}
const g = globalThis as unknown as { __leads?: Memori };
const m: Memori = (g.__leads ??= { timer: null, mencari: false, adaCari: true, mengirim: false, kirimPada: 0, tahan: null, sambungPada: 0, galatSambung: null, wa: null });

// ---------- Pencarian ----------

/** Awal bulan WIB (detik epoch): batas permintaan Google dihitung per bulan. */
function awalBulanWib(kini: number): number {
  const d = new Date((kini + 7 * 3600) * 1000);
  return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000) - 7 * 3600;
}
export async function pakaiGoogle(): Promise<number> {
  const sql = await db();
  const [r] = await sql<{ n: number }[]>`SELECT COALESCE(SUM(permintaan), 0)::int AS n FROM lead_cari WHERE dibuat >= ${awalBulanWib(sekarang())}`;
  return r.n;
}

export interface MasukanCari {
  jenis: string;
  kata: string;
  kota: string;
  kecamatan: string;
  maks: number;
}
export async function buatPencarian(adminId: number, d: MasukanCari): Promise<number> {
  if (!kunciMaps()) throw new PenggunaError("GOOGLE_PLACES_API_KEY belum dipasang di server.");
  const j = jenisUsaha(d.jenis);
  const kata = (j?.kueri ?? d.kata).replace(/\s+/g, " ").trim();
  if (kata.length < 3 || kata.length > 80) throw new PenggunaError("Pilih jenis usaha atau tulis kata kunci 3 sampai 80 huruf.");
  if (d.kota && !cariKota(d.kota)) throw new PenggunaError("Kota tidak dikenal.");
  if (d.kecamatan && !daftarKecamatan(d.kota).includes(d.kecamatan)) throw new PenggunaError("Kecamatan tidak dikenal untuk kota ini.");
  if (!(PILIHAN_MAKS as readonly number[]).includes(d.maks)) throw new PenggunaError("Jumlah leads tidak valid.");
  if ((await pakaiGoogle()) >= BATAS_GOOGLE_BULAN) throw new PenggunaError(`Batas ${BATAS_GOOGLE_BULAN.toLocaleString("id-ID")} permintaan Google bulan ini tercapai.`);
  const sql = await db();
  const [r] = await sql<{ id: number }[]>`
    INSERT INTO lead_cari (kata, jenis, kota, kecamatan, maks, admin_id, dibuat)
    SELECT ${kata}, ${j?.kode ?? null}, ${d.kota || null}, ${d.kecamatan || null}, ${d.maks}, ${adminId}, ${sekarang()}
     WHERE (SELECT COUNT(*) FROM lead_cari WHERE status IN ('antre', 'jalan')) < 5 RETURNING id`;
  if (!r) throw new PenggunaError("Masih ada 5 pencarian yang antre. Tunggu selesai dulu.");
  m.adaCari = true;
  void jalankanPencarian();
  return r.id;
}

export async function batalkanPencarian(id: number): Promise<void> {
  const sql = await db();
  await sql`UPDATE lead_cari SET status = 'batal', selesai = ${sekarang()} WHERE id = ${id} AND status IN ('antre', 'jalan')`;
}

interface BarisCari {
  id: number;
  kata: string;
  jenis: string | null;
  kota: string | null;
  kecamatan: string | null;
  maks: number;
  kursor: number;
  baru: number;
}
/** Kerjakan semua pencarian yang antre, satu per satu. Yang terpotong restart dilanjutkan dari kota terakhir. */
export async function jalankanPencarian(): Promise<void> {
  if (m.mencari || !m.adaCari || !kunciMaps()) return;
  m.mencari = true;
  try {
    const sql = await db();
    for (;;) {
      m.adaCari = false;
      const [c] = await sql<BarisCari[]>`
        UPDATE lead_cari SET status = 'jalan' WHERE id = (SELECT id FROM lead_cari WHERE status IN ('antre', 'jalan') ORDER BY id LIMIT 1)
        RETURNING id, kata, jenis, kota, kecamatan, maks, kursor, baru`;
      if (!c) return;
      let sisa = c.maks - c.baru;
      let galat: string | null = null;
      try {
        let pakai = await pakaiGoogle();
        await sapuMaps(c, {
          sebelum: async () => {
            if (pakai >= BATAS_GOOGLE_BULAN) {
              galat = "Berhenti: batas permintaan Google bulan ini tercapai.";
              return false;
            }
            const r = await sql`UPDATE lead_cari SET permintaan = permintaan + 1 WHERE id = ${c.id} AND status = 'jalan'`;
            pakai++;
            return r.count > 0;
          },
          simpan: async (u, dilihat) => {
            const n = await simpanUsaha(c, u.slice(0), sisa, dilihat);
            sisa -= n;
            return sisa > 0;
          },
          kotaSelesai: async (kursor) => void (await sql`UPDATE lead_cari SET kursor = ${kursor} WHERE id = ${c.id}`),
        });
      } catch (e) {
        if (!(e instanceof GalatMaps)) console.error("[leads] pencarian gagal:", e instanceof Error ? e.message : e);
        galat = e instanceof GalatMaps ? e.message : "Pencarian gagal. Coba lagi.";
      }
      await sql`UPDATE lead_cari SET status = ${galat ? "gagal" : "selesai"}, galat = ${galat}, selesai = ${sekarang()} WHERE id = ${c.id} AND status = 'jalan'`;
      m.adaCari = true;
    }
  } catch (e) {
    m.adaCari = true;
    console.error("[leads] antrean pencarian:", e instanceof Error ? e.message : e);
  } finally {
    m.mencari = false;
  }
}

/** Satu INSERT untuk satu halaman Google. Usaha / nomor yang sudah ada dilewati database. */
async function simpanUsaha(c: BarisCari, semua: UsahaMaps[], sisa: number, dilihat: number): Promise<number> {
  const perNomor = new Map(semua.map((u) => [u.telepon, u]));
  const t = sekarang();
  const baris = [...perNomor.values()].map((u) => ({
    place_id: u.placeId, cari_id: c.id, nama: u.nama, kategori: u.kategori, jenis: c.jenis, alamat: u.alamat, kota: u.kota,
    kecamatan: u.kecamatan, telepon: u.telepon, website: u.website, rating: u.rating, ulasan: u.ulasan, dibuat: t,
  }));
  return transaksi(async (tx) => {
    let n = 0;
    if (baris.length) {
      const ada = await tx<{ place_id: string; telepon: string }[]>`
        SELECT place_id, telepon FROM leads WHERE place_id = ANY(${baris.map((b) => b.place_id)}) OR telepon = ANY(${baris.map((b) => b.telepon)})`;
      const kenal = new Set(ada.flatMap((a) => [a.place_id, a.telepon]));
      const baru = baris.filter((b) => !kenal.has(b.place_id) && !kenal.has(b.telepon)).slice(0, sisa);
      if (baru.length) n = (await tx`INSERT INTO leads ${tx(baru)} ON CONFLICT DO NOTHING`).count;
    }
    await tx`UPDATE lead_cari SET dilihat = dilihat + ${dilihat}, baru = baru + ${n} WHERE id = ${c.id}`;
    return n;
  });
}

export interface Pencarian {
  id: number;
  kata: string;
  kota: string | null;
  kecamatan: string | null;
  maks: number;
  status: StatusCari;
  dilihat: number;
  baru: number;
  galat: string | null;
  dibuat: number;
}
export async function pencarianTerakhir(): Promise<Pencarian[]> {
  const sql = await db();
  return [...(await sql<Pencarian[]>`SELECT id, kata, kota, kecamatan, maks, status, dilihat, baru, galat, dibuat FROM lead_cari WHERE NOT otomatis ORDER BY id DESC LIMIT 5`)];
}

// ---------- Daftar ----------

const PER_HALAMAN = 25;
export type Saringan = { status: StatusLead | ""; cari: string; cariId: number | null };
const syarat = (sql: Tx | Awaited<ReturnType<typeof db>>, s: Saringan) => {
  const pola = `%${s.cari.replace(/[\\%_]/g, "\\$&")}%`;
  const digit = s.cari.replace(/\D/g, "").replace(/^0/, "62");
  return sql`TRUE
    ${s.status ? sql`AND l.status = ${s.status}` : sql``}
    ${s.cariId ? sql`AND l.cari_id = ${s.cariId}` : sql``}
    ${s.cari ? sql`AND (l.nama ILIKE ${pola} OR l.kota ILIKE ${pola}${digit.length >= 4 ? sql` OR l.telepon LIKE ${`${digit}%`}` : sql``})` : sql``}`;
};

export async function daftarLeads(s: Saringan, kursor?: number): Promise<{ daftar: Lead[]; berikut: number | null }> {
  const sql = await db();
  const b = await sql<Lead[]>`
    SELECT l.id, l.place_id AS "placeId", l.nama, l.kategori, l.kota, l.telepon, l.website, l.rating, l.ulasan, l.status, l.ack, l.galat,
           l.kirim_pada AS "kirimPada", l.balas_pada AS "balasPada", l.balasan, l.templat,
           l.kunjung_n AS "kunjungN", l.kunjung_terakhir AS "kunjungTerakhir", a.id IS NOT NULL AS daftar,
           a.id IS NOT NULL AND EXISTS (SELECT 1 FROM transaksi x WHERE x.user_id = a.id AND x.status = 'lunas' AND x.jumlah > 0) AS bayar
      FROM leads l LEFT JOIN LATERAL (
        SELECT u.id FROM users u WHERE u.id = l.user_id
        UNION ALL
        SELECT u.id FROM users u WHERE l.user_id IS NULL AND u.telepon = l.telepon AND u.created_at >= l.disapa_pada LIMIT 1) a ON TRUE
     WHERE ${syarat(sql, s)} ${kursor ? sql`AND l.id < ${kursor}` : sql``}
     ORDER BY l.id DESC LIMIT ${PER_HALAMAN + 1}`;
  const daftar = [...b.slice(0, PER_HALAMAN)];
  return { daftar, berikut: b.length > PER_HALAMAN ? daftar[daftar.length - 1].id : null };
}

export interface RingkasanLeads {
  semua: number;
  status: Record<StatusLead, number>;
  /** Pernah menerima pembuka. */
  disapa: number;
  dibalas: number;
  /** Membuka landing page dari tautan pribadinya. */
  buka: number;
  daftar: number;
}
export async function ringkasanLeads(): Promise<RingkasanLeads> {
  const sql = await db();
  const [per, [d]] = await Promise.all([
    sql<{ status: StatusLead; n: number; disapa: number; dibalas: number; buka: number }[]>`
      SELECT status, COUNT(*)::int AS n, COUNT(*) FILTER (WHERE wa_id IS NOT NULL)::int AS disapa, COUNT(balas_pada)::int AS dibalas, COUNT(kunjung_pada)::int AS buka FROM leads GROUP BY status`,
    sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM (
      SELECT l.id FROM leads l JOIN users u ON u.id = l.user_id
      UNION
      SELECT l.id FROM leads l JOIN users u ON u.telepon = l.telepon AND u.created_at >= l.disapa_pada WHERE l.disapa_pada IS NOT NULL) x`,
  ]);
  const status = { baru: 0, antre: 0, mengirim: 0, terkirim: 0, dibalas: 0, stop: 0, gagal: 0, lewati: 0 } as Record<StatusLead, number>;
  for (const p of per) status[p.status] = p.n;
  return {
    semua: per.reduce((n, p) => n + p.n, 0),
    status,
    disapa: per.reduce((n, p) => n + p.disapa, 0),
    dibalas: per.reduce((n, p) => n + p.dibalas, 0),
    buka: per.reduce((n, p) => n + p.buka, 0),
    daftar: d.n,
  };
}

/** Hasil tiap pembuka: berapa yang menerima dan berapa yang membalas. */
export async function hasilTemplat(): Promise<Partial<Record<KodeLeads, { kirim: number; balas: number }>>> {
  const sql = await db();
  const b = await sql<{ templat: KodeLeads; kirim: number; balas: number }[]>`
    SELECT templat, COUNT(*)::int AS kirim, COUNT(balas_pada) FILTER (WHERE status <> 'stop')::int AS balas FROM leads
     WHERE templat IS NOT NULL AND status <> 'gagal' GROUP BY templat`;
  return Object.fromEntries(b.map((x) => [x.templat, { kirim: x.kirim, balas: x.balas }]));
}

/** Antrekan / lewati / kembalikan. ids null = semua lead berstatus "baru" yang cocok dengan saringan (maksimal 500). */
export async function ubahLeads(aksi: "antre" | "lewati" | "kembali", ids: number[] | null, s: Saringan): Promise<number> {
  const sql = await db();
  const t = sekarang();
  const dari: StatusLead[] = aksi === "antre" ? ["baru"] : aksi === "lewati" ? ["baru", "antre"] : ["antre", "lewati"];
  const pilih = ids
    ? sql`SELECT l.id FROM leads l WHERE l.id = ANY(${ids}) AND l.status = ANY(${dari}) AND l.kirim_n = 0`
    : sql`SELECT l.id FROM leads l WHERE ${syarat(sql, { ...s, status: "baru" })} ORDER BY l.id DESC LIMIT 500`;
  const r = await sql`
    UPDATE leads SET status = ${aksi === "kembali" ? "baru" : aksi}, antre_pada = ${aksi === "antre" ? t : null}, galat = NULL WHERE id IN (${pilih})`;
  if (aksi === "antre") m.kirimPada = Math.min(m.kirimPada, Date.now());
  return r.count;
}

// ---------- Nomor pengirim & template ----------

/** Nomor CS ChatGerCep (GercepBot) yang menyapa sekaligus menjawab; null = belum ada nomor CS. */
export async function nomorLeads(): Promise<Nomor | null> {
  const { nomorCsChatGercep } = await import("../followup");
  const semua = await Promise.all([...(await nomorCsChatGercep())].sort((a, b) => a - b).map((id) => nomorById(id)));
  const ada = semua.filter((n): n is Nomor => !!n);
  return ada.find((n) => jalurSesi(n.sesi) === "resmi") ?? ada[0] ?? null;
}

export interface KesiapanLeads {
  nomor: { id: number; label: string; wa: string | null } | null;
  /** Nomor sudah memakai WhatsApp resmi lewat SendWia. */
  resmi: boolean;
  /** Kenapa penyambungan dari server gagal; null = tidak ada masalah / belum dicoba. */
  galatSambung: string | null;
  terhubung: boolean;
  saldo: number | null;
  biayaBulan: number;
  templat: Record<KodeLeads, { status: string; alasan: string | null } | null>;
}
export async function kesiapanLeads(): Promise<KesiapanLeads> {
  const n = await nomorLeads();
  const kosong: KesiapanLeads = { nomor: n ? { id: n.id, label: n.label, wa: n.wa_id } : null, resmi: false, galatSambung: m.galatSambung, terhubung: false, saldo: null, biayaBulan: 0, templat: { contoh: null, ramai: null, biaya: null, pengingat: null } };
  if (!n || jalurSesi(n.sesi) !== "resmi") return kosong;
  const { daftarTemplat, statusSendwia } = await import("../wa-resmi");
  const [s, t] = await Promise.all([statusSendwia(n.id).catch(() => null), daftarTemplat(n.id)]);
  if (!s) return kosong;
  const cari = (k: KodeLeads) => {
    const x = t.find((y) => y.nama === TEMPLAT_LEADS[k].nama);
    return x ? { status: x.status.toUpperCase(), alasan: x.alasan } : null;
  };
  return { ...kosong, resmi: true, terhubung: s.terhubung, saldo: s.saldo, biayaBulan: s.biaya, templat: { contoh: cari("contoh"), ramai: cari("ramai"), biaya: cari("biaya"), pengingat: cari("pengingat") } };
}

/** Pindahkan nomor CS ke WhatsApp resmi lewat SendWia. Nomor di SendWia harus nomor CS itu sendiri. */
async function sambungkanLeads(apiKey: string): Promise<string> {
  const n = await nomorLeads();
  if (!n) throw new PenggunaError("Nomor CS ChatGerCep belum ada. Pilih dulu di menu Follow-up WA.");
  const [{ pasangResmiSendwia }, { pilihAkun }] = await Promise.all([import("../wa-resmi"), import("../wa-resmi-sendwia")]);
  const a = await pilihAkun(apiKey.trim());
  if (n.wa_id && a.nomor !== n.wa_id) throw new PenggunaError(`Nomor di SendWia (+${a.nomor}) bukan nomor ${n.label} (+${n.wa_id}). Pakai API key milik nomor yang sama.`);
  await pasangResmiSendwia(n.id, { api_key: apiKey, setelan: {} });
  return n.label;
}

/**
 * Sambungkan nomor CS memakai SENDWIA_LEADS_API_KEY di .env server, lalu ajukan templatenya. Tidak ada kunci yang lewat
 * panel. Dijalankan saat server mulai; gagal = dicoba lagi tiap 10 menit. Sudah tersambung dengan kunci yang sama =
 * tidak melakukan apa pun, jadi restart tidak memasang ulang webhook.
 */
export async function sambungDariServer(): Promise<void> {
  if (Date.now() < m.sambungPada) return;
  const kunci = (process.env.SENDWIA_LEADS_API_KEY ?? "").trim();
  if (!kunci) {
    m.sambungPada = Infinity;
    m.galatSambung = "Kunci SendWia belum dipasang di server.";
    return;
  }
  m.sambungPada = Date.now() + JEDA_SAMBUNG_MS;
  try {
    await (await import("../wa-resmi")).muatResmi();
    const sidik = createHash("sha256").update(kunci).digest("hex").slice(0, 16);
    const n = await nomorLeads();
    if (!n || jalurSesi(n.sesi) !== "resmi" || (await getSetting(KUNCI_SIDIK)) !== sidik) {
      const label = await sambungkanLeads(kunci);
      await setSetting(KUNCI_SIDIK, sidik);
      console.info(`[leads] ${label} tersambung lewat WhatsApp resmi`);
    }
    m.galatSambung = null;
    m.sambungPada = Infinity;
    const { templat } = await kesiapanLeads();
    if (KODE_LEADS.some((k) => !templat[k] || templat[k].status === "GAGAL_AJU")) {
      const gagal = await ajukanTemplatLeads();
      console.info(`[leads] template diajukan ke Meta${gagal.length ? `, ${gagal.length} belum diterima: ${gagal.join("; ")}` : ""}`);
    }
  } catch (e) {
    const pesan = e instanceof Error ? e.message : String(e);
    if (m.sambungPada !== Infinity) m.galatSambung = pesan.slice(0, 300);
    console.error("[leads] menyambungkan nomor resmi:", pesan);
    return;
  }
  await siapkanFollowup();
  await (await import("../crm-wa")).ikutNomorCs();
}

/** Follow-up nomor CS memakai nomor & kunci yang sama: templatenya diajukan dan rem dari masa scan QR dilepas sekali. */
async function siapkanFollowup(): Promise<void> {
  try {
    const n = await nomorLeads();
    if (!n || jalurSesi(n.sesi) !== "resmi") return;
    const [{ pastikanTemplatCs }, { lepasRemMasaQr }] = await Promise.all([import("../followup-jalur"), import("../followup")]);
    await lepasRemMasaQr();
    const { diajukan, gagal } = await pastikanTemplatCs(n.id);
    if (diajukan) console.info(`[followup] ${diajukan} template diajukan ke Meta${gagal.length ? `, ${gagal.length} belum diterima: ${gagal.join("; ")}` : ""}`);
  } catch (e) {
    console.error("[followup] menyiapkan nomor resmi:", e instanceof Error ? e.message : e);
  }
}

export async function ajukanTemplatLeads(): Promise<string[]> {
  const n = await nomorLeads();
  if (!n || jalurSesi(n.sesi) !== "resmi") throw new PenggunaError("Nomor WhatsApp resmi belum tersambung.");
  const { simpanTemplat } = await import("../wa-resmi");
  const gagal: string[] = [];
  for (const k of KODE_LEADS) {
    const t = TEMPLAT_LEADS[k];
    const b = await simpanTemplat(n.id, { nama: t.nama, isi: t.isi, kategori: "MARKETING", contoh: contohTemplat(t), ekstra: { footer: FOOTER_LEADS, tombol: t.tombol } });
    if (b.status === "GAGAL_AJU" || b.status === "REJECTED") gagal.push(`${t.judul}: ${b.alasan ?? "ditolak"}`);
  }
  return gagal;
}
export async function segarkanTemplatLeads(): Promise<void> {
  const n = await nomorLeads();
  if (!n || jalurSesi(n.sesi) !== "resmi") throw new PenggunaError("Nomor WhatsApp resmi belum tersambung.");
  await (await import("../wa-resmi")).sinkronTemplat(n.id);
}

// ---------- Pengiriman ----------

export async function setelanLeads(): Promise<SetelanLeads> {
  try {
    return uraiSetelan(JSON.parse((await getSetting(KUNCI)) || "{}"));
  } catch {
    return uraiSetelan(null);
  }
}
/** Hanya yang disebut yang berubah: form pengiriman dan sakelar otomatis tidak saling menimpa. */
export async function simpanSetelanLeads(s: Partial<SetelanLeads>): Promise<SetelanLeads> {
  const lama = await setelanLeads();
  const baru = uraiSetelan({ ...lama, ...s });
  if ((s.aktif && baru.aktif) || (s.otomatis && baru.otomatis)) {
    const k = await kesiapanLeads();
    if (!k.resmi) throw new PenggunaError("Nomor WhatsApp resmi belum tersambung.");
    if (!KODE_PEMBUKA.some((x) => k.templat[x]?.status === "APPROVED")) throw new PenggunaError("Belum ada pesan pembuka yang disetujui Meta.");
    if (await remLeads()) await setSetting(KUNCI_REM, JSON.stringify({ lepas: sekarang() }));
  }
  await setSetting(KUNCI, JSON.stringify(baru));
  m.kirimPada = 0;
  m.tahan = null;
  return baru;
}

interface Rem {
  pada?: number;
  alasan?: string;
  lepas?: number;
}
async function bacaRem(): Promise<Rem> {
  try {
    return JSON.parse((await getSetting(KUNCI_REM)) || "{}") as Rem;
  } catch {
    return {};
  }
}
export async function remLeads(): Promise<string | null> {
  return (await bacaRem()).alasan ?? null;
}

interface Hari {
  terkirim: number;
  dibalas: number;
}
async function hariIni(): Promise<Hari> {
  const sql = await db();
  const [r] = await sql<Hari[]>`
    SELECT COUNT(*)::int AS terkirim, COUNT(*) FILTER (WHERE balas_pada >= kirim_pada)::int AS dibalas FROM leads WHERE kirim_pada >= ${awalHariWib(sekarang())}`;
  return r;
}
/** Pencarian otomatis hanya beberapa pesan sehari, jadi dinilai dari tujuh hari terakhir. */
async function periksaRem(): Promise<string | null> {
  const sql = await db();
  const { lepas = 0 } = await bacaRem();
  const kini = sekarang();
  const hitung = sql`COUNT(*)::int AS n, COUNT(*) FILTER (WHERE l.status = 'gagal')::int AS gagal, COUNT(*) FILTER (WHERE l.status = 'stop')::int AS tolak`;
  const [[hari], [pekan]] = await Promise.all([
    sql<{ n: number; gagal: number; tolak: number }[]>`SELECT ${hitung} FROM leads l WHERE l.kirim_pada > ${Math.max(kini - 86400, lepas)}`,
    sql<{ n: number; gagal: number; tolak: number }[]>`SELECT ${hitung} FROM leads l JOIN lead_cari c ON c.id = l.cari_id AND c.otomatis WHERE l.kirim_pada > ${Math.max(kini - 7 * 86400, lepas)}`,
  ]);
  for (const [r, lama] of [[hari, "24 jam"], [pekan, "7 hari"]] as const) {
    if (r.n < REM_MIN) continue;
    if (r.gagal / r.n >= REM_GAGAL) return `${r.gagal} dari ${r.n} pesan gagal dalam ${lama}`;
    if (r.tolak / r.n >= REM_TOLAK) return `${r.tolak} dari ${r.n} penerima minta berhenti dalam ${lama}`;
  }
  return null;
}

export interface StatusKirim {
  setelan: SetelanLeads;
  hari: Hari;
  rem: string | null;
  tahan: string | null;
}
export async function statusKirim(): Promise<StatusKirim> {
  const [setelan, hari, rem] = await Promise.all([setelanLeads(), hariIni(), remLeads()]);
  return { setelan, hari, rem, tahan: setelan.aktif || setelan.otomatis ? m.tahan : null };
}

export const jamWib = (): number => new Date(Date.now() + 7 * 3600_000).getUTCHours();
const tahan = (alasan: string | null, ms = 0): false => {
  m.tahan = alasan;
  if (ms) m.kirimPada = Date.now() + ms;
  return false;
};
/** Masalah di nomor, saldo, atau template kita: lead dikembalikan ke antrean dan semua kiriman menunggu. */
const MASALAH_KITA = /saldo|tidak terhubung|API key|Pembayaran Mandiri|Batas pengeluaran|template|jalur resmi|kuota/i;

interface LeadKirim {
  id: number;
  nama: string;
  kategori: string | null;
  jenis: string | null;
  kota: string | null;
  telepon: string;
  kirim_n: number;
  rating: number | null;
  ulasan: number | null;
  /** Waktu kirim sebelumnya (pengingat), dipulihkan bila kiriman ini batal. */
  kirim_pada: number | null;
}

/** Satu putaran: paling banyak satu pesan. true = terkirim. Diekspor untuk uji (jam bisa ditentukan). */
export async function putaranKirim(jam = jamWib()): Promise<boolean> {
  if (m.mengirim || Date.now() < m.kirimPada) return false;
  m.mengirim = true;
  try {
    const s = await setelanLeads();
    if (!s.aktif && !s.otomatis) return tahan(null);
    if (jam < s.jamMulai || jam >= s.jamAkhir) return tahan(`Di luar jam kirim (${s.jamMulai}.00–${s.jamAkhir}.00 WIB)`);
    const n = await nomorLeads();
    if (!n || jalurSesi(n.sesi) !== "resmi") return tahan("Nomor WhatsApp resmi belum tersambung", 5 * 60_000);
    if (!n.bot_aktif) return tahan(`Balasan AI di ${n.label} sedang mati`, 5 * 60_000);
    const [h, rem] = await Promise.all([hariIni(), periksaRem()]);
    if (rem) {
      await setSetting(KUNCI, JSON.stringify({ ...s, aktif: false, otomatis: false }));
      await setSetting(KUNCI_REM, JSON.stringify({ pada: sekarang(), alasan: rem }));
      await kirimNotifAdmin({
        jenis: "admin_crm",
        judul: { id: "Pengiriman ke leads dihentikan", en: "Lead messages stopped" },
        isi: { id: `${rem}. Cek template dan jenis usahanya sebelum menyalakan lagi.`, en: `${rem}. Review before turning it back on.` },
        tautan: "/admin/leads/kirim",
      });
      return tahan(null);
    }
    if (h.terkirim >= s.batasHari) return tahan(`Batas ${s.batasHari} pesan hari ini tercapai`);
    const ambil = await ambilLead(n, s);
    if (!ambil) return tahan(null, 60_000);
    return await kirimSatu(n, ambil);
  } catch (e) {
    console.error("[leads] pengiriman:", e instanceof Error ? e.message : e);
    return tahan("Gagal menyiapkan pengiriman", 60_000);
  } finally {
    m.mengirim = false;
  }
}

/**
 * Lead berikutnya: yang dicari otomatis didahulukan, lalu antrean pilihan admin bila sakelarnya menyala. Yang sudah
 * pengguna, pernah chat CS, atau pernah menolak dilewati di query yang sama.
 */
async function ambilLead(n: Nomor, s: SetelanLeads): Promise<LeadKirim | null> {
  return transaksi(async (tx) => {
    const kini = sekarang();
    const hanyaOtomatis = tx`AND EXISTS (SELECT 1 FROM lead_cari c WHERE c.id = l.cari_id AND c.otomatis)`;
    const giliran = [...(s.otomatis ? [true] : []), ...(s.aktif ? [false] : [])];
    for (let i = 0; i < 20 && giliran.length; i++) {
      const [l] = await tx<(LeadKirim & { alasan: string | null })[]>`
        SELECT l.id, l.nama, l.kategori, l.jenis, l.kota, l.telepon, l.kirim_n, l.kirim_pada, l.rating, l.ulasan,
               CASE WHEN EXISTS (SELECT 1 FROM users WHERE telepon = l.telepon) OR EXISTS (SELECT 1 FROM numbers WHERE wa_id = l.telepon OR teruskan_ke = l.telepon) THEN 'Sudah pengguna ChatGerCep'
                    WHEN EXISTS (SELECT 1 FROM percakapan WHERE number_id = ${n.id} AND telepon = l.telepon) THEN 'Pernah chat dengan CS'
                    WHEN EXISTS (SELECT 1 FROM crm_wa_chat WHERE telepon = l.telepon) THEN 'Sudah ada di CRM' END AS alasan
          FROM leads l WHERE l.status = 'antre' ${giliran[0] ? hanyaOtomatis : tx``} ORDER BY l.antre_pada, l.id LIMIT 1 FOR UPDATE OF l SKIP LOCKED`;
      if (!l) {
        giliran.shift();
        continue;
      }
      if (l.alasan) {
        await tx`UPDATE leads SET status = 'lewati', antre_pada = NULL, galat = ${l.alasan} WHERE id = ${l.id}`;
        continue;
      }
      await tx`UPDATE leads SET status = 'mengirim', kirim_pada = ${kini} WHERE id = ${l.id}`;
      return l;
    }
    if (!s.pengingat) return null;
    const [l] = await tx<LeadKirim[]>`
      SELECT id, nama, kategori, jenis, kota, telepon, kirim_n, kirim_pada, rating, ulasan FROM leads l
       WHERE status = 'terkirim' AND kirim_n = 1 AND ack >= 3 AND user_id IS NULL
         AND NOT EXISTS (SELECT 1 FROM users u WHERE u.telepon = l.telepon) AND kirim_pada BETWEEN ${kini - 14 * 86400} AND ${kini - JEDA_PENGINGAT_HARI * 86400} ${s.aktif ? tx`` : hanyaOtomatis}
       ORDER BY kirim_pada LIMIT 1 FOR UPDATE SKIP LOCKED`;
    if (l) await tx`UPDATE leads SET status = 'mengirim', kirim_pada = ${kini} WHERE id = ${l.id}`;
    return l ?? null;
  });
}

async function hargaMulai(): Promise<string> {
  const p = (await daftarPaket()).filter((x) => x.harga > 0).sort((a, b) => a.harga - b.harga)[0];
  return p ? `${uang(p.harga)} untuk ${p.durasi_hari} hari` : "harga terjangkau";
}

async function kirimSatu(n: Nomor, l: LeadKirim): Promise<boolean> {
  const sql = await db();
  const semula: StatusLead = l.kirim_n > 0 ? "terkirim" : "antre";
  const id = randomUUID();
  const j = jenisUsaha(l.jenis);
  try {
    const { daftarTemplat, siapkanTemplatKirim } = await import("../wa-resmi");
    const setuju = new Set((await daftarTemplat(n.id)).filter((x) => x.status.toUpperCase() === "APPROVED").map((x) => x.nama));
    const kode = l.kirim_n > 0 ? "pengingat" : pilihPembuka(l, KODE_LEADS.filter((k) => setuju.has(TEMPLAT_LEADS[k].nama)));
    if (!kode) throw new Error("Menunggu template disetujui Meta");
    const t = TEMPLAT_LEADS[kode];
    const variabel = nilaiLeads(l, await hargaMulai());
    // Tautan pribadi disimpan sebelum dikirim: orangnya bisa menekan tombol sebelum jawaban kirim sampai ke sini.
    const [{ kode: kodeTautan }] = await sql<{ kode: string }[]>`UPDATE leads SET kode = COALESCE(kode, ${kodeLeadBaru()}) WHERE id = ${l.id} RETURNING kode`;
    const kirim = { nama: t.nama, bahasa: "id", variabel, tombol: isiTombolLead(kode, kodeTautan) };
    const { teks } = await siapkanTemplatKirim(n.id, kirim);
    // Didaftarkan sebelum dikirim: balasan yang datang sedetik kemudian sudah punya konteks.
    await daftarKiriman(n.id, {
      id, sumber: SUMBER_LEADS, telepon: l.telepon, teks, usaha: l.nama.slice(0, 120), kota: l.kota, kategori: l.kategori ?? j?.label ?? null,
      isian: [variabel.bisnis, "AI yang membalas chat WhatsApp usaha 24 jam"], arahan: ARAHAN_LEADS,
    });
    const waId = await kirimTemplat(n.sesi, `${l.telepon}@s.whatsapp.net`, kirim);
    (await idLeads()).add(waId);
    const kini = sekarang();
    // Balasan bisa mendahului baris ini (webhook lebih cepat dari jawaban kirim): status "dibalas"/"stop" tidak ditimpa.
    await sql`
      UPDATE leads SET status = CASE WHEN status = 'mengirim' THEN 'terkirim' ELSE status END, wa_id = ${waId}, ack = 2, galat = NULL,
             kirim_n = kirim_n + 1, kirim_pada = ${kini}, disapa_pada = COALESCE(disapa_pada, ${kini}), antre_pada = NULL, templat = COALESCE(templat, ${kode}) WHERE id = ${l.id}`;
    await konfirmasiKiriman(n.id, SUMBER_LEADS, { id, pada: kini, pesanId: waId });
    tahan(null, JARAK_MS[0] + Math.random() * (JARAK_MS[1] - JARAK_MS[0]));
    return true;
  } catch (e) {
    const pesan = (e instanceof Error ? e.message : String(e)).slice(0, 300);
    if (pesan.startsWith("Belum pasti")) {
      // Mungkin sampai: tidak diulang supaya orangnya tidak menerima dua pesan. Konteksnya dibiarkan untuk balasannya.
      await sql`UPDATE leads SET status = 'gagal', galat = ${pesan}, antre_pada = NULL, kirim_n = kirim_n + 1 WHERE id = ${l.id} AND status = 'mengirim'`;
      return tahan(null, JARAK_MS[0]);
    }
    await batalkanKiriman(n.id, SUMBER_LEADS, id).catch(() => {});
    if (MASALAH_KITA.test(pesan)) {
      await sql`UPDATE leads SET status = ${semula}, kirim_pada = ${l.kirim_pada} WHERE id = ${l.id} AND status = 'mengirim'`;
      const saldo = /saldo/i.test(pesan);
      if (saldo) await kabariSaldo();
      return tahan(pesan, saldo ? 3600_000 : 15 * 60_000);
    }
    await sql`UPDATE leads SET status = 'gagal', galat = ${pesan}, antre_pada = NULL WHERE id = ${l.id} AND status = 'mengirim'`;
    return tahan(null, JARAK_MS[0]);
  }
}

/** Pencarian otomatis berjalan tanpa ditunggui, jadi saldo habis diberitahukan (sekali sehari). */
async function kabariSaldo(): Promise<void> {
  const hari = awalHariWib(sekarang());
  if (m.kabarSaldo === hari) return;
  m.kabarSaldo = hari;
  await kirimNotifAdmin({
    jenis: "admin_crm",
    judul: { id: "Saldo SendWia habis", en: "SendWia balance is empty" },
    isi: { id: "Penawaran ke leads berhenti dulu dan lanjut sendiri setelah saldo diisi.", en: "Lead messages are paused and resume once you top up." },
    tautan: "/admin/leads/kirim",
  });
}

// ---------- Status kiriman ----------

async function idLeads(): Promise<Set<string>> {
  if (m.wa) return m.wa;
  const sql = await db();
  const b = await sql<{ wa_id: string }[]>`SELECT wa_id FROM leads WHERE kirim_pada > ${sekarang() - UMUR_ACK_DTK} AND wa_id IS NOT NULL`;
  return (m.wa ??= new Set(b.map((x) => x.wa_id)));
}
/** Centang dari WhatsApp. Tidak pernah mundur; gagal (0) hanya berlaku bila belum sampai. */
export async function catatAck(waId: string, status: number): Promise<void> {
  if (!(await idLeads()).has(waId)) return;
  const sql = await db();
  if (status === 0) await sql`UPDATE leads SET status = 'gagal', ack = 0, galat = 'Tidak sampai: nomor ini mungkin tidak memakai WhatsApp.' WHERE wa_id = ${waId} AND status = 'terkirim' AND ack < 3`;
  else await sql`UPDATE leads SET ack = ${status} WHERE wa_id = ${waId} AND ack < ${status}`;
}

// ---------- Mulai ----------

export function mulaiLeads(): void {
  if (m.timer) return;
  dengar((p) => (p.jenis === "pesan.status" ? catatAck(p.waId, p.status) : undefined));
  // Proses sebelumnya mati di tengah kiriman: hasilnya tidak diketahui, jadi tidak dikirim ulang.
  void db()
    .then((sql) => sql`UPDATE leads SET status = 'gagal', galat = 'Belum pasti terkirim: server mulai ulang saat mengirim.', kirim_n = kirim_n + 1 WHERE status = 'mengirim'`)
    .catch(() => {});
  void sambungDariServer();
  m.timer = setInterval(() => {
    void sambungDariServer();
    void jalankanPencarian();
    void import("./otomatis").then((o) => o.putaranOtomatis());
    void putaranKirim();
  }, PUTARAN_MS);
  m.timer.unref?.();
}
