import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { db, sekarang } from "../db";
import { rapikanTujuanWa } from "../format";
import { TANPA_BATAS, tanpaBatas } from "../api-def";
import { modeMesin } from "../mode";
import { type Nomor, nomorById } from "../numbers";
import { dengar } from "../peristiwa";
import { catatKirimanAwal, tandaiKirimanSistem } from "../bridge";
import type { MediaCatat } from "../media-chat";
import { rapikanMime } from "../media-chat-def";
import { type LokasiKirim, type TemplatKirim, WaError, idChatTelepon, infoSesi, kirimDokumen, kirimGambar, kirimLokasi, kirimSuara, kirimTemplat, kirimTeks, kirimVideo } from "../wa";
import { fiturBoleh, layananBoleh, lisensiSekarang, nomorUji, sandboxAktif, tujuanNomorUji } from "./lisensi";
import { antrekanEvent } from "./webhook";

/**
 * Antrean pesan keluar lewat API (POST /api/v1/pesan). Aturan anti-blokir yang tidak bisa dimatikan lewat API:
 *   - per nomor maks `batas.pesan_menit` pesan per menit, dengan jeda acak 1–3 dtk antar pesan;
 *   - maks `batas.kontak_baru_hari` kontak baru per hari WIB per nomor (kontak baru = belum pernah ada percakapan
 *     dan belum pernah dikirimi lewat API) -> ditolak saat masuk antrean (422 ditolak_anti_blokir).
 * Mode terbatas (lisensi tidak aktif) / nomor belum terhubung: pesan tetap menunggu di antrean, tidak dibuang.
 * Pesan yang menunggu lebih dari 24 jam ditandai gagal.
 */

export const MAKS_TEKS = 4096;
export const MAKS_GAMBAR_BYTE = 5 * 1024 * 1024;
export const MAKS_DOKUMEN_BYTE = 100 * 1024 * 1024;
/** Video & suara lewat API (batas WhatsApp untuk keduanya 16 MB; lebih besar dikirim sebagai `dokumen`). */
export const MAKS_VIDEO_BYTE = 16 * 1024 * 1024;
const MIME_VIDEO = new Set(["video/mp4", "video/3gpp"]);
const MIME_SUARA = new Set(["audio/ogg", "audio/mpeg", "audio/mp4", "audio/aac", "audio/amr"]);
const MIME_GAMBAR = new Set(["image/jpeg", "image/png", "image/webp"]);
const UMUR_ANTRE_MAKS = 24 * 3600;

const dirMedia = (): string => path.join(process.env.DATA_DIR || os.tmpdir(), "antrean-media");
async function simpanBerkasAntre(buf: Buffer): Promise<string> {
  const dir = dirMedia();
  await mkdir(dir, { recursive: true });
  const nama = `${randomUUID()}.bin`;
  await writeFile(path.join(dir, nama), buf);
  return nama;
}
async function hapusBerkasAntre(nama: string | undefined | null): Promise<void> {
  if (!nama || !/^[0-9a-f-]{36}\.bin$/.test(nama)) return;
  await unlink(path.join(dirMedia(), nama)).catch(() => {});
}

const MIME_EKSTENSI: Record<string, string> = {
  pdf: "application/pdf",
  csv: "text/csv",
  txt: "text/plain",
  md: "text/markdown",
  json: "application/json",
  xml: "application/xml",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
};

function mimeDokumen(nama: string, masukan: unknown): string {
  const m = typeof masukan === "string" ? masukan.split(";")[0].trim().toLowerCase() : "";
  if (m) {
    if (!/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(m) || m.length > 120) throw new AntreanError("isian_tidak_sah", "dokumen.mime tidak valid (mis. application/pdf atau text/csv).");
    return m;
  }
  const eks = /\.([a-z0-9]{1,10})$/i.exec(nama)?.[1]?.toLowerCase() ?? "";
  return MIME_EKSTENSI[eks] ?? "application/octet-stream";
}

export class AntreanError extends Error {
  kode: "isian_tidak_sah" | "ditolak_anti_blokir" | "tidak_ditemukan" | "bukan_nomor_penguji" | "nomor_penguji_belum_ada";
  constructor(kode: AntreanError["kode"], pesan: string) {
    super(pesan);
    this.kode = kode;
  }
}

