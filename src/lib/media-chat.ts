import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, rename, stat, statfs, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { type Tx, db, sekarang } from "./db";
import { type ItemMedia, type JenisMedia, MAKS_MEDIA_BYTE, mimeTampil, rapikanMime } from "./media-chat-def";

/**
 * Media di histori chat (foto, video, suara, dokumen, stiker): yang dikirim pelanggan, pemilik dari HP, AI, maupun API.
 *
 * Hemat disk & jaringan:
 *   - Keterangannya (jenis, ukuran, pratinjau kecil dari WhatsApp, cara mengambilnya) selalu dicatat di `media_chat`.
 *   - Berkas sampai OTOMATIS_BYTE langsung disimpan. Yang lebih besar baru diambil dari WhatsApp saat dibuka.
 *   - Isi yang sama (brosur yang dikirim AI ke banyak orang) disimpan satu kali: nama berkas = SHA-256 isinya.
 *   - Total dibatasi MAKS_TOTAL_BYTE dan sisa disk dijaga; yang paling lama disimpan dibuang lebih dulu dan diambil
 *     lagi dari WhatsApp bila dibuka.
 *   - Umurnya mengikuti histori chat (ON DELETE CASCADE dari pesan_chat); berkas tanpa pemilik dibersihkan berkala.
 * Media "sekali lihat" tidak pernah disimpan (wa.ts tidak menyertakannya).
 */

/** Cara mengambil isi media: pesan WhatsApp (kunci media, QR), id media Meta, atau berkas di penyimpanan SendWia. */
export type SumberMedia = { j: "baileys"; p: string } | { j: "meta"; id: string } | { j: "sendwia"; url: string };

export interface MediaCatat {
  jenis: JenisMedia;
  mime: string;
  nama?: string | null;
  ukuran?: number | null;
  detik?: number | null;
  lebar?: number | null;
  tinggi?: number | null;
  /** Ukuran tidak disebut pengirimnya (webhook resmi), tetapi jenisnya lazim kecil: simpan otomatis. */
  kecil?: boolean;
  /** Pratinjau JPEG kecil bawaan WhatsApp. */
  mini?: Uint8Array | null;
  sumber?: SumberMedia | null;
  /** Isi yang sudah ada di memori (kiriman AI / API). */
  data?: Buffer | null;
  /** Pengunduh yang hasilnya dipakai bersama AI (foto & suara), supaya tidak diunduh dua kali. */
  ambil?: (() => Promise<Buffer | null>) | null;
}

const mb = (nama: string, bawaan: number): number => {
  const v = Number(process.env[nama]);
  return (process.env[nama]?.trim() && Number.isFinite(v) && v >= 0 ? v : bawaan) * 1024 * 1024;
};
/** Disimpan otomatis sampai ukuran ini; 0 = semua media baru diambil saat dibuka. */
const otomatisByte = (): number => mb("MEDIA_CHAT_OTOMATIS_MB", 2);
/** Total berkas media di disk. */
const maksTotalByte = (): number => mb("MEDIA_CHAT_MAKS_MB", 3072);
/** Sisa disk yang selalu disisakan untuk database & aplikasi lain. */
const SISA_DISK_BYTE = 2 * 1024 * 1024 * 1024;
const MAKS_MINI_BYTE = 24 * 1024;
const BATAS_UNDUH_MS = 120_000;
const SEKALIGUS = 2;

const dir = (): string => path.join(process.env.DATA_DIR || os.tmpdir(), "media-chat");
const jalurBerkas = (sha: string): string => path.join(dir(), sha.slice(0, 2), sha);

interface Keadaan {
  unduh: Map<number, Promise<string | null>>;
  antre: (() => Promise<unknown>)[];
  jalan: number;
  sisa: { pada: number; cukup: boolean };
  bersih: ReturnType<typeof setTimeout> | null;
}
const g = globalThis as unknown as { __waMediaChat?: Keadaan };
const st: Keadaan = (g.__waMediaChat ??= { unduh: new Map(), antre: [], jalan: 0, sisa: { pada: 0, cukup: true }, bersih: null });

