import "server-only";
import { createHash } from "node:crypto";
import { db, getSetting, sekarang, setSetting } from "./db";
import { DOKUMEN_AKBARALATAS, KUNCI_DATA_AA, rapikanTeks } from "./knowledge";
import { type DataAa, susunKartuAa } from "./otak-produk";
import { perbaruiDokumenOtomatis } from "./sinkron";
import { skala } from "./skala-waktu";

/**
 * Sinkron otomatis produk, harga, link landing page, promo, kebijakan & FAQ toko akbaralatas.com ke base knowledge
 * nomor CS yang dinyalakan admin (sama seperti data kasir Suka Shawarma di sinkron.ts).
 *
 * Alur: admin akbaralatas mengubah data -> server akbaralatas mengirim sinyal bertanda tangan ke /api/sinkron-aa (badan
 * tanpa data) -> di sini ditunda JEDA_MS (sinyal beruntun = satu tarikan) -> GET /pengetahuan.json (data publik toko,
 * ETag) -> teks disusun jadi kartu pencarian -> dokumen otomatis tiap nomor diganti dalam satu transaksi, hanya bila
 * isinya berubah, dan datanya disimpan sekali di settings (KUNCI_DATA_AA) sebagai bahan indeks di memori (otak-produk.ts)
 * yang dipakai AI saat menjawab. Pengaman: satu tarikan tiap JAGA_MS (menutup sinyal yang hilang, mis. promo yang tutup sendiri) yang
 * dijawab 304 tanpa badan bila datanya sama. Tanpa nomor yang ikut, tidak ada permintaan apa pun.
 */

const PENANDA = DOKUMEN_AKBARALATAS;
const JUDUL = "Produk, harga, link landing page & info toko akbaralatas.com (otomatis)";
const KUNCI_NOMOR = "sinkron_aa_nomor";
const KUNCI_STATUS = "sinkron_aa_status";
const KUNCI_HASH = "sinkron_aa_hash:";
const KUNCI_ETAG = "sinkron_aa_etag"; // ETag + hash dokumen tarikan terakhir (JSON)
const URL_BAWAAN = "https://akbaralatas.com/pengetahuan.json";
const JEDA_MS = 3_000;
const JAGA_MS = 3600_000;

export interface KonfigurasiAa {
  url: string;
  /** Rahasia HMAC sinyal dari akbaralatas; null = sinyal ditolak (tarikan berkala tetap jalan). */
  rahasia: string | null;
}

export function konfigurasiAa(): KonfigurasiAa {
  const url = process.env.SINKRON_AA_URL?.trim() || URL_BAWAAN;
  const rahasia = process.env.SINKRON_AA_RAHASIA?.trim() || null;
  return { url, rahasia: rahasia && rahasia.length >= 16 ? rahasia : null };
}

export interface StatusAa {
  waktu: number | null; // detik epoch tarikan terakhir yang berhasil
  karakter: number;
  produk: number;
  galat: string | null;
}

interface Keadaan {
  jeda: ReturnType<typeof setTimeout> | null;
  jaga: ReturnType<typeof setInterval> | null;
  jalan: Promise<void> | null;
  ulang: boolean;
  /** Tarikan pertama sejak proses menyala selalu meminta badan lengkap (tanpa ETag): format kartu di versi baru ikut terpakai walau data toko tidak berubah. */
  penuh: boolean;
}
const g = globalThis as unknown as { __waSinkronAa?: Keadaan };
const st = (g.__waSinkronAa ??= { jeda: null, jaga: null, jalan: null, ulang: false, penuh: true });

// ---------- Nomor yang ikut ----------

export async function nomorSinkronAa(): Promise<number[]> {
  try {
    const v = JSON.parse((await getSetting(KUNCI_NOMOR)) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x)) : [];
  } catch {
    return [];
  }
}

/** Nyalakan/matikan untuk satu nomor. Menyala: dokumen langsung ditulis. Mati: dokumennya dihapus. */
export async function setNomorSinkronAa(numberId: number, aktif: boolean): Promise<void> {
  const ids = new Set(await nomorSinkronAa());
  if (aktif) ids.add(numberId);
  else ids.delete(numberId);
  await setSetting(KUNCI_NOMOR, JSON.stringify([...ids].sort((a, b) => a - b)));
  if (aktif) await jalankanAa();
  else {
    await st.jalan; // tarikan yang sedang berjalan selesai dulu, supaya tidak menulis ulang dokumen yang baru dihapus
    const sql = await db();
    await sql`DELETE FROM documents WHERE number_id = ${numberId} AND nama_berkas = ${PENANDA}`;
  }
}

export async function statusSinkronAa(): Promise<StatusAa> {
  try {
    return JSON.parse((await getSetting(KUNCI_STATUS)) ?? "null") ?? { waktu: null, karakter: 0, produk: 0, galat: null };
  } catch {
    return { waktu: null, karakter: 0, produk: 0, galat: null };
  }
}

// ---------- Penjadwalan ----------