export interface PesanKeluar {
  id: number;
  number_id: number;
  ke: string;
  status: "antre" | "terkirim" | "dibaca" | "gagal";
  alasan: string | null;
  dibuat: number;
  berubah: number;
}

/** Awal hari ini menurut WIB (detik epoch). */
export const awalHariWib = (kini = sekarang()): number => Math.floor((kini + 7 * 3600) / 86_400) * 86_400 - 7 * 3600;

export interface IsianPesan {
  nomor: Nomor;
  ke: unknown;
  teks?: unknown;
  gambar?: { base64?: unknown; mime?: unknown; caption?: unknown } | null;
  dokumen?: { base64?: unknown; buffer?: Buffer; nama?: unknown; filename?: unknown; mime?: unknown; caption?: unknown } | null;
  video?: { base64?: unknown; mime?: unknown; caption?: unknown } | null;
  suara?: { base64?: unknown; mime?: unknown } | null;
  lokasi?: { lat?: unknown; lng?: unknown; nama?: unknown; alamat?: unknown } | null;
  /** Pesan yang dikutip (hanya untuk teks). */
  kutip?: { id: string; dariSaya: boolean; teks: string } | null;
  /** Pemanggil sudah mencatat pesan ini di histori (balas manual): jangan dicatat dua kali. */
  dicatat?: boolean;
  /** Template WhatsApp resmi {nama, bahasa?, variabel?, tombol?}: hanya nomor jalur resmi, untuk chat yang kita mulai. */
  templat?: unknown;
}

/** Isian `templat` -> TemplatKirim yang sudah dicek ke daftar template nomor (disetujui Meta, variabel lengkap). */
async function templatDari(i: IsianPesan): Promise<{ t: TemplatKirim; teks: string } | null> {
  if (i.templat === undefined || i.templat === null) return null;
  if (typeof i.templat !== "object" || Array.isArray(i.templat)) throw new AntreanError("isian_tidak_sah", "templat harus objek {nama, bahasa?, variabel?, tombol?}.");
  const o = i.templat as Record<string, unknown>;
  if (typeof o.nama !== "string" || !/^[a-z0-9_]{1,100}$/.test(o.nama)) throw new AntreanError("isian_tidak_sah", "templat.nama wajib (huruf kecil, angka, garis bawah).");
  const bahasa = o.bahasa === undefined ? "id" : o.bahasa;
  if (typeof bahasa !== "string" || !/^[a-z]{2}(_[A-Z]{2})?$/.test(bahasa)) throw new AntreanError("isian_tidak_sah", "templat.bahasa tidak valid (mis. 'id' atau 'en_US').");
  const v = o.variabel ?? {};
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new AntreanError("isian_tidak_sah", "templat.variabel harus objek {nama_variabel: isi}.");
  const variabel: Record<string, string> = {};
  for (const [kunci, isi] of Object.entries(v as Record<string, unknown>)) {
    if (typeof isi !== "string" && typeof isi !== "number") throw new AntreanError("isian_tidak_sah", `templat.variabel.${kunci} harus teks.`);
    variabel[kunci] = String(isi);
  }
  if (o.tombol !== undefined && o.tombol !== null && typeof o.tombol !== "string" && typeof o.tombol !== "number") throw new AntreanError("isian_tidak_sah", "templat.tombol harus teks.");
  if (i.nomor.jalur !== "resmi") throw new AntreanError("isian_tidak_sah", "Template hanya bisa dikirim dari nomor jalur WhatsApp resmi.");
  const t: TemplatKirim = { nama: o.nama, bahasa, variabel, tombol: o.tombol === undefined || o.tombol === null ? null : String(o.tombol) };
  const { siapkanTemplatKirim } = await import("../wa-resmi");
  try {
    return { t, ...(await siapkanTemplatKirim(i.nomor.id, t)) };
  } catch (e) {
    if (e instanceof WaError) throw new AntreanError("isian_tidak_sah", e.message);
    throw e;
  }
}