const angka = (v: number | null | undefined, maks: number): number | null => (v && Number.isFinite(v) && v > 0 ? Math.min(Math.round(v), maks) : null);

/** Sisa disk cukup untuk menyimpan otomatis? Dicek paling sering sekali semenit. */
async function diskCukup(): Promise<boolean> {
  if (Date.now() - st.sisa.pada < 60_000) return st.sisa.cukup;
  await mkdir(dir(), { recursive: true });
  const s = await statfs(dir()).catch(() => null);
  st.sisa = { pada: Date.now(), cukup: !s || s.bavail * s.bsize > SISA_DISK_BYTE };
  return st.sisa.cukup;
}

/** Tulis isi ke disk dengan nama SHA-256-nya. Berkas yang isinya sudah ada tidak ditulis ulang. */
async function tulis(isi: Buffer | Readable): Promise<{ sha: string; ukuran: number }> {
  await mkdir(dir(), { recursive: true });
  const sementara = path.join(dir(), `tmp-${randomUUID()}`);
  const h = createHash("sha256");
  let n = 0;
  try {
    if (Buffer.isBuffer(isi)) {
      n = isi.length;
      h.update(isi);
      await writeFile(sementara, isi);
    } else {
      const hitung = new Transform({
        transform(potong: Buffer, _enc, lanjut) {
          n += potong.length;
          if (n > MAKS_MEDIA_BYTE) return lanjut(new Error("media lebih dari 100 MB"));
          h.update(potong);
          lanjut(null, potong);
        },
      });
      await pipeline(isi, hitung, createWriteStream(sementara), { signal: AbortSignal.timeout(BATAS_UNDUH_MS) });
    }
    if (!n) throw new Error("media kosong");
    const sha = h.digest("hex");
    await mkdir(path.dirname(jalurBerkas(sha)), { recursive: true });
    await rename(sementara, jalurBerkas(sha));
    return { sha, ukuran: n };
  } catch (e) {
    await unlink(sementara).catch(() => {});
    throw e;
  }
}

/** Kerjakan di latar, paling banyak SEKALIGUS bersamaan: serbuan foto tidak menyita jaringan & memori server. */
function antrekan(kerja: () => Promise<unknown>): void {
  st.antre.push(kerja);
  const putar = () => {
    while (st.jalan < SEKALIGUS && st.antre.length) {
      const k = st.antre.shift()!;
      st.jalan += 1;
      void k()
        .catch((e) => console.warn("[media] gagal disimpan:", e instanceof Error ? e.message : e))
        .finally(() => {
          st.jalan -= 1;
          putar();
        });
    }
  };
  putar();
}

/**
 * Catat media milik satu pesan (dipanggil percakapan.ts di transaksi yang sama dengan pesannya) dan kembalikan
 * bentuk tampilannya. Panggil `simpanOtomatis` sesudah transaksi selesai.
 */
export async function catatMedia(tx: Tx, numberId: number, pesanId: number, daftar: MediaCatat[]): Promise<ItemMedia[]> {
  const kini = sekarang();
  const baris = daftar.map((m) => ({
    number_id: numberId,
    pesan_id: pesanId,
    jenis: m.jenis,
    mime: rapikanMime(m.mime),
    nama: m.nama?.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 200) || null,
    ukuran: angka(m.data?.length ?? m.ukuran, Number.MAX_SAFE_INTEGER),
    detik: angka(m.detik, 86_400),
    lebar: angka(m.lebar, 20_000),
    tinggi: angka(m.tinggi, 20_000),
    mini: (m.mini?.length && m.mini.length <= MAKS_MINI_BYTE ? Buffer.from(m.mini) : null) as never,
    sumber: (m.sumber ? tx.json(m.sumber as never) : null) as never,
    dibuat: kini,
  }));
  const r = await tx<{ id: number }[]>`
    INSERT INTO media_chat ${tx(baris as never)} RETURNING id`;
  return baris.map((b, i) => ({ id: r[i].id, jenis: b.jenis, mime: b.mime, nama: b.nama, ukuran: b.ukuran, detik: b.detik, lebar: b.lebar, tinggi: b.tinggi, mini: !!b.mini, ada: !!b.sumber || !!daftar[i].data }));
}