/** Minta tarikan; sinyal beruntun dalam JEDA_MS digabung jadi satu. */
export function mintaSinkronAa(): void {
  if (st.jeda) clearTimeout(st.jeda);
  st.jeda = setTimeout(() => {
    st.jeda = null;
    void jalankanAa();
  }, skala(JEDA_MS));
  st.jeda.unref?.();
}

/** Dipanggil sekali saat server mulai. */
export function mulaiSinkronAa(): void {
  if (st.jaga) return;
  mintaSinkronAa();
  st.jaga = setInterval(mintaSinkronAa, JAGA_MS);
  st.jaga.unref?.();
}

/** Satu tarikan pada satu waktu; permintaan yang datang saat berjalan diulang sekali sesudahnya. */
export function jalankanAa(): Promise<void> {
  if (st.jalan) {
    st.ulang = true;
    return st.jalan;
  }
  st.jalan = tarik()
    .catch(async (e) => {
      const s = await statusSinkronAa();
      await setSetting(KUNCI_STATUS, JSON.stringify({ ...s, galat: e instanceof Error ? e.message : String(e) })).catch(() => {});
      console.error("[sinkron-aa] gagal:", e instanceof Error ? e.message : e);
    })
    .finally(() => {
      st.jalan = null;
      if (st.ulang) {
        st.ulang = false;
        mintaSinkronAa();
      }
    });
  return st.jalan;
}

// ---------- Tarik dan tulis ----------

interface Etag {
  etag: string;
  hash: string;
}

async function ambil(url: string, etag: string | null): Promise<DataAa | null> {
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "ChatGerCep-sinkron", ...(etag ? { "If-None-Match": etag } : {}) },
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  if (res.status === 304) return null;
  if (!res.ok) throw new Error(`akbaralatas.com menjawab HTTP ${res.status}`);
  const data = (await res.json()) as DataAa;
  if (!data || data.versi !== 1 || !Array.isArray(data.produk) || !Array.isArray(data.bagian)) throw new Error("format /pengetahuan.json tidak dikenal");
  if (!data.produk.length) throw new Error("data produk kosong, dokumen lama dipertahankan");
  return Object.assign(data, { etag: res.headers.get("etag") });
}

async function tarik(): Promise<void> {
  const ids = await nomorSinkronAa();
  if (!ids.length) return;
  const { url } = konfigurasiAa();
  // If-None-Match hanya kalau semua nomor sudah memegang dokumen tarikan terakhir (nomor baru butuh badan lengkap)
  let lama: Etag | null = null;
  try {
    lama = JSON.parse((await getSetting(KUNCI_ETAG)) ?? "null");
  } catch {
    lama = null;
  }
  let pakaiEtag = false;
  if (st.penuh) lama = null; // proses baru: susun ulang dari badan lengkap sekali
  if (lama?.etag && (await getSetting(KUNCI_DATA_AA))) {
    const sql = await db();
    // Dokumennya harus benar-benar masih ada: catatan hash tetap tersisa walau saklar pernah dimatikan (dokumen terhapus)
    const [r] = await sql<{ n: number }[]>`
      SELECT COUNT(DISTINCT d.number_id)::int AS n
        FROM documents d JOIN settings s ON s.kunci = ${KUNCI_HASH}::text || d.number_id::text
       WHERE d.nama_berkas = ${PENANDA} AND d.number_id = ANY(${ids}) AND s.nilai = ${lama.hash}`;
    pakaiEtag = r.n === ids.length;
  }
  const data = (await ambil(url, pakaiEtag ? lama!.etag : null)) as (DataAa & { etag?: string | null }) | null;
  const s = await statusSinkronAa();
  if (!data) {
    await setSetting(KUNCI_STATUS, JSON.stringify({ ...s, waktu: sekarang(), galat: null } satisfies StatusAa));
    return;
  }
  const teks = rapikanTeks(susunTeksAa(data));
  const hash = createHash("sha256").update(teks).digest("hex");
  await perbaruiDokumenOtomatis({ penanda: PENANDA, judul: JUDUL, kunciHash: KUNCI_HASH, ids, teks, hash });
  // Tanpa waktu susun, supaya data yang sama = teks yang sama (tidak ditulis ulang & indeks di memori tetap terpakai)
  const simpan = JSON.stringify({ versi: data.versi, situs: data.situs, toko: data.toko, bagian: data.bagian, produk: data.produk, dibuat: "", hash: data.hash } satisfies DataAa);
  if (simpan !== (await getSetting(KUNCI_DATA_AA))) await setSetting(KUNCI_DATA_AA, simpan);
  st.penuh = false;
  if (data.etag) await setSetting(KUNCI_ETAG, JSON.stringify({ etag: data.etag, hash } satisfies Etag));
  await setSetting(KUNCI_STATUS, JSON.stringify({ waktu: sekarang(), karakter: teks.length, produk: data.produk.length, galat: null } satisfies StatusAa));
}

// ---------- Susun teks knowledge ----------

/** Teks dokumen otomatis: semua kartu (lihat otak-produk.ts), satu kartu = satu paragraf = satu potongan. */
export const susunTeksAa = (d: DataAa): string => susunKartuAa(d).map((k) => k.teks).join("\n\n");

export const DOKUMEN_OTOMATIS_AA = PENANDA;