/** Isian base64 -> isi biner yang sudah dicek jenis & ukurannya. */
function isiBase64(kolom: string, v: { base64?: unknown; mime?: unknown }, mimeSah: Set<string>, maks: number): { buf: Buffer; mime: string } {
  const mime = rapikanMime(typeof v.mime === "string" ? v.mime : "", "");
  if (!mimeSah.has(mime)) throw new AntreanError("isian_tidak_sah", `${kolom}.mime harus salah satu dari ${[...mimeSah].join(", ")}.`);
  const data = String(v.base64 ?? "").replace(/^data:[^,]{0,100};base64,/, "");
  if (!data || !/^[A-Za-z0-9+/]+={0,2}$/.test(data) || (data.length * 3) / 4 > maks + 3) throw new AntreanError("isian_tidak_sah", `${kolom}.base64 tidak valid atau lebih dari ${maks / 1024 / 1024} MB.`);
  return { buf: Buffer.from(data, "base64"), mime };
}

function lokasiDari(v: NonNullable<IsianPesan["lokasi"]>): LokasiKirim {
  const lat = typeof v.lat === "number" ? v.lat : NaN;
  const lng = typeof v.lng === "number" ? v.lng : NaN;
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw new AntreanError("isian_tidak_sah", "lokasi.lat (-90 s/d 90) dan lokasi.lng (-180 s/d 180) wajib berupa angka.");
  const teks = (x: unknown, n: number) => (typeof x === "string" ? x.replace(/\u0000/g, "").trim().slice(0, n) : "");
  return { lat, lng, nama: teks(v.nama, 120), alamat: teks(v.alamat, 300) };
}
const teksLokasi = (l: LokasiKirim): string => `[Lokasi${l.nama ? ` "${l.nama}"` : ""} https://maps.google.com/?q=${l.lat},${l.lng}]`;

/** Isi pesan di histori chat beserta medianya, sama bentuknya dengan pesan dari HP. */
export function catatanPesan(i: IsianPesan): { teks: string; media: MediaCatat[] | null } {
  const t = typeof i.teks === "string" ? i.teks.trim() : "";
  const cap = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 1024) : "") || t;
  const isi = (v: { base64?: unknown }) => Buffer.from(String(v.base64 ?? "").replace(/^data:[^,]{0,100};base64,/, ""), "base64");
  const gabung = (teks: string, label: string) => [teks, label].filter(Boolean).join("\n");
  if (i.gambar) return { teks: gabung(cap(i.gambar.caption), "[Foto]"), media: [{ jenis: "foto", mime: String(i.gambar.mime), data: isi(i.gambar) }] };
  if (i.video) return { teks: gabung(cap(i.video.caption), "[Video]"), media: [{ jenis: "video", mime: String(i.video.mime), data: isi(i.video) }] };
  if (i.suara) return { teks: gabung(t, "[Pesan suara]"), media: [{ jenis: "suara", mime: String(i.suara.mime), data: isi(i.suara) }] };
  if (i.lokasi) return { teks: teksLokasi(lokasiDari(i.lokasi)), media: null };
  if (i.dokumen) {
    const nama = String(i.dokumen.nama ?? i.dokumen.filename ?? "berkas").trim().slice(0, 200);
    return { teks: gabung(cap(i.dokumen.caption), `[Dokumen "${nama}"]`), media: [{ jenis: "dokumen", mime: mimeDokumen(nama, i.dokumen.mime), nama, data: i.dokumen.buffer ?? isi(i.dokumen) }] };
  }
  return { teks: t, media: null };
}