/** Simpan isi media yang baru dicatat: kiriman kita sendiri selalu, media pelanggan bila cukup kecil. */
export function simpanOtomatis(item: ItemMedia[], daftar: MediaCatat[]): void {
  item.forEach((m, i) => {
    const d = daftar[i];
    if (d.data) {
      const isi = d.data;
      antrekan(async () => {
        if (await diskCukup()) await pasang(m.id, await tulis(isi));
      });
      return;
    }
    const batas = otomatisByte();
    if (!batas || !d.sumber || !(m.ukuran ? m.ukuran <= batas : d.kecil)) return;
    antrekan(async () => {
      if (!(await diskCukup())) return;
      const isi = d.ambil ? await d.ambil() : null;
      if (isi?.length) await pasang(m.id, await tulis(isi));
      else await unduh(m.id);
    });
  });
}

async function pasang(id: number, b: { sha: string; ukuran: number }): Promise<void> {
  const sql = await db();
  await sql`UPDATE media_chat SET sha = ${b.sha}, ukuran = ${b.ukuran} WHERE id = ${id}`;
}

async function bukaSumber(sesi: string, s: SumberMedia): Promise<Buffer | Readable | null> {
  if (s.j === "baileys") return (await import("./wa")).unduhMediaPesan(sesi, s.p);
  return (await import("./wa-resmi")).unduhMediaResmi(sesi, s);
}

/** Ambil isi media dari WhatsApp ke disk; permintaan bersamaan untuk media yang sama berbagi satu unduhan. */
function unduh(id: number): Promise<string | null> {
  let janji = st.unduh.get(id);
  if (!janji) {
    janji = (async () => {
      const sql = await db();
      const [m] = await sql<{ sumber: SumberMedia | null; ukuran: number | null; sesi: string }[]>`
        SELECT m.sumber, m.ukuran, n.sesi FROM media_chat m JOIN numbers n ON n.id = m.number_id WHERE m.id = ${id}`;
      if (!m?.sumber || (m.ukuran ?? 0) > MAKS_MEDIA_BYTE) return null;
      const isi = await bukaSumber(m.sesi, m.sumber);
      if (!isi) return null;
      const b = await tulis(isi);
      await pasang(id, b);
      return b.sha;
    })()
      .catch((e) => {
        console.warn(`[media] ${id} gagal diambil dari WhatsApp:`, e instanceof Error ? e.message : e);
        return null;
      })
      .finally(() => st.unduh.delete(id));
    st.unduh.set(id, janji);
  }
  return janji;
}

const KOLOM = "m.id, m.jenis, m.mime, m.nama, m.ukuran, m.detik, m.lebar, m.tinggi, (m.mini IS NOT NULL) AS mini, (m.sha IS NOT NULL OR m.sumber IS NOT NULL) AS ada";

/** Media untuk sekumpulan pesan: satu query lewat media_chat_pesan_idx. */
export async function mediaPesan(pesanIds: number[]): Promise<Map<number, ItemMedia[]>> {
  const hasil = new Map<number, ItemMedia[]>();
  if (!pesanIds.length) return hasil;
  const sql = await db();
  const baris = await sql<(ItemMedia & { pesan_id: number })[]>`
    SELECT m.pesan_id, ${sql.unsafe(KOLOM)} FROM media_chat m WHERE m.pesan_id = ANY(${pesanIds}) ORDER BY m.id`;
  for (const { pesan_id, ...m } of baris) hasil.set(pesan_id, [...(hasil.get(pesan_id) ?? []), m]);
  return hasil;
}

export interface MediaGaleri extends ItemMedia {
  percakapan_id: number;
  pesan_id: number;
  peran: 0 | 1 | 2;
  waktu: number;
}

/** Galeri media satu nomor, terbaru dulu, kursor id (media_chat_nomor_idx). */
export async function galeriMedia(numberId: number, o: { jenis?: JenisMedia; percakapanId?: number; sebelumId?: number; batas: number }): Promise<{ data: MediaGaleri[]; adaLagi: boolean }> {
  const sql = await db();
  const baris = await sql<MediaGaleri[]>`
    SELECT ${sql.unsafe(KOLOM)}, p.percakapan_id, m.pesan_id, p.peran, p.waktu
      FROM media_chat m JOIN pesan_chat p ON p.id = m.pesan_id
     WHERE m.number_id = ${numberId}
       ${o.jenis ? sql`AND m.jenis = ${o.jenis}` : sql``}
       ${o.percakapanId ? sql`AND p.percakapan_id = ${o.percakapanId}` : sql``}
       ${o.sebelumId ? sql`AND m.id < ${o.sebelumId}` : sql``}
     ORDER BY m.id DESC LIMIT ${o.batas + 1}`;
  return { data: baris.slice(0, o.batas), adaLagi: baris.length > o.batas };
}

/** Nomor pemilik sebuah media, untuk pemeriksaan akses. */
export async function nomorMedia(id: number): Promise<number | null> {
  const sql = await db();
  const [m] = await sql<{ number_id: number }[]>`SELECT number_id FROM media_chat WHERE id = ${id}`;
  return m?.number_id ?? null;
}

// Vary: salinan di cache browser hanya berlaku untuk sesi yang mengambilnya; berganti akun = diperiksa ulang ke server.
const KEPALA_UMUM = { "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=86400", Vary: "Cookie, Authorization" };

/**
 * Jawaban HTTP berisi media `id` milik `numberId` (akses sudah diperiksa pemanggil); null = tidak ada / sudah tidak bisa
 * diambil. Mendukung Range (video & suara bisa digeser). `mini` = pratinjau kecil. Berkas yang tidak aman ditampilkan
 * selalu berupa unduhan.
 */