/** Validasi + anti-blokir + simpan ke antrean (status 'antre'). */
export async function masukkanPesan(i: IsianPesan): Promise<PesanKeluar> {
  const tujuan = rapikanTujuanWa(String(i.ke ?? ""));
  if (!tujuan)
    throw new AntreanError(
      "isian_tidak_sah",
      "`ke` harus nomor WhatsApp (mis. 6281234567890) atau ID grup WhatsApp (mis. 120363041234567890@g.us).",
    );
  const { ke, grup } = tujuan;
  const templat = await templatDari(i);
  const isiKhusus = [i.gambar, i.dokumen, i.video, i.suara, i.lokasi].filter(Boolean).length;
  if (isiKhusus > 1) throw new AntreanError("isian_tidak_sah", "Pilih salah satu per pesan: `gambar`, `dokumen`, `video`, `suara`, atau `lokasi`.");
  if (templat && (grup || i.teks || isiKhusus)) throw new AntreanError("isian_tidak_sah", "Pesan template tidak bisa digabung dengan `teks`, `gambar`, atau `dokumen`, dan tidak bisa dikirim ke grup.");
  const teks = templat ? templat.teks : typeof i.teks === "string" ? i.teks.replace(/\u0000/g, "").trim() : "";
  if (teks.length > MAKS_TEKS) throw new AntreanError("isian_tidak_sah", `Teks pesan maksimal ${MAKS_TEKS} karakter.`);
  let gambar: { data: string; mime: string; caption: string } | null = null;
  if (i.gambar) {
    const mime = String(i.gambar.mime ?? "");
    const data = String(i.gambar.base64 ?? "").replace(/^data:[^;]+;base64,/, "");
    if (!MIME_GAMBAR.has(mime)) throw new AntreanError("isian_tidak_sah", "gambar.mime harus image/jpeg, image/png, atau image/webp.");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data) || (data.length * 3) / 4 > MAKS_GAMBAR_BYTE) throw new AntreanError("isian_tidak_sah", "gambar.base64 tidak valid atau lebih dari 5 MB.");
    const caption = typeof i.gambar.caption === "string" ? i.gambar.caption.trim().slice(0, 1024) : "";
    gambar = { data, mime, caption };
  }
  let dokumenBuf: Buffer | null = null;
  let dokumenMeta: { nama: string; mime: string; caption: string } | null = null;
  if (i.dokumen) {
    const nama = String(i.dokumen.nama ?? i.dokumen.filename ?? "")
      .replace(/[\u0000-\u001f/\\]/g, "_")
      .trim()
      .slice(0, 200);
    if (!nama) throw new AntreanError("isian_tidak_sah", "dokumen.nama wajib diisi (mis. laporan.pdf atau data.csv).");
    const mime = mimeDokumen(nama, i.dokumen.mime);
    if (Buffer.isBuffer(i.dokumen.buffer)) {
      if (!i.dokumen.buffer.byteLength || i.dokumen.buffer.byteLength > MAKS_DOKUMEN_BYTE)
        throw new AntreanError("isian_tidak_sah", "dokumen tidak boleh kosong atau lebih dari 100 MB.");
      dokumenBuf = i.dokumen.buffer;
    } else {
      const data = String(i.dokumen.base64 ?? "").replace(/^data:[^;]+;base64,/, "");
      if (!data || !/^[A-Za-z0-9+/]+={0,2}$/.test(data) || (data.length * 3) / 4 > MAKS_DOKUMEN_BYTE)
        throw new AntreanError("isian_tidak_sah", "dokumen.base64 tidak valid atau lebih dari 100 MB.");
      dokumenBuf = Buffer.from(data, "base64");
      if (!dokumenBuf.byteLength || dokumenBuf.byteLength > MAKS_DOKUMEN_BYTE)
        throw new AntreanError("isian_tidak_sah", "dokumen.base64 tidak valid atau lebih dari 100 MB.");
    }
    const caption = typeof i.dokumen.caption === "string" ? i.dokumen.caption.trim().slice(0, 1024) : "";
    dokumenMeta = { nama, mime, caption };
  }
  // Video & suara memakai berkas antre yang sama dengan dokumen (isi biner di disk, bukan di baris jsonb).
  let mediaMeta: { jenis: "video" | "suara"; mime: string; caption: string } | null = null;
  if (i.video) {
    const v = isiBase64("video", i.video, MIME_VIDEO, MAKS_VIDEO_BYTE);
    dokumenBuf = v.buf;
    mediaMeta = { jenis: "video", mime: v.mime, caption: typeof i.video.caption === "string" ? i.video.caption.trim().slice(0, 1024) : "" };
  } else if (i.suara) {
    const v = isiBase64("suara", i.suara, MIME_SUARA, MAKS_VIDEO_BYTE);
    dokumenBuf = v.buf;
    mediaMeta = { jenis: "suara", mime: v.mime, caption: "" };
  }
  const lokasi = i.lokasi ? lokasiDari(i.lokasi) : null;
  if (!teks && !isiKhusus) throw new AntreanError("isian_tidak_sah", "Isi `teks`, `gambar`, `video`, `suara`, `lokasi`, atau `dokumen`.");
  if (i.nomor.jalur === "resmi" && (mediaMeta?.jenis === "suara" || lokasi)) {
    const { sambunganSw } = await import("../wa-resmi");
    if (sambunganSw(i.nomor.id)) throw new AntreanError("isian_tidak_sah", "`suara` dan `lokasi` tidak tersedia di nomor resmi SendWia.");
  }
  // Sandbox: wajib sudah memverifikasi nomor penguji; nomor pribadi dibatasi ke nomor penguji, grup WhatsApp (@g.us) diizinkan untuk pengujian.
  if (sandboxAktif()) {
    if (!nomorUji()) throw new AntreanError("nomor_penguji_belum_ada", "Sandbox: daftarkan nomor penguji dulu di portal Developer (kirim WA berisi UJI <kode> ke nomor bot).");
    if (!grup && !tujuanNomorUji(ke)) throw new AntreanError("bukan_nomor_penguji", "Sandbox hanya boleh mengirim ke nomor penguji yang terverifikasi atau ke grup WhatsApp.");
  }
  const batas = lisensiSekarang()?.batas;
  // Nomor WhatsApp resmi (Cloud API): tanpa batas kontak baru dari kita (Meta membatasi lewat tier & template).
  const maksBaru = i.nomor.jalur === "resmi" ? TANPA_BATAS : (batas?.kontak_baru_hari ?? 50);
  const kini = sekarang();
  const sql = await db();
  return sql.begin(async (tx) => {
    // Satu penulis per nomor: hitungan kontak baru tidak bisa dilewati dengan permintaan serentak.
    await tx`SELECT pg_advisory_xact_lock(72727420, ${i.nomor.id})`;
    let baru = false;
    if (!grup) {
      const [lama] = await tx<{ ada: boolean }[]>`
        SELECT EXISTS (SELECT 1 FROM pesan_keluar WHERE number_id = ${i.nomor.id} AND ke = ${ke})
            OR EXISTS (SELECT 1 FROM percakapan WHERE number_id = ${i.nomor.id} AND telepon = ${ke}) AS ada`;
      baru = !lama.ada;
      if (baru) {
        const [{ n }] = await tx<{ n: number }[]>`
          SELECT COUNT(*)::int AS n FROM pesan_keluar WHERE number_id = ${i.nomor.id} AND kontak_baru AND dibuat >= ${awalHariWib(kini)}`;
        if (!tanpaBatas(maksBaru) && n >= maksBaru)
          throw new AntreanError("ditolak_anti_blokir", `Batas ${maksBaru} kontak baru per hari untuk nomor ini sudah tercapai. Kirim ke kontak yang sudah pernah chat, atau coba besok.`);
      }
    }
    // Berkas dokumen (hingga 100 MB) disimpan biner di disk sementara selama antre supaya baris jsonb PostgreSQL tetap kecil & cepat.
    const berkas = dokumenBuf ? await simpanBerkasAntre(dokumenBuf) : null;
    const dokumen = berkas && dokumenMeta ? { ...dokumenMeta, berkas } : null;
    const media = berkas && mediaMeta ? { ...mediaMeta, berkas } : null;
    const lain = { ...(media ? { media } : {}), ...(lokasi ? { lokasi } : {}), ...(i.kutip ? { kutip: i.kutip } : {}), ...(i.dicatat ? { dicatat: true } : {}) };
    try {
      const [r] = await tx<PesanKeluar[]>`
        INSERT INTO pesan_keluar (number_id, ke, isi, kontak_baru, dibuat, berubah)
        VALUES (${i.nomor.id}, ${ke}, ${tx.json({ teks, gambar, dokumen, ...(templat ? { templat: templat.t } : {}), ...lain } as never)}, ${baru}, ${kini}, ${kini})
        RETURNING id, number_id, ke, status, alasan, dibuat, berubah`;
      setImmediate(() => void putaranAntrean().catch(() => {}));
      return r;
    } catch (e) {
      await hapusBerkasAntre(berkas);
      throw e;
    }
  });
}