export async function jawabMedia(req: Request, id: number, numberId: number, o: { mini?: boolean; unduh?: boolean } = {}): Promise<Response | null> {
  const sql = await db();
  if (o.mini) {
    const [m] = await sql<{ mini: Buffer | null }[]>`SELECT mini FROM media_chat WHERE id = ${id} AND number_id = ${numberId}`;
    return m?.mini ? new Response(new Uint8Array(m.mini), { headers: { ...KEPALA_UMUM, "Content-Type": "image/jpeg" } }) : null;
  }
  const [m] = await sql<{ sha: string | null; mime: string; nama: string | null; jenis: JenisMedia }[]>`
    SELECT sha, mime, nama, jenis FROM media_chat WHERE id = ${id} AND number_id = ${numberId}`;
  if (!m) return null;
  let sha = m.sha;
  let info = sha ? await stat(jalurBerkas(sha)).catch(() => null) : null;
  if (!info) {
    sha = await unduh(id);
    info = sha ? await stat(jalurBerkas(sha)).catch(() => null) : null;
  }
  if (!sha || !info) return null;
  const tampil = mimeTampil(m.mime) && !o.unduh;
  const nama = m.nama ?? `${m.jenis}-${id}.${(m.mime.split("/")[1] ?? "bin").replace(/^(mpeg)$/, "mp3").replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin"}`;
  const kepala: Record<string, string> = {
    ...KEPALA_UMUM,
    "Content-Type": m.mime,
    "Accept-Ranges": "bytes",
    "Content-Disposition": `${tampil ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(nama).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`,
  };
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  let awal = 0;
  let akhir = info.size - 1;
  if (r && (r[1] || r[2])) {
    awal = r[1] ? Number(r[1]) : Math.max(0, info.size - Number(r[2]));
    akhir = r[1] && r[2] ? Math.min(Number(r[2]), akhir) : akhir;
    if (awal > akhir) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${info.size}` } });
    kepala["Content-Range"] = `bytes ${awal}-${akhir}/${info.size}`;
  }
  kepala["Content-Length"] = String(akhir - awal + 1);
  const aliran = Readable.toWeb(createReadStream(jalurBerkas(sha), { start: awal, end: akhir })) as unknown as ReadableStream;
  return new Response(aliran, { status: kepala["Content-Range"] ? 206 : 200, headers: kepala });
}

/** Buang berkas yang pesannya sudah dihapus, lalu yang paling lama bila totalnya melewati batas. */
export async function bersihkanMedia(): Promise<{ yatim: number; dibuang: number; byte: number }> {
  const hasil = { yatim: 0, dibuang: 0, byte: 0 };
  const akar = dir();
  const sub = await readdir(akar, { withFileTypes: true }).catch(() => []);
  const sql = await db();
  const ada: { sha: string; ukuran: number; pada: number }[] = [];
  const lama = Date.now() - 3600_000; // berkas yang baru ditulis mungkin belum sempat dicatat
  for (const d of sub) {
    if (!d.isDirectory()) {
      const f = path.join(akar, d.name);
      if (d.name.startsWith("tmp-") && ((await stat(f).catch(() => null))?.mtimeMs ?? Infinity) < lama) await unlink(f).catch(() => {});
      continue;
    }
    if (!/^[0-9a-f]{2}$/.test(d.name)) continue;
    const nama = (await readdir(path.join(akar, d.name))).filter((x) => /^[0-9a-f]{64}$/.test(x));
    if (!nama.length) continue;
    const dipakai = new Set((await sql<{ sha: string }[]>`SELECT DISTINCT sha FROM media_chat WHERE sha = ANY(${nama})`).map((x) => x.sha));
    for (const sha of nama) {
      const s = await stat(jalurBerkas(sha)).catch(() => null);
      if (!s) continue;
      if (dipakai.has(sha)) {
        ada.push({ sha, ukuran: s.size, pada: s.mtimeMs });
        hasil.byte += s.size;
      } else if (s.mtimeMs < lama) {
        await unlink(jalurBerkas(sha)).catch(() => {});
        hasil.yatim += 1;
      }
    }
  }
  const s = await statfs(akar).catch(() => null);
  const kurang = s ? Math.max(0, SISA_DISK_BYTE - s.bavail * s.bsize) : 0;
  const maks = Math.min(maksTotalByte(), hasil.byte - kurang);
  if (hasil.byte > maks) {
    const buang: string[] = [];
    for (const f of ada.sort((a, b) => a.pada - b.pada)) {
      if (hasil.byte <= maks * 0.9) break;
      buang.push(f.sha);
      hasil.byte -= f.ukuran;
    }
    await sql`UPDATE media_chat SET sha = NULL WHERE sha = ANY(${buang})`;
    for (const sha of buang) await unlink(jalurBerkas(sha)).catch(() => {});
    hasil.dibuang = buang.length;
  }
  return hasil;
}

/** Pemilik menghapus chat: berkasnya ikut dibersihkan segera, tidak menunggu putaran 6 jam. */
export async function hapusBerkasMedia(sha: string[]): Promise<void> {
  if (!sha.length) return;
  const sql = await db();
  const dipakai = new Set((await sql<{ sha: string }[]>`SELECT DISTINCT sha FROM media_chat WHERE sha = ANY(${sha})`).map((x) => x.sha));
  for (const s of new Set(sha)) if (!dipakai.has(s)) await unlink(jalurBerkas(s)).catch(() => {});
}

/** Untuk uji: tunggu semua penyimpanan latar selesai. */
export async function tungguMediaTuntas(): Promise<void> {
  while (st.jalan || st.antre.length || st.unduh.size) await new Promise((r) => setTimeout(r, 10));
}