export async function pesanById(id: number): Promise<PesanKeluar | undefined> {
  if (!Number.isSafeInteger(id) || id <= 0) return undefined;
  const sql = await db();
  const [r] = await sql<PesanKeluar[]>`SELECT id, number_id, ke, status, alasan, dibuat, berubah FROM pesan_keluar WHERE id = ${id}`;
  return r;
}

// ---------- Pekerja ----------

interface Keadaan {
  /** Waktu kirim (ms) dalam 60 dtk terakhir per nomor, untuk batas per menit. */
  jejak: Map<number, number[]>;
  /** Kirim berikutnya paling cepat (ms) per nomor (jeda acak 1–3 dtk). */
  berikut: Map<number, number>;
  sibuk: Set<number>;
  timer: ReturnType<typeof setInterval> | null;
  jalan: boolean;
  lepas: (() => void) | null;
}
const g = globalThis as unknown as { __waMesinAntrean?: Keadaan };
const st = (g.__waMesinAntrean ??= { jejak: new Map(), berikut: new Map(), sibuk: new Set(), timer: null, jalan: false, lepas: null });

/** Jeda acak antar pesan per nomor (ms); uji bisa memperkecil lewat WA_SKALA_WAKTU di wa.ts tidak berlaku di sini. */
const jedaAcak = (): number => (process.env.ANTREAN_JEDA_MS ? Number(process.env.ANTREAN_JEDA_MS) : 1000 + Math.floor(Math.random() * 2000));

function bolehKirim(numberId: number, maksMenit: number, kiniMs: number): boolean {
  if ((st.berikut.get(numberId) ?? 0) > kiniMs) return false;
  const j = (st.jejak.get(numberId) ?? []).filter((t: number) => kiniMs - t < 60_000);
  st.jejak.set(numberId, j);
  return j.length < maksMenit;
}

/**
 * Satu putaran: nomor yang punya antrean (indeks parsial status='antre'), satu pesan tertua per nomor yang boleh
 * mengirim sekarang. Nomor berbeda berjalan bersamaan; satu nomor selalu berurutan.
 */
export async function putaranAntrean(): Promise<number> {
  if (st.jalan || !modeMesin()) return 0;
  st.jalan = true;
  let terkirim = 0;
  try {
    const sql = await db();
    const kini = sekarang();
    // Yang menunggu terlalu lama: gagal (beri tahu developer lewat webhook) dan bersihkan berkas sementara.
    const basi = await sql<{ id: number; number_id: number; berkas: string | null }[]>`
      UPDATE pesan_keluar SET status = 'gagal', alasan = 'tidak terkirim dalam 24 jam (nomor tidak terhubung / layanan nonaktif)', berubah = ${kini}, isi = isi - 'dokumen' - 'gambar'
       WHERE status = 'antre' AND dibuat < ${kini - UMUR_ANTRE_MAKS} RETURNING id, number_id, COALESCE(isi->'dokumen'->>'berkas', isi->'media'->>'berkas') AS berkas`;
    for (const b of basi) {
      await hapusBerkasAntre(b.berkas);
      void antrekanEvent("pesan.status", b.number_id, { id_pesan: String(b.id), status: "gagal" });
    }
    if (!layananBoleh() || !fiturBoleh("pesan.kirim")) return 0; // fitur dimatikan: pesan tertahan di antrean, tidak dibuang
    const maks = lisensiSekarang()?.batas.pesan_menit ?? 20;
    const nomor = await sql<{ number_id: number }[]>`SELECT DISTINCT number_id FROM pesan_keluar WHERE status = 'antre'`;
    const kiniMs = Date.now();
    // Nomor resmi (Cloud API): tanpa batas per menit & tanpa jeda acak dari kita (Meta: 80 mps, galat 130429 dicoba ulang).
    const resmi = new Set((await Promise.all(nomor.map((n) => nomorById(n.number_id)))).filter((n) => n?.jalur === "resmi").map((n) => n!.id));
    const kerja = nomor
      .filter((n) => !st.sibuk.has(n.number_id) && bolehKirim(n.number_id, resmi.has(n.number_id) || tanpaBatas(maks) ? Infinity : maks, kiniMs))
      .map((n) => kirimBerikut(n.number_id));
    terkirim = (await Promise.all(kerja)).filter(Boolean).length;
  } finally {
    st.jalan = false;
  }
  return terkirim;
}

async function kirimBerikut(numberId: number): Promise<boolean> {
  st.sibuk.add(numberId);
  try {
    const nomor = await nomorById(numberId);
    if (!nomor || infoSesi(nomor.sesi).status !== "WORKING") return false; // tunggu sampai terhubung
    const sql = await db();
    const [p] = await sql<{
      id: number;
      ke: string;
      isi: {
        teks: string;
        gambar: { data: string; mime: string; caption: string } | null;
        dokumen?: { berkas?: string; data?: string; nama: string; mime: string; caption: string } | null;
        templat?: TemplatKirim;
        media?: { jenis: "video" | "suara"; mime: string; caption: string; berkas: string };
        lokasi?: LokasiKirim;
        kutip?: { id: string; dariSaya: boolean; teks: string };
        dicatat?: boolean;
      };
    }[]>`
      SELECT id, ke, isi FROM pesan_keluar WHERE number_id = ${numberId} AND status = 'antre' ORDER BY id LIMIT 1`;
    if (!p) return false;
    const alamat = p.ke.endsWith("@g.us") ? p.ke : `${p.ke}@s.whatsapp.net`;
    const mulai = Date.now();
    st.jejak.set(numberId, [...(st.jejak.get(numberId) ?? []), mulai]);
    st.berikut.set(numberId, mulai + (nomor.jalur === "resmi" ? 0 : jedaAcak()));
    try {
      let waId: string;
      // Yang tampil di histori chat: teks & medianya (kiriman lewat API tidak bergema sebagai pesan dari HP).
      let label = "";
      const mediaCatat: MediaCatat[] = [];
      if (p.isi.templat) {
        waId = await kirimTemplat(nomor.sesi, alamat, p.isi.templat, tandaiKirimanSistem);
        await sql`UPDATE pesan_keluar SET status = 'terkirim', wa_id = ${waId}, berubah = ${sekarang()} WHERE id = ${p.id}`;
      } else if (p.isi.dokumen) {
        const buf = p.isi.dokumen.berkas
          ? await readFile(path.join(dirMedia(), p.isi.dokumen.berkas))
          : Buffer.from(p.isi.dokumen.data ?? "", "base64");
        waId = await kirimDokumen(
          nomor.sesi,
          alamat,
          buf,
          p.isi.dokumen.mime,
          p.isi.dokumen.nama,
          p.isi.dokumen.caption || p.isi.teks,
          tandaiKirimanSistem,
        );
        label = `[Dokumen "${p.isi.dokumen.nama}"]`;
        mediaCatat.push({ jenis: "dokumen", mime: p.isi.dokumen.mime, nama: p.isi.dokumen.nama, data: buf });
        // Data berkas di disk & DB tidak perlu disimpan lagi setelah terkirim.
        await hapusBerkasAntre(p.isi.dokumen.berkas);
        await sql`UPDATE pesan_keluar SET status = 'terkirim', wa_id = ${waId}, berubah = ${sekarang()}, isi = isi - 'dokumen' WHERE id = ${p.id}`;
      } else if (p.isi.media) {
        const m = p.isi.media;
        const buf = await readFile(path.join(dirMedia(), m.berkas));
        waId = m.jenis === "video" ? await kirimVideo(nomor.sesi, alamat, buf, m.mime, m.caption || p.isi.teks, tandaiKirimanSistem) : await kirimSuara(nomor.sesi, alamat, buf, m.mime, tandaiKirimanSistem);
        label = m.jenis === "video" ? "[Video]" : "[Pesan suara]";
        mediaCatat.push({ jenis: m.jenis, mime: m.mime, data: buf });
        await hapusBerkasAntre(m.berkas);
        await sql`UPDATE pesan_keluar SET status = 'terkirim', wa_id = ${waId}, berubah = ${sekarang()}, isi = isi - 'media' WHERE id = ${p.id}`;
      } else if (p.isi.lokasi) {
        waId = await kirimLokasi(nomor.sesi, alamat, p.isi.lokasi, tandaiKirimanSistem);
        label = teksLokasi(p.isi.lokasi);
        await sql`UPDATE pesan_keluar SET status = 'terkirim', wa_id = ${waId}, berubah = ${sekarang()} WHERE id = ${p.id}`;
      } else if (p.isi.gambar) {
        const buf = Buffer.from(p.isi.gambar.data, "base64");
        label = "[Foto]";
        mediaCatat.push({ jenis: "foto", mime: p.isi.gambar.mime, data: buf });
        waId = await kirimGambar(nomor.sesi, alamat, buf, p.isi.gambar.mime, p.isi.gambar.caption || p.isi.teks, tandaiKirimanSistem);
        // Data gambar tidak perlu disimpan lagi setelah terkirim.
        await sql`UPDATE pesan_keluar SET status = 'terkirim', wa_id = ${waId}, berubah = ${sekarang()}, isi = isi - 'gambar' WHERE id = ${p.id}`;
      } else {
        // Gema kiriman API bukan balasan manusia: AI tidak dijeda di chat ini.
        const k = p.isi.kutip;
        waId = await kirimTeks(nomor.sesi, alamat, p.isi.teks, tandaiKirimanSistem, k ? ({ key: { remoteJid: alamat, id: k.id, fromMe: k.dariSaya }, message: { conversation: k.teks } } as never) : null);
        await sql`UPDATE pesan_keluar SET status = 'terkirim', wa_id = ${waId}, berubah = ${sekarang()} WHERE id = ${p.id}`;
      }
      // Kiriman API tidak bergema: dicatat di histori supaya terlihat di dashboard dan AI tahu apa yang sedang dibalas
      // pelanggan. Chat nomor QR memakai LID bila dikenal, sama dengan pesan masuknya.
      const teksCatat = [p.isi.gambar?.caption || p.isi.dokumen?.caption || p.isi.media?.caption || p.isi.teks, label].filter(Boolean).join("\n");
      if (!p.isi.dicatat && !p.ke.endsWith("@g.us") && teksCatat)
        catatKirimanAwal({ numberId, sesi: nomor.sesi, telepon: p.ke, nama: null, teks: teksCatat, waId, media: mediaCatat, idChat: nomor.jalur === "resmi" ? undefined : await idChatTelepon(nomor.sesi, p.ke) });
      void antrekanEvent("pesan.status", numberId, { id_pesan: String(p.id), status: "terkirim" });
      return true;
    } catch (e) {
      // Nomor terputus di tengah jalan: biarkan menunggu (berkas di disk tetap utuh). Galat lain: gagal dengan alasannya.
      if (e instanceof WaError && /tidak terhubung/i.test(e.message)) return false;
      await hapusBerkasAntre(p.isi.dokumen?.berkas ?? p.isi.media?.berkas);
      const alasan = (e instanceof Error ? e.message : String(e)).slice(0, 300);
      await sql`UPDATE pesan_keluar SET status = 'gagal', alasan = ${alasan}, berubah = ${sekarang()}, isi = isi - 'dokumen' - 'gambar' WHERE id = ${p.id}`;
      void antrekanEvent("pesan.status", numberId, { id_pesan: String(p.id), status: "gagal" });
      return false;
    }
  } finally {
    st.sibuk.delete(numberId);
  }
}

/** Centang biru dari WhatsApp (ack >= 4) untuk pesan API: status 'dibaca' + event pesan.status. */
async function terimaAck(waId: string, status: number): Promise<void> {
  if (status < 4) return;
  const sql = await db();
  const r = await sql<{ id: number; number_id: number }[]>`
    UPDATE pesan_keluar SET status = 'dibaca', berubah = ${sekarang()} WHERE wa_id = ${waId} AND status = 'terkirim' RETURNING id, number_id`;
  for (const x of r) void antrekanEvent("pesan.status", x.number_id, { id_pesan: String(x.id), status: "dibaca" });
}

export function mulaiAntreanMesin(): void {
  if (!modeMesin() || st.timer) return;
  st.lepas = dengar((p) => (p.jenis === "pesan.status" ? terimaAck(p.waId, p.status) : undefined));
  st.timer = setInterval(() => void putaranAntrean().catch((e) => console.warn("[antrean] putaran gagal:", e instanceof Error ? e.message : e)), 1_000);
  st.timer.unref?.();
}

/** Hapus pesan_keluar > 30 hari, berkelompok. */
export async function bersihkanAntrean(kini = sekarang()): Promise<number> {
  const sql = await db();
  let total = 0;
  for (;;) {
    const r = await sql`
      DELETE FROM pesan_keluar WHERE id IN (SELECT id FROM pesan_keluar WHERE dibuat < ${kini - 30 * 86_400} AND status <> 'antre' LIMIT 5000) RETURNING id`;
    total += r.length;
    if (r.length < 5000) return total;
  }
}

/** Untuk uji. */
export function aturUlangAntreanUji(): void {
  st.jejak.clear();
  st.berikut.clear();
  st.sibuk.clear();
}
