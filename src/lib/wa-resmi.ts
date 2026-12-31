import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db, getSetting, sekarang, setSetting, transaksi } from "./db";
import { Readable } from "node:stream";
import { type MediaCatat, type SumberMedia } from "./media-chat";
import { type JenisMedia, MAKS_MEDIA_BYTE } from "./media-chat-def";
import { modeMesin } from "./mode";
import { kirimNotif } from "./notifikasi";
import { type Nomor, catatPercobaan, nomorById, semuaNomor, setJalur } from "./numbers";
import { pancarkan } from "./peristiwa";
import { dekripsiKredensial, enkripsiKredensial, samarkan } from "./rahasia";
import { tandaSahSendwia } from "./sendwia";
import { type Foto, MAKS_FOTO_BYTE, MIME_FOTO, type SesiNomor } from "./types";
import {
  type Audio,
  type EventWa,
  type JalurLuar,
  MAKS_SUARA,
  type TemplatKirim,
  WaError,
  ackDariLuar,
  bahayaDariLuar,
  digitWa,
  infoSesi,
  kabariDariLuar,
  logout,
  pasangJalurLuar,
} from "./wa";
import {
  type HasilTemplatSw,
  type KredSw,
  ajukanTemplatSw,
  cariTemplatSw,
  catatPakai,
  ajukanUlangSw,
  cekTemplatSw,
  daftarWebhookSw,
  hapusTemplatSw,
  hapusWebhookSw,
  kirimSw,
  pakaiBulanIni,
  pilihAkun,
  saldoSw,
  statusAkunSw,
  unggahSw,
} from "./wa-resmi-sendwia";
import {
  BATAS_GRATIS_BAWAAN,
  type EkstraTemplat,
  JATAH_GRATIS,
  JEDA_AI_DIALIHKAN_DTK,
  JEDA_TAUTAN_DTK,
  type KategoriSendwia,
  type ModeJatah,
  POLA_KEY_SENDWIA,
  type Penyedia,
  type SetelanSendwia,
  ackSendwia,
  isiPesanPindah,
  komponenSendwia,
  modeJatah,
  nilaiTemplat,
  rapikanNilaiSw,
  rapikanTombol,
  tautanPindah,
  teksAwalPindah,
  teksTemplat,
  tombolDinamis,
  variabelKurang,
} from "./wa-resmi-sendwia-def";
import {
  GRAPH_VERSI_BAWAAN,
  type IsiWebhook,
  type KebijakanJalur,
  type KodeTahap,
  type MasukanKredensial,
  NAMA_TEMPLAT_POLA,
  PORSI_KUOTA_TIER,
  TEMPLAT_BAWAAN,
  alasanTidakSehat,
  angkaTier,
  galatSementara,
  jelaskanGalatMeta,
  periksaIsiTemplat,
  statusKeAck,
  uraiKebijakan,
  uraiWebhook,
  variabelTemplat,
} from "./wa-resmi-def";

/**
 * Jalur WhatsApp resmi (Cloud API Meta) untuk nomor dengan numbers.jalur = 'resmi'.
 * Rencana: docs/plans/2026-11-18-followup-dua-jalur-wa-resmi.md.
 *
 * - Mendaftar ke wa.ts (pasangJalurLuar) saat dimuat: kirimTeks/kirimGambar/... di wa.ts otomatis lewat sini untuk
 *   nomor resmi, pesan masuk dari webhook masuk ke bridge.ts sebagai EventWa yang sama (kabariDariLuar), status
 *   sent/delivered/read/failed menjadi ack 2/3/4/0 (ackDariLuar) untuk follow-up.
 * - Kredensial per nomor (token System User + app secret) terenkripsi di nomor_resmi, didekripsi sekali ke memori.
 * - Webhook: /api/wa/meta/{kunci_webhook}. `kunci` memilih app secret SEBELUM body diurai; HMAC dicek, duplikat
 *   (Meta mengirim ulang sampai 7 hari) dibuang lewat LRU id, lalu langsung 200 (proses berjalan di latar).
 * - Tanpa polling: status, kualitas, dan template datang lewat webhook. Cadangan: cek nomor tiap 6 jam.
 */

interface Kred {
  /** meta = Cloud API langsung; sendwia = lewat SendWia (pnid = id akun SendWia, token = API key, rahasia = rahasia webhook). */
  penyedia: Penyedia;
  numberId: number;
  sesi: string;
  userId: number | null;
  label: string;
  pnid: string;
  waba: string;
  token: string;
  rahasia: string;
  kunciWebhook: string;
  verify: string;
  nomorTampil: string | null;
  namaTampil: string | null;
  kualitas: string | null;
  tier: string | null;
  status: string | null;
  alasan: string | null;
  bahaya: { pada: number; alasan: string } | null;
  sejak: number;
  webhookId: string | null;
  /** Nomor QR tujuan pindah saat jatah balasan gratis hampir habis (SendWia). */
  cadanganId: number | null;
  batasGratis: number;
  pesanPindah: string | null;
}

export interface BarisTemplat {
  nama: string;
  bahasa: string;
  kategori: string;
  kode_tahap: KodeTahap | null;
  isi: string;
  status: string;
  alasan: string | null;
  diperbarui: number;
  /** Tombol URL & footer (template nomor SendWia). */
  ekstra: EkstraTemplat | null;
}

interface Keadaan {
  perSesi: Map<string, Kred>;
  perKunci: Map<string, Kred>;
  perPnid: Map<string, Kred>;
  /** Template APPROVED per nomor per kode tahap (untuk follow-up, tanpa I/O). */
  tahap: Map<number, Map<string, { nama: string; bahasa: string; isi: string }>>;
  dimuat: Promise<void> | null;
  /** Id pesan/status yang sudah diproses (Meta mengirim ulang webhook yang lambat dijawab). */
  terlihat: Map<string, number>;
  rantai: Map<string, Promise<void>>;
  kuota: Map<string, { n: number; pada: number }>;
  timer: ReturnType<typeof setInterval> | null;
  /** Cek berkala nomor SendWia: template yang menunggu Meta & nomor yang terputus. */
  timerSw?: ReturnType<typeof setInterval> | null;
  kaitCrm?: KaitCrmSw | null;
}
const g = globalThis as unknown as { __waResmi?: Keadaan };
const st: Keadaan = (g.__waResmi ??= {
  perSesi: new Map(),
  perKunci: new Map(),
  perPnid: new Map(),
  tahap: new Map(),
  dimuat: null,
  terlihat: new Map(),
  rantai: new Map(),
  kuota: new Map(),
  timer: null,
});

const KUNCI_KEBIJAKAN = "jalur_wa";
const MAKS_TERLIHAT = 5_000;
const CEK_STATUS_MS = 6 * 3600_000;
const CEK_SENDWIA_MS = 10 * 60_000;

const graphDasar = (): string => (process.env.META_GRAPH_URL || `https://graph.facebook.com/${process.env.META_GRAPH_VERSI || GRAPH_VERSI_BAWAAN}`).replace(/\/+$/, "");
// Mesin self-host: alamat publik mesin itu sendiri (ALAMAT_PUBLIK), supaya webhook Meta developer langsung ke mesinnya.
const asalApp = (): string => (process.env.APP_URL || (modeMesin() ? process.env.ALAMAT_PUBLIK : "") || "https://chatgercep.com").trim().replace(/\/+$/, "");
export const urlWebhook = (kunci: string): string => `${asalApp()}/api/wa/meta/${kunci}`;
export const urlWebhookSw = (kunci: string): string => `${asalApp()}/api/wa/sendwia/${kunci}`;

// ---------- Kebijakan admin ----------

export async function kebijakanJalur(): Promise<KebijakanJalur> {
  return uraiKebijakan(await getSetting(KUNCI_KEBIJAKAN));
}
export async function simpanKebijakanJalur(k: KebijakanJalur): Promise<void> {
  await setSetting(KUNCI_KEBIJAKAN, uraiKebijakan(k));
}

// ---------- Graph API ----------

export class GalatMeta extends WaError {
  kode: number;
  constructor(kode: number, pesan: string) {
    super(pesan);
    this.kode = kode;
  }
}

async function graph<T>(token: string, metode: "GET" | "POST" | "DELETE", jalur: string, badan?: unknown, form?: FormData): Promise<T> {
  const url = /^https?:/.test(jalur) ? jalur : `${graphDasar()}/${jalur.replace(/^\/+/, "")}`;
  for (let coba = 0; ; coba++) {
    let r: Response;
    try {
      r = await fetch(url, {
        method: metode,
        headers: { Authorization: `Bearer ${token}`, ...(badan ? { "Content-Type": "application/json" } : {}) },
        body: form ?? (badan ? JSON.stringify(badan) : undefined),
        signal: AbortSignal.timeout(25_000),
      });
    } catch (e) {
      if (coba < 1) continue;
      throw new WaError(`Server Meta tidak bisa dihubungi (${e instanceof Error ? e.message : String(e)}).`, "Could not reach Meta's servers.");
    }
    const teks = await r.text();
    let j: Record<string, unknown> = {};
    try {
      j = teks ? (JSON.parse(teks) as Record<string, unknown>) : {};
    } catch {
      // bukan JSON (mis. halaman galat proxy)
    }
    if (r.ok) return j as T;
    const e = (j.error ?? {}) as { code?: number; message?: string; error_data?: { details?: string } };
    const kode = Number(e.code) || r.status;
    if (galatSementara(kode) && coba < 2) {
      await new Promise((ok) => setTimeout(ok, 800 * (coba + 1)));
      continue;
    }
    throw new GalatMeta(kode, jelaskanGalatMeta(kode, `Meta menolak permintaan: ${e.error_data?.details || e.message || `HTTP ${r.status}`}`));
  }
}

// ---------- Muat & daftar ----------

interface BarisResmi {
  penyedia: Penyedia;
  webhook_id: string | null;
  cadangan_id: number | null;
  batas_gratis: number;
  pesan_pindah: string | null;
  number_id: number;
  phone_number_id: string;
  waba_id: string;
  token_enkrip: string;
  rahasia_enkrip: string;
  kunci_webhook: string;
  verify_token: string;
  nomor_tampil: string | null;
  nama_tampil: string | null;
  kualitas: string | null;
  tier: string | null;
  status: string | null;
  alasan: string | null;
  diperbarui: number;
}

function jadiKred(b: BarisResmi, n: Nomor): Kred {
  return {
    penyedia: b.penyedia === "sendwia" ? "sendwia" : "meta",
    numberId: n.id,
    sesi: n.sesi,
    userId: n.user_id,
    label: n.label,
    pnid: b.phone_number_id,
    waba: b.waba_id,
    token: dekripsiKredensial(b.token_enkrip),
    rahasia: dekripsiKredensial(b.rahasia_enkrip),
    kunciWebhook: b.kunci_webhook,
    verify: b.verify_token,
    nomorTampil: b.nomor_tampil,
    namaTampil: b.nama_tampil,
    kualitas: b.kualitas,
    tier: b.tier,
    status: b.status,
    alasan: b.alasan,
    bahaya: null,
    sejak: Date.now(),
    webhookId: b.webhook_id,
    cadanganId: b.cadangan_id,
    batasGratis: b.batas_gratis ?? BATAS_GRATIS_BAWAAN,
    pesanPindah: b.pesan_pindah,
  };
}

function simpanDiMemori(k: Kred): void {
  const lama = st.perSesi.get(k.sesi);
  if (lama) {
    st.perKunci.delete(lama.kunciWebhook);
    st.perPnid.delete(lama.pnid);
  }
  st.perSesi.set(k.sesi, k);
  st.perKunci.set(k.kunciWebhook, k);
  st.perPnid.set(k.pnid, k);
}
function buangDariMemori(sesi: string): void {
  const k = st.perSesi.get(sesi);
  if (!k) return;
  st.perSesi.delete(sesi);
  st.perKunci.delete(k.kunciWebhook);
  st.perPnid.delete(k.pnid);
  st.tahap.delete(k.numberId);
}

async function muatTahap(numberId?: number): Promise<void> {
  const sql = await db();
  const baris = numberId
    ? await sql<{ number_id: number; kode_tahap: string; nama: string; bahasa: string; isi: string }[]>`
        SELECT number_id, kode_tahap, nama, bahasa, isi FROM templat_wa
         WHERE number_id = ${numberId} AND kode_tahap IS NOT NULL AND status = 'APPROVED'`
    : await sql<{ number_id: number; kode_tahap: string; nama: string; bahasa: string; isi: string }[]>`
        SELECT number_id, kode_tahap, nama, bahasa, isi FROM templat_wa WHERE kode_tahap IS NOT NULL AND status = 'APPROVED'`;
  if (numberId) st.tahap.delete(numberId);
  else st.tahap.clear();
  for (const b of baris) {
    let m = st.tahap.get(b.number_id);
    if (!m) st.tahap.set(b.number_id, (m = new Map()));
    m.set(b.kode_tahap, { nama: b.nama, bahasa: b.bahasa, isi: b.isi });
  }
}

/** Chat dari masa scan QR disatukan dengan chat WhatsApp resminya. Gagal = nomor tetap melayani, dicoba lagi saat server mulai. */
async function satukan(n: { id: number; sesi: string }): Promise<void> {
  try {
    const jumlah = await (await import("./satukan-chat")).satukanChat(n.id, n.sesi);
    if (jumlah) console.info(`[wa-resmi] nomor ${n.id}: ${jumlah} chat dari masa scan QR disatukan`);
  } catch (e) {
    console.error(`[wa-resmi] menyatukan chat nomor ${n.id}:`, e instanceof Error ? e.message : e);
  }
}

/** Muat semua nomor resmi ke memori (sekali; dipanggil saat server mulai dan oleh route webhook bila belum). */
export function muatResmi(): Promise<void> {
  return (st.dimuat ??= (async () => {
    const sql = await db();
    const [baris, nomor] = await Promise.all([
      sql<BarisResmi[]>`
        SELECT r.number_id, r.phone_number_id, r.waba_id, r.token_enkrip, r.rahasia_enkrip, r.kunci_webhook, r.verify_token,
               r.nomor_tampil, r.nama_tampil, r.kualitas, r.tier, r.status, r.alasan, r.diperbarui,
               r.penyedia, r.webhook_id, r.cadangan_id, r.batas_gratis, r.pesan_pindah
          FROM nomor_resmi r JOIN numbers n ON n.id = r.number_id
         WHERE r.aktif AND n.jalur = 'resmi'`,
      semuaNomor(),
    ]);
    const perId = new Map(nomor.map((n) => [n.id, n]));
    for (const b of baris) {
      const n = perId.get(b.number_id);
      if (!n) continue;
      await satukan(n); // sebelum pesan pertamanya diproses
      try {
        simpanDiMemori(jadiKred(b, n));
      } catch (e) {
        console.error(`[wa-resmi] kredensial nomor ${b.number_id} tidak bisa dibuka:`, e instanceof Error ? e.message : e);
      }
    }
    await muatTahap();
    if (!st.timer) {
      st.timer = setInterval(() => void segarkanSemua(), CEK_STATUS_MS);
      st.timer.unref?.();
    }
    if (!st.timerSw) {
      st.timerSw = setInterval(() => void cekSendwia().catch(() => {}), CEK_SENDWIA_MS);
      st.timerSw.unref?.();
    }
    if (baris.length) console.info(`[wa-resmi] ${st.perSesi.size} nomor memakai WhatsApp resmi`);
  })().catch((e) => {
    st.dimuat = null;
    // Database belum siap saat server mulai: dicoba lagi di latar (nomor resmi tidak boleh lama tidak terlayani).
    setTimeout(() => void muatResmi().catch(() => {}), 5_000).unref?.();
    throw e;
  }));
}

const kredDari = (sesi: string): Kred => {
  const k = st.perSesi.get(sesi);
  if (!k) throw new WaError("Nomor ini tidak memakai jalur WhatsApp resmi.", "This number is not on the official WhatsApp channel.");
  return k;
};

/** Tujuan kiriman: digit nomor HP. Chat lama Baileys yang hanya punya LID tidak bisa dihubungi lewat Cloud API. */
function tujuan(alamat: string): string {
  if (alamat.endsWith("@lid") || alamat.endsWith("@g.us")) {
    throw new WaError("Chat ini tidak punya nomor HP yang bisa dihubungi lewat WhatsApp resmi (ID tersembunyi / grup).", "This chat has no phone number reachable via official WhatsApp.");
  }
  const d = digitWa(alamat);
  if (!/^\d{8,15}$/.test(d)) throw new WaError("Nomor tujuan tidak valid.", "Invalid recipient number.");
  return d;
}

const idDari = (j: { messages?: { id?: string }[] }): string => {
  const id = j.messages?.[0]?.id;
  if (!id) throw new WaError("Meta tidak mengembalikan id pesan.", "Meta returned no message id.");
  return id;
};

async function kirimPesan(k: Kred, isi: Record<string, unknown>, padaId?: (id: string) => void): Promise<string> {
  const j = await graph<{ messages?: { id?: string }[] }>(k.token, "POST", `${k.pnid}/messages`, { messaging_product: "whatsapp", recipient_type: "individual", ...isi });
  const id = idDari(j);
  padaId?.(id);
  return id;
}

async function unggahMedia(k: Kred, data: Buffer, mime: string, nama: string): Promise<string> {
  const f = new FormData();
  f.append("messaging_product", "whatsapp");
  f.append("type", mime);
  f.append("file", new Blob([new Uint8Array(data)], { type: mime }), nama);
  const j = await graph<{ id?: string }>(k.token, "POST", `${k.pnid}/media`, undefined, f);
  if (!j.id) throw new WaError("Meta tidak mengembalikan id media.", "Meta returned no media id.");
  return j.id;
}

async function unduhMedia(k: Kred, id: string, maks: number): Promise<{ data: Buffer; mime: string } | null> {
  try {
    const info = await graph<{ url?: string; mime_type?: string; file_size?: number }>(k.token, "GET", id);
    if (!info.url || (info.file_size && info.file_size > maks)) return null;
    const r = await fetch(info.url, { headers: { Authorization: `Bearer ${k.token}` }, signal: AbortSignal.timeout(30_000) });
    if (!r.ok) return null;
    const data = Buffer.from(await r.arrayBuffer());
    if (data.length > maks) return null;
    return { data, mime: (info.mime_type || r.headers.get("content-type") || "").split(";")[0].trim() };
  } catch {
    return null;
  }
}

/** Isi media tersimpan dari Meta (id media) atau penyimpanan SendWia, sebagai aliran. null = sudah tidak ada di sana. */
export async function unduhMediaResmi(sesi: string, s: Exclude<SumberMedia, { j: "baileys" }>): Promise<Readable | null> {
  await muatResmi();
  let url: string | null;
  const kepala: Record<string, string> = {};
  if (s.j === "meta") {
    const k = st.perSesi.get(sesi);
    if (!k || k.penyedia !== "meta") return null;
    url = (await graph<{ url?: string }>(k.token, "GET", s.id)).url ?? null;
    kepala.Authorization = `Bearer ${k.token}`;
  } else url = mediaSahSw(s.url);
  if (!url) return null;
  const r = await fetch(url, { headers: kepala, redirect: "error", signal: AbortSignal.timeout(120_000) });
  if (!r.ok || !r.body || Number(r.headers.get("content-length") ?? 0) > MAKS_MEDIA_BYTE) {
    await r.body?.cancel().catch(() => {});
    return null;
  }
  return Readable.fromWeb(r.body as never);
}

/** Satu template terkirim = satu penerima unik di kuota tier WABA (24 jam bergulir). */
async function catatKirimanTemplat(waba: string, penerima: string): Promise<void> {
  const sql = await db();
  const t = sekarang();
  await sql`INSERT INTO kiriman_templat (waba_id, penerima, pada) VALUES (${waba}, ${penerima}, ${t})
            ON CONFLICT (waba_id, penerima) DO UPDATE SET pada = EXCLUDED.pada`;
  const q = st.kuota.get(waba);
  if (q) q.n += 1;
}

const jalur: JalurLuar = {
  punya: (nama) => st.perSesi.has(nama),
  info(nama): SesiNomor {
    const k = st.perSesi.get(nama);
    if (!k) return { status: "BELUM_ADA", waId: null, nama: null, alasan: null };
    const sakit = k.bahaya?.alasan ?? alasanTidakSehat(k);
    const putus = (k.status ?? "CONNECTED").toUpperCase() !== "CONNECTED";
    return { status: putus ? "FAILED" : "WORKING", waId: putus ? null : k.nomorTampil, nama: k.namaTampil, alasan: putus ? sakit : null };
  },
  kesehatan(nama) {
    const k = st.perSesi.get(nama);
    if (!k) return { stabilMs: 0, bahaya: null };
    const sakit = alasanTidakSehat(k);
    const bahaya = k.bahaya ?? (sakit ? { pada: Date.now(), alasan: sakit } : null);
    // Cloud API tidak punya soket yang putus-sambung: "stabil" sejak kredensial dimuat.
    return { stabilMs: Math.max(Date.now() - k.sejak, 24 * 3600_000), bahaya };
  },
  async kirimTeks(nama, alamat, teks, padaId, kutipId) {
    const k = kredDari(nama);
    if (k.penyedia === "sendwia") return kirimLewatSw(k, alamat, { type: "text", text: { body: teks }, ...(kutipId ? { context: { message_id: kutipId } } : {}) }, padaId);
    return kirimPesan(k, { to: tujuan(alamat), type: "text", text: { body: teks, preview_url: false }, ...(kutipId ? { context: { message_id: kutipId } } : {}) }, padaId);
  },
  async kirimGambar(nama, alamat, gambar, mime, caption, padaId) {
    const k = kredDari(nama);
    if (k.penyedia === "sendwia") return mediaSw(k, alamat, "image", gambar, mime, `foto.${mime.split("/")[1] || "jpg"}`, caption, padaId);
    const to = tujuan(alamat);
    const id = await unggahMedia(k, gambar, mime, `foto.${mime.split("/")[1] || "jpg"}`);
    return kirimPesan(k, { to, type: "image", image: { id, ...(caption ? { caption } : {}) } }, padaId);
  },
  async kirimVideo(nama, alamat, video, mime, caption, padaId) {
    const k = kredDari(nama);
    if (k.penyedia === "sendwia") return mediaSw(k, alamat, "video", video, mime, "video.mp4", caption, padaId);
    const to = tujuan(alamat);
    const id = await unggahMedia(k, video, mime, "video.mp4");
    return kirimPesan(k, { to, type: "video", video: { id, ...(caption ? { caption } : {}) } }, padaId);
  },
  async kirimDokumen(nama, alamat, dokumen, mime, namaBerkas, caption, padaId) {
    const k = kredDari(nama);
    // SendWia memakai caption dokumen sebagai nama berkas.
    if (k.penyedia === "sendwia") return mediaSw(k, alamat, "document", dokumen, mime, namaBerkas, caption || namaBerkas, padaId);
    const to = tujuan(alamat);
    const id = await unggahMedia(k, dokumen, mime, namaBerkas);
    return kirimPesan(k, { to, type: "document", document: { id, filename: namaBerkas, ...(caption ? { caption } : {}) } }, padaId);
  },
  async kirimSuara(nama, alamat, suara, mime, padaId) {
    const k = kredDari(nama);
    if (k.penyedia === "sendwia") throw new WaError("Kirim suara tidak tersedia di nomor resmi SendWia.", "Sending audio is not available on SendWia official numbers.");
    const id = await unggahMedia(k, suara, mime, `suara.${mime.split("/")[1] || "ogg"}`);
    return kirimPesan(k, { to: tujuan(alamat), type: "audio", audio: { id } }, padaId);
  },
  async kirimLokasi(nama, alamat, l, padaId) {
    const k = kredDari(nama);
    if (k.penyedia === "sendwia") throw new WaError("Kirim lokasi tidak tersedia di nomor resmi SendWia.", "Sending a location is not available on SendWia official numbers.");
    return kirimPesan(k, { to: tujuan(alamat), type: "location", location: { latitude: l.lat, longitude: l.lng, ...(l.nama ? { name: l.nama } : {}), ...(l.alamat ? { address: l.alamat } : {}) } }, padaId);
  },
  async kirimReaksi(nama, alamat, pesanId, emoji) {
    const k = kredDari(nama);
    if (k.penyedia === "sendwia") throw new WaError("Reaksi tidak tersedia di nomor resmi SendWia.", "Reactions are not available on SendWia official numbers.");
    await kirimPesan(k, { to: tujuan(alamat), type: "reaction", reaction: { message_id: pesanId, emoji } });
  },
  async kirimTemplat(nama, alamat, t: TemplatKirim, padaId) {
    const k = kredDari(nama);
    if (k.penyedia === "sendwia") return templatSw(k, alamat, t, padaId);
    const to = tujuan(alamat);
    const parameters = Object.entries(t.variabel).map(([n, v]) => ({ type: "text", parameter_name: n, text: v }));
    const id = await kirimPesan(
      k,
      { to, type: "template", template: { name: t.nama, language: { code: t.bahasa }, ...(parameters.length ? { components: [{ type: "body", parameters }] } : {}) } },
      padaId,
    );
    await catatKirimanTemplat(k.waba, to).catch(() => {});
    return id;
  },
  async tandaiDibaca(nama, ids) {
    const k = kredDari(nama);
    if (k.penyedia === "sendwia") return; // SendWia tidak punya tanda baca lewat API
    // Cukup pesan terakhir: Meta menandai pesan sebelumnya ikut terbaca.
    const id = ids[ids.length - 1];
    if (id) await graph(k.token, "POST", `${k.pnid}/messages`, { messaging_product: "whatsapp", status: "read", message_id: id });
  },
  async lepas(nama) {
    const k = st.perSesi.get(nama);
    if (!k) return;
    await lepasResmi(k.numberId);
  },
};
pasangJalurLuar(jalur);

// ---------- Webhook ----------

/** Cocokkan X-Hub-Signature-256 dengan HMAC-SHA256(body mentah, app secret). Waktu konstan. */
export function tandaSahMeta(body: string, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const harap = Buffer.from(createHmac("sha256", appSecret).update(body, "utf8").digest("hex"), "utf8");
  const dapat = Buffer.from(header.slice(7).toLowerCase(), "utf8");
  return harap.length === dapat.length && timingSafeEqual(harap, dapat);
}

function sudahTerlihat(id: string): boolean {
  if (st.terlihat.has(id)) return true;
  st.terlihat.set(id, Date.now());
  if (st.terlihat.size > MAKS_TERLIHAT) {
    const tua = st.terlihat.keys().next().value;
    if (tua) st.terlihat.delete(tua);
  }
  return false;
}

function antre(sesi: string, kerja: () => Promise<void>): void {
  const lalu = st.rantai.get(sesi) ?? Promise.resolve();
  const berikut = lalu.then(kerja).catch((e) => console.error(`[wa-resmi ${sesi}] gagal memproses webhook:`, e instanceof Error ? e.message : e));
  st.rantai.set(sesi, berikut);
  void berikut.finally(() => {
    if (st.rantai.get(sesi) === berikut) st.rantai.delete(sesi);
  });
}

/** Jabat tangan GET dari Meta saat webhook dipasang di App Dashboard. Mengembalikan challenge atau null. */
export async function verifikasiWebhook(kunci: string, mode: string | null, token: string | null, challenge: string | null): Promise<string | null> {
  await muatResmi();
  const k = st.perKunci.get(kunci) ?? (await kredTidakAktif(kunci));
  if (!k || mode !== "subscribe" || !token || !challenge) return null;
  const a = Buffer.from(token);
  const b = Buffer.from(k.verify);
  if (a.length !== b.length) return null;
  return timingSafeEqual(a, b) ? challenge : null;
}

/** Kredensial dari database untuk kunci webhook yang belum aktif di memori (jabat tangan sebelum nomor aktif). */
async function kredTidakAktif(kunci: string): Promise<{ verify: string } | null> {
  const sql = await db();
  const [r] = await sql<{ verify_token: string }[]>`SELECT verify_token FROM nomor_resmi WHERE kunci_webhook = ${kunci}`;
  return r ? { verify: r.verify_token } : null;
}

/**
 * POST webhook. Mengembalikan kode HTTP. Pemrosesan isi berjalan di latar (antrean per nomor), supaya Meta mendapat 200
 * secepatnya; event yang sama tidak diproses dua kali.
 */
export async function terimaWebhook(kunci: string, body: string, tanda: string | null): Promise<number> {
  await muatResmi();
  const k = st.perKunci.get(kunci);
  if (!k || k.penyedia !== "meta") return 404;
  if (!tandaSahMeta(body, tanda, k.rahasia)) return 401;
  let isi: unknown;
  try {
    isi = JSON.parse(body);
  } catch {
    return 400;
  }
  prosesIsi(uraiWebhook(isi), k);
  return 200;
}

/** Nomor tujuan event: phone_number_id di payload, tetapi hanya nomor yang memakai app secret yang sama (aplikasi Meta yang sama). */
function kredUntuk(pnid: string, dari: Kred): Kred | null {
  const k = st.perPnid.get(pnid);
  return k && k.rahasia === dari.rahasia ? k : null;
}

function prosesIsi(w: IsiWebhook, dari: Kred): void {
  for (const p of w.pesan) {
    const k = kredUntuk(p.pnid, dari);
    if (!k || sudahTerlihat(`m:${p.id}`)) continue;
    const alamat = `${p.dari}@s.whatsapp.net`;
    const ev: EventWa = {
      jenis: "pesan",
      sesi: k.sesi,
      id: p.id,
      chat: alamat,
      alamat,
      dariSaya: false,
      teks: p.teks,
      lampiran: p.lampiran,
      waktu: p.waktu,
      telepon: p.dari,
      namaPengirim: p.nama,
      media: p.media,
      kutip: { key: { id: p.id, remoteJid: alamat, fromMe: false } } as never,
      foto: p.foto ? () => fotoDari(k, p.foto!.id) : null,
      suara: p.suara ? () => suaraDari(k, p.suara!.id) : null,
      // Meta tidak menyebut ukuran di webhook: foto, suara & stiker dianggap kecil (batas Meta 5 MB / 16 MB / 500 KB).
      berkas: p.berkas ? { jenis: p.berkas.jenis, mime: p.berkas.mime, nama: p.berkas.nama, kecil: lazimKecil(p.berkas.jenis), sumber: { j: "meta", id: p.berkas.id } } : null,
      kutipan: null,
      iklan: p.iklan ?? null,
    };
    antre(k.sesi, () => kabariDariLuar(ev));
  }
  for (const s of w.status) {
    const k = kredUntuk(s.pnid, dari);
    const ack = statusKeAck(s.status);
    if (!k || ack === null || sudahTerlihat(`s:${s.id}:${s.status}`)) continue;
    ackDariLuar(k.sesi, s.id, ack);
    if (s.galat) {
      console.warn(`[wa-resmi ${k.sesi}] pesan ${s.id} gagal: ${s.galat.kode} ${s.galat.judul}`);
      if (s.galat.kode === 190 || s.galat.kode === 368) tandaiBahaya(k, jelaskanGalatMeta(s.galat.kode, s.galat.judul));
    }
  }
  if (w.templat.length) antre(`templat:${dari.waba}`, () => terapkanTemplat(w.templat));
  if (w.kualitas.length) antre(`kualitas:${dari.waba}`, () => terapkanKualitas(w.kualitas));
}

/** Webhook resmi tidak membawa ukuran berkas: yang lazimnya kecil langsung disimpan, video & dokumen saat dibuka. */
const lazimKecil = (j: JenisMedia): boolean => j === "foto" || j === "suara" || j === "stiker";

async function fotoDari(k: Kred, id: string): Promise<Foto | null> {
  const m = await unduhMedia(k, id, MAKS_FOTO_BYTE);
  if (!m || !(MIME_FOTO as readonly string[]).includes(m.mime)) return null;
  return { mime: m.mime as Foto["mime"], data: m.data.toString("base64") };
}
async function suaraDari(k: Kred, id: string): Promise<Audio | null> {
  const m = await unduhMedia(k, id, MAKS_SUARA.byte);
  return m ? { data: m.data, mime: m.mime || "audio/ogg", detik: 0 } : null;
}

function tandaiBahaya(k: Kred, alasan: string): void {
  k.bahaya = { pada: Date.now(), alasan };
  bahayaDariLuar(k.sesi, alasan);
}

async function nomorSeWaba(waba: string): Promise<Kred[]> {
  return [...st.perSesi.values()].filter((k) => k.waba === waba);
}

async function terapkanTemplat(daftar: IsiWebhook["templat"]): Promise<void> {
  const sql = await db();
  const t = sekarang();
  for (const u of daftar) {
    const kred = await nomorSeWaba(u.waba);
    if (!kred.length) continue;
    const ids = kred.map((k) => k.numberId);
    const baris = await sql<{ number_id: number; kode_tahap: string | null }[]>`
      UPDATE templat_wa SET status = ${u.status}, alasan = ${u.alasan}, meta_id = COALESCE(${u.metaId}, meta_id), diperbarui = ${t}
       WHERE number_id = ANY(${ids}) AND nama = ${u.nama} AND (${u.bahasa}::text IS NULL OR bahasa = ${u.bahasa})
       RETURNING number_id, kode_tahap`;
    for (const b of baris) {
      if (u.status === "APPROVED" && u.bahasa) await pakaiPengganti(b.number_id, u.nama, u.bahasa);
      await muatTahap(b.number_id);
      const k = kred.find((x) => x.numberId === b.number_id);
      pancarkan({ jenis: "templat.status", numberId: b.number_id, nama: u.nama, status: u.status, alasan: u.alasan });
      if (k?.userId && (u.status === "PAUSED" || u.status === "DISABLED" || u.status === "REJECTED")) {
        const kata = u.status === "REJECTED" ? "ditolak" : u.status === "PAUSED" ? "dijeda" : "dimatikan";
        await kirimNotif(k.userId, {
          jenis: "nomor",
          judul: { id: `Template ${u.nama} ${kata} Meta`, en: `Template ${u.nama} ${u.status.toLowerCase()} by Meta` },
          isi: {
            id: `${u.alasan ? `Alasan: ${u.alasan}. ` : ""}Follow-up yang memakai template ini berhenti mengirim di luar jendela 24 jam sampai templatnya diperbaiki di menu Follow-up.`,
            en: `${u.alasan ? `Reason: ${u.alasan}. ` : ""}Follow-ups using this template stop sending outside the 24-hour window until it is fixed in the Follow-up menu.`,
          },
          tautan: `/nomor/${k.numberId}#followup`,
          kunci: `templat:${k.numberId}:${u.nama}:${u.status}:${t}`,
        });
      }
    }
  }
}

async function terapkanKualitas(daftar: IsiWebhook["kualitas"]): Promise<void> {
  for (const u of daftar) {
    for (const k of await nomorSeWaba(u.waba)) {
      if (u.nomor && k.nomorTampil && u.nomor !== k.nomorTampil) continue;
      await segarkanStatus(k.numberId).catch(() => {});
      pancarkan({ jenis: "nomor.kualitas", numberId: k.numberId, peristiwa: u.peristiwa, tier: u.tier, kualitas: k.kualitas });
      if (u.peristiwa === "DOWNGRADE" || u.peristiwa === "FLAGGED") {
        tandaiBahaya(k, `Meta menandai nomor (${u.peristiwa}${u.tier ? `, batas ${u.tier}` : ""})`);
      } else if (u.peristiwa === "UNFLAGGED" || u.peristiwa === "UPGRADE") {
        k.bahaya = null;
      }
    }
  }
}

// ---------- Pasang / lepas ----------

interface InfoNomorMeta {
  display_phone_number?: string;
  verified_name?: string;
  quality_rating?: string;
  messaging_limit_tier?: string;
  status?: string;
  code_verification_status?: string;
}
const FIELD_NOMOR = "display_phone_number,verified_name,quality_rating,messaging_limit_tier,status,code_verification_status";

export interface HasilPasang {
  webhook_url: string;
  verify_token: string;
  nomor: string | null;
  nama: string | null;
  peringatan: string[];
}

/**
 * Pasang jalur resmi untuk sebuah nomor: kredensial dicek ke Meta, nomor didaftarkan (bila PIN diisi), WABA
 * dilanggankan ke aplikasi, lalu kredensial disimpan terenkripsi dan sesi Baileys nomor itu dilepas.
 */
export async function pasangResmi(numberId: number, m: MasukanKredensial): Promise<HasilPasang> {
  const n = await nomorById(numberId);
  if (!n) throw new WaError("Nomor tidak ditemukan.", "Number not found.");
  const sql = await db();
  const [lain] = await sql<{ number_id: number }[]>`SELECT number_id FROM nomor_resmi WHERE phone_number_id = ${m.phone_number_id} AND number_id <> ${numberId}`;
  if (lain) throw new WaError("Phone number ID ini sudah dipasang di nomor lain.", "This phone number ID is already used by another number.");

  const info = await graph<InfoNomorMeta>(m.token, "GET", `${m.phone_number_id}?fields=${FIELD_NOMOR}`);
  const peringatan: string[] = [];
  if (m.pin) {
    try {
      await graph(m.token, "POST", `${m.phone_number_id}/register`, { messaging_product: "whatsapp", pin: m.pin });
    } catch (e) {
      peringatan.push(`Pendaftaran nomor ke Cloud API: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  try {
    await graph(m.token, "POST", `${m.waba_id}/subscribed_apps`);
  } catch (e) {
    peringatan.push(`Langganan webhook WABA: ${e instanceof Error ? e.message : String(e)}`);
  }

  const t = sekarang();
  const [ada] = await sql<{ kunci_webhook: string; verify_token: string }[]>`SELECT kunci_webhook, verify_token FROM nomor_resmi WHERE number_id = ${numberId}`;
  const kunci = ada?.kunci_webhook ?? randomBytes(18).toString("base64url");
  const verify = ada?.verify_token ?? randomBytes(18).toString("base64url");
  const nomorTampil = (info.display_phone_number ?? "").replace(/\D/g, "") || null;
  await sql`
    INSERT INTO nomor_resmi (number_id, phone_number_id, waba_id, token_enkrip, rahasia_enkrip, kunci_webhook, verify_token,
                             nomor_tampil, nama_tampil, kualitas, tier, status, alasan, aktif, diperbarui)
    VALUES (${numberId}, ${m.phone_number_id}, ${m.waba_id}, ${enkripsiKredensial(m.token)}, ${enkripsiKredensial(m.app_secret)}, ${kunci}, ${verify},
            ${nomorTampil}, ${info.verified_name ?? null}, ${info.quality_rating ?? null}, ${info.messaging_limit_tier ?? null}, ${info.status ?? null}, null, true, ${t})
    ON CONFLICT (number_id) DO UPDATE SET
      phone_number_id = EXCLUDED.phone_number_id, waba_id = EXCLUDED.waba_id, token_enkrip = EXCLUDED.token_enkrip,
      rahasia_enkrip = EXCLUDED.rahasia_enkrip, nomor_tampil = EXCLUDED.nomor_tampil, nama_tampil = EXCLUDED.nama_tampil,
      kualitas = EXCLUDED.kualitas, tier = EXCLUDED.tier, status = EXCLUDED.status, alasan = null, aktif = true, diperbarui = EXCLUDED.diperbarui`;

  // Sesi Baileys nomor ini dilepas lebih dulu (satu nomor satu jalur), baru jalur resmi dipasang di memori.
  if (n.jalur !== "resmi") {
    await logout(n.sesi).catch(() => {});
    await setJalur(numberId, "resmi");
    await satukan(n);
  }
  if (nomorTampil) {
    await sql`UPDATE numbers SET wa_id = NULL WHERE wa_id = ${nomorTampil} AND id <> ${numberId}`;
    await sql`UPDATE numbers SET wa_id = ${nomorTampil}, nama_wa = COALESCE(${info.verified_name ?? null}, nama_wa), last_connected_at = ${t} WHERE id = ${numberId}`;
    // Free trial dimulai / nomor dicatat sama seperti nomor QR (numbers.catatTerhubung).
    await transaksi((tx) => catatPercobaan(tx, numberId, nomorTampil));
  }
  const baru = await nomorById(numberId);
  const [b] = await sql<BarisResmi[]>`SELECT * FROM nomor_resmi WHERE number_id = ${numberId}`;
  if (baru && b) simpanDiMemori(jadiKred(b, baru));
  await muatTahap(numberId);
  pancarkan({ jenis: "nomor.terhubung", sesi: n.sesi, waId: nomorTampil ?? "", nama: info.verified_name ?? null });
  return { webhook_url: urlWebhook(kunci), verify_token: verify, nomor: nomorTampil, nama: info.verified_name ?? null, peringatan };
}

/** Kembali ke jalur Baileys (scan QR). Kredensial dinonaktifkan, tidak dihapus (bisa dipasang lagi). */
export async function lepasResmi(numberId: number): Promise<void> {
  const n = await nomorById(numberId);
  const sql = await db();
  // SendWia: webhook-nya dicabut supaya SendWia berhenti mengirim event ke sini (nomornya di SendWia tidak disentuh).
  const [b] = await sql<{ penyedia: string; token_enkrip: string; webhook_id: string | null }[]>`
    SELECT penyedia, token_enkrip, webhook_id FROM nomor_resmi WHERE number_id = ${numberId} AND aktif`;
  if (b?.penyedia === "sendwia" && b.webhook_id) {
    try {
      await hapusWebhookSw(dekripsiKredensial(b.token_enkrip), b.webhook_id);
    } catch {
      // kredensial tidak bisa dibuka: tetap dilepas
    }
  }
  await sql`UPDATE nomor_resmi SET aktif = false, webhook_id = CASE WHEN penyedia = 'sendwia' THEN NULL ELSE webhook_id END, diperbarui = ${sekarang()} WHERE number_id = ${numberId}`;
  if (n) {
    buangDariMemori(n.sesi);
    if (n.jalur === "resmi") await setJalur(numberId, "baileys");
  }
}

/** Ambil ulang kualitas, tier, dan status nomor dari Meta. */
export async function segarkanStatus(numberId: number): Promise<void> {
  const k = [...st.perSesi.values()].find((x) => x.numberId === numberId);
  if (!k) return;
  const sql = await db();
  if (k.penyedia === "sendwia") {
    const a = await statusAkunSw(kredSw(k));
    if (!a) k.alasan = "SendWia tidak menjawab";
    else {
      k.status = a.status;
      k.namaTampil = a.nama ?? k.namaTampil;
      k.alasan = null;
      const sakit = alasanTidakSehat(k);
      if (sakit) tandaiBahaya(k, sakit);
      else k.bahaya = null;
    }
    await sql`UPDATE nomor_resmi SET status = ${k.status}, nama_tampil = ${k.namaTampil}, alasan = ${k.alasan}, diperbarui = ${sekarang()} WHERE number_id = ${numberId}`;
    return;
  }
  try {
    const info = await graph<InfoNomorMeta>(k.token, "GET", `${k.pnid}?fields=${FIELD_NOMOR}`);
    k.kualitas = info.quality_rating ?? k.kualitas;
    k.tier = info.messaging_limit_tier ?? k.tier;
    k.status = info.status ?? k.status;
    k.namaTampil = info.verified_name ?? k.namaTampil;
    k.alasan = null;
    const sakit = alasanTidakSehat(k);
    if (sakit && !k.bahaya) tandaiBahaya(k, sakit);
    if (!sakit && k.bahaya && Date.now() - k.bahaya.pada > 6 * 3600_000) k.bahaya = null;
  } catch (e) {
    k.alasan = e instanceof Error ? e.message : String(e);
    if (e instanceof GalatMeta && (e.kode === 190 || e.kode === 10 || e.kode === 200)) {
      k.status = "TOKEN_DITOLAK";
      tandaiBahaya(k, k.alasan);
    }
  }
  await sql`UPDATE nomor_resmi SET kualitas = ${k.kualitas}, tier = ${k.tier}, status = ${k.status}, nama_tampil = ${k.namaTampil}, alasan = ${k.alasan}, diperbarui = ${sekarang()}
             WHERE number_id = ${numberId}`;
}

async function segarkanSemua(): Promise<void> {
  for (const k of [...st.perSesi.values()]) await segarkanStatus(k.numberId).catch(() => {});
}

// ---------- Kuota & jendela ----------

/** Penerima unik template WABA ini dalam 24 jam (disimpan 60 dtk di memori). */
export async function kuotaTerpakai(waba: string): Promise<number> {
  const q = st.kuota.get(waba);
  if (q && Date.now() - q.pada < 60_000) return q.n;
  const sql = await db();
  const [r] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM kiriman_templat WHERE waba_id = ${waba} AND pada > ${sekarang() - 86400}`;
  st.kuota.set(waba, { n: r.n, pada: Date.now() });
  return r.n;
}

export interface KesiapanTemplat {
  nama: string;
  bahasa: string;
  isi: string;
}

/** Template APPROVED untuk tahap follow-up di nomor ini (memori), atau null. */
export function templatTahap(numberId: number, kode: KodeTahap): KesiapanTemplat | null {
  return st.tahap.get(numberId)?.get(kode) ?? null;
}

/** null = boleh mengirim template; selain itu alasan menahan (kuota tier WABA hampir habis). */
export async function alasanKuota(numberId: number): Promise<string | null> {
  const k = [...st.perSesi.values()].find((x) => x.numberId === numberId);
  if (!k) return "Nomor tidak memakai jalur resmi";
  const batas = angkaTier(k.tier) ?? 250;
  if (!Number.isFinite(batas)) return null;
  const n = await kuotaTerpakai(k.waba);
  return n >= Math.floor(batas * PORSI_KUOTA_TIER) ? `Kuota penerima harian Meta hampir habis (${n} dari ${batas} dalam 24 jam)` : null;
}

export const nomorResmi = (sesi: string): boolean => st.perSesi.has(sesi);

// ---------- Status untuk UI / API ----------

export interface StatusResmi {
  jalur: "baileys" | "resmi";
  penyedia: Penyedia | null;
  kebijakan: KebijakanJalur;
  phone_number_id: string | null;
  waba_id: string | null;
  token: string | null;
  nomor: string | null;
  nama: string | null;
  kualitas: string | null;
  tier: string | null;
  status: string | null;
  alasan: string | null;
  webhook_url: string | null;
  verify_token: string | null;
  kuota: { terpakai: number; batas: number | null } | null;
}

export async function statusResmi(numberId: number): Promise<StatusResmi> {
  const [n, kebijakan] = await Promise.all([nomorById(numberId), kebijakanJalur()]);
  const k = n ? st.perSesi.get(n.sesi) : undefined;
  if (!n || !k) {
    const sql = await db();
    const [b] = await sql<{ penyedia: Penyedia; phone_number_id: string; waba_id: string; kunci_webhook: string; verify_token: string; nomor_tampil: string | null; nama_tampil: string | null }[]>`
      SELECT penyedia, phone_number_id, waba_id, kunci_webhook, verify_token, nomor_tampil, nama_tampil FROM nomor_resmi WHERE number_id = ${numberId}`;
    const sw = b?.penyedia === "sendwia";
    return {
      jalur: "baileys",
      penyedia: b?.penyedia ?? null,
      kebijakan,
      phone_number_id: b?.phone_number_id ?? null,
      waba_id: b?.waba_id ?? null,
      token: null,
      nomor: b?.nomor_tampil ?? null,
      nama: b?.nama_tampil ?? null,
      kualitas: null,
      tier: null,
      status: null,
      alasan: null,
      webhook_url: b ? (sw ? urlWebhookSw(b.kunci_webhook) : urlWebhook(b.kunci_webhook)) : null,
      verify_token: b && !sw ? b.verify_token : null,
      kuota: null,
    };
  }
  const batas = angkaTier(k.tier);
  const sw = k.penyedia === "sendwia";
  return {
    jalur: "resmi",
    penyedia: k.penyedia,
    kebijakan,
    phone_number_id: k.pnid,
    waba_id: k.waba,
    token: samarkan(k.token),
    nomor: k.nomorTampil,
    nama: k.namaTampil,
    kualitas: k.kualitas,
    tier: k.tier,
    status: k.status,
    alasan: k.bahaya?.alasan ?? k.alasan,
    webhook_url: sw ? urlWebhookSw(k.kunciWebhook) : urlWebhook(k.kunciWebhook),
    verify_token: sw ? null : k.verify,
    kuota: { terpakai: await kuotaTerpakai(k.waba), batas: batas === null ? null : Number.isFinite(batas) ? batas : null },
  };
}

/** Boleh memasang jalur resmi di nomor ini menurut kebijakan admin? (Admin selalu boleh.) */
export async function bolehResmi(adalahAdmin: boolean): Promise<boolean> {
  if (adalahAdmin) return true;
  return (await kebijakanJalur()) !== "baileys";
}

// ---------- Template ----------

export async function daftarTemplat(numberId: number): Promise<BarisTemplat[]> {
  const sql = await db();
  const b = await sql<BarisTemplat[]>`
    SELECT nama, bahasa, kategori, kode_tahap, isi, status, alasan, diperbarui, ekstra FROM templat_wa
     WHERE number_id = ${numberId} ORDER BY kode_tahap NULLS LAST, status = 'APPROVED', nama, bahasa LIMIT 200`;
  return [...b];
}

const kredNomor = async (numberId: number): Promise<Kred> => {
  const n = await nomorById(numberId);
  const k = n ? st.perSesi.get(n.sesi) : undefined;
  if (!k) throw new WaError("Pasang jalur WhatsApp resmi di nomor ini dulu.", "Set up the official WhatsApp channel on this number first.");
  return k;
};

/** Template ini baru disetujui Meta: template lama di tahap follow-up yang sama dilepas. */
async function pakaiPengganti(numberId: number, nama: string, bahasa: string): Promise<void> {
  const sql = await db();
  await sql`
    UPDATE templat_wa l SET kode_tahap = NULL FROM templat_wa b
     WHERE b.number_id = ${numberId} AND b.nama = ${nama} AND b.bahasa = ${bahasa} AND b.status = 'APPROVED'
       AND l.number_id = b.number_id AND l.kode_tahap = b.kode_tahap AND (l.nama, l.bahasa) <> (b.nama, b.bahasa)`;
}

/** Simpan (dan ajukan ke Meta) template. Isi divalidasi; template yang sudah ada diganti lalu diajukan ulang. */
export interface MasukanTemplat {
  nama: string;
  isi: string;
  kode_tahap?: string | null;
  bahasa?: string;
  /** Khusus nomor SendWia: kategori Meta, contoh isi variabel, tombol URL & footer. */
  kategori?: KategoriSendwia;
  contoh?: Record<string, unknown>;
  ekstra?: EkstraTemplat;
}

export async function simpanTemplat(numberId: number, t: MasukanTemplat): Promise<BarisTemplat> {
  const nama = t.nama.trim().toLowerCase();
  if (!NAMA_TEMPLAT_POLA.test(nama)) throw new WaError("Nama template hanya huruf kecil, angka, dan garis bawah (maks 100).", "Template name: lowercase letters, digits and underscores only.");
  const isi = t.isi.trim();
  const k = await kredNomor(numberId);
  const salah = periksaIsiTemplat(isi, k.penyedia === "sendwia");
  if (salah) throw new WaError(salah);
  const kode = t.kode_tahap && TEMPLAT_BAWAAN.some((x) => x.kode === t.kode_tahap) ? (t.kode_tahap as KodeTahap) : null;
  const bahasa = /^[a-z]{2}(_[A-Z]{2})?$/.test(t.bahasa ?? "id") ? (t.bahasa ?? "id") : "id";
  const sql = await db();
  // Satu tahap satu template: yang lain dilepas, kecuali yang sudah disetujui. Itu tetap mengirim sampai penggantinya
  // disetujui (pakaiPengganti), jadi follow-up tidak berhenti selama menunggu Meta.
  if (kode) await sql`UPDATE templat_wa SET kode_tahap = NULL WHERE number_id = ${numberId} AND kode_tahap = ${kode} AND status <> 'APPROVED' AND NOT (nama = ${nama} AND bahasa = ${bahasa})`;
  if (k.penyedia === "sendwia") return simpanTemplatSw(k, { ...t, nama, isi, bahasa, kode });
  const vars = variabelTemplat(isi);
  const contoh: Record<string, string> = { nama: "Rina", usaha: k.namaTampil || k.label || "Toko Kami" };
  let status = "PENDING";
  let alasan: string | null = null;
  let metaId: string | null = null;
  try {
    const j = await graph<{ id?: string; status?: string }>(k.token, "POST", `${k.waba}/message_templates`, {
      name: nama,
      language: bahasa,
      category: "MARKETING",
      parameter_format: "named",
      components: [
        {
          type: "BODY",
          text: isi,
          ...(vars.length ? { example: { body_text_named_params: vars.map((v) => ({ param_name: v, example: contoh[v] ?? "contoh" })) } } : {}),
        },
      ],
    });
    status = (j.status ?? "PENDING").toUpperCase();
    metaId = j.id ?? null;
  } catch (e) {
    // Nama sudah ada di Meta: isi lama tetap dipakai Meta; status disinkronkan dari daftar Meta.
    status = "GAGAL_AJU";
    alasan = e instanceof Error ? e.message : String(e);
  }
  const t2 = sekarang();
  const [b] = await sql<BarisTemplat[]>`
    INSERT INTO templat_wa (number_id, nama, bahasa, kategori, kode_tahap, isi, status, alasan, meta_id, diperbarui)
    VALUES (${numberId}, ${nama}, ${bahasa}, 'MARKETING', ${kode}, ${isi}, ${status}, ${alasan}, ${metaId}, ${t2})
    ON CONFLICT (number_id, nama, bahasa) DO UPDATE SET kode_tahap = EXCLUDED.kode_tahap, isi = EXCLUDED.isi, status = EXCLUDED.status,
      alasan = EXCLUDED.alasan, meta_id = COALESCE(EXCLUDED.meta_id, templat_wa.meta_id), diperbarui = EXCLUDED.diperbarui
    RETURNING nama, bahasa, kategori, kode_tahap, isi, status, alasan, diperbarui, ekstra`;
  if (status === "APPROVED") await pakaiPengganti(numberId, nama, bahasa);
  await muatTahap(numberId);
  return b;
}

/** Ajukan semua template bawaan yang cocok untuk nomor ini (yang belum ada). */
export async function pasangTemplatBawaan(numberId: number, untuk: "cs" | "usaha"): Promise<BarisTemplat[]> {
  const ada = new Set((await daftarTemplat(numberId)).map((t) => t.kode_tahap).filter(Boolean));
  const hasil: BarisTemplat[] = [];
  for (const t of TEMPLAT_BAWAAN) {
    if (ada.has(t.kode) || (t.untuk !== "keduanya" && t.untuk !== untuk)) continue;
    hasil.push(await simpanTemplat(numberId, { nama: t.nama, isi: t.isi, kode_tahap: t.kode }));
  }
  return hasil;
}

/** Tarik status semua template WABA dari Meta (tombol "Segarkan"; webhook tetap jalur utama). */
export async function sinkronTemplat(numberId: number): Promise<BarisTemplat[]> {
  const k = await kredNomor(numberId);
  if (k.penyedia === "sendwia") {
    await segarkanTemplatSw(k, true);
    return daftarTemplat(numberId);
  }
  const j = await graph<{ data?: { name: string; language: string; status: string; rejected_reason?: string; id?: string }[] }>(
    k.token,
    "GET",
    `${k.waba}/message_templates?fields=name,language,status,rejected_reason,id&limit=200`,
  );
  const sql = await db();
  const t = sekarang();
  const lama = new Map((await daftarTemplat(numberId)).map((x) => [`${x.nama}|${x.bahasa}`, x.status]));
  const baruSetuju: [string, string][] = [];
  for (const x of j.data ?? []) {
    if (x.status.toUpperCase() === "APPROVED" && (lama.get(`${x.name}|${x.language}`) ?? "APPROVED") !== "APPROVED") baruSetuju.push([x.name, x.language]);
    const alasan = x.rejected_reason && x.rejected_reason !== "NONE" ? x.rejected_reason : null;
    await sql`UPDATE templat_wa SET status = ${x.status.toUpperCase()}, alasan = ${alasan}, meta_id = COALESCE(${x.id ?? null}, meta_id), diperbarui = ${t}
               WHERE number_id = ${numberId} AND nama = ${x.name} AND bahasa = ${x.language}`;
  }
  for (const [nama, bahasa] of baruSetuju) await pakaiPengganti(numberId, nama, bahasa);
  await muatTahap(numberId);
  return daftarTemplat(numberId);
}

export async function hapusTemplat(numberId: number, nama: string): Promise<void> {
  const k = await kredNomor(numberId);
  if (k.penyedia === "sendwia") {
    const sql = await db();
    for (const r of await sql<{ meta_id: string | null }[]>`SELECT meta_id FROM templat_wa WHERE number_id = ${numberId} AND nama = ${nama}`) await hapusTemplatSw(kredSw(k), r.meta_id);
    await sql`DELETE FROM templat_wa WHERE number_id = ${numberId} AND nama = ${nama}`;
    await muatTahap(numberId);
    return;
  }
  try {
    await graph(k.token, "DELETE", `${k.waba}/message_templates?name=${encodeURIComponent(nama)}`);
  } catch (e) {
    if (!(e instanceof GalatMeta) || e.kode !== 100) throw e; // 100 = tidak ada di Meta: tetap dihapus dari daftar kita
  }
  const sql = await db();
  await sql`DELETE FROM templat_wa WHERE number_id = ${numberId} AND nama = ${nama}`;
  await muatTahap(numberId);
}

// ---------- SendWia (penyedia 'sendwia') ----------
//
// Nomor Official di SendWia memakai jalur resmi yang sama dengan Cloud API Meta: AI, histori, follow-up, antrean API, dan
// webhook ke aplikasi developer tidak membedakan keduanya. Bedanya: pemanggilan lewat REST SendWia (wa-resmi-sendwia.ts),
// webhook di /api/wa/sendwia/{kunci}, dan jatah balasan gratis per bulan dengan pengalihan ke nomor QR cadangan.

const kredSw = (k: Kred): KredSw => ({ numberId: k.numberId, akun: k.pnid, apiKey: k.token });

/**
 * Kait CRM internal (crm-wa.ts) saat CRM memakai nomor yang sama dengan nomor CS: event webhook dan kiriman nomor ini
 * ikut dicatat di Inbox CRM. Tidak pernah menunda atau menggagalkan jalur utamanya.
 */
export interface KirimanSw {
  telepon: string;
  waId: string;
  jenis: string;
  teks: string;
  mediaUrl: string | null;
}
export interface KaitCrmSw {
  event: (numberId: number, type: string, d: Record<string, unknown>) => Promise<void>;
  terkirim: (numberId: number, k: KirimanSw) => Promise<void>;
}
export function pasangKaitCrmSw(k: KaitCrmSw): void {
  st.kaitCrm = k;
}
function kabariCrm(kerja: (k: KaitCrmSw) => Promise<void>): void {
  if (st.kaitCrm) void kerja(st.kaitCrm).catch((e) => console.error("[wa-resmi] kait CRM gagal:", e instanceof Error ? e.message : e));
}

/** Sambungan SendWia sebuah nomor (dari memori, sesudah muatResmi); null = nomor ini tidak memakai SendWia. */
export function sambunganSw(numberId: number): (KredSw & { sesi: string; nomor: string; nama: string; sejak: number }) | null {
  const k = [...st.perSesi.values()].find((x) => x.numberId === numberId);
  if (k?.penyedia !== "sendwia" || !k.nomorTampil) return null;
  return { ...kredSw(k), sesi: k.sesi, nomor: k.nomorTampil, nama: k.namaTampil ?? k.label, sejak: Math.floor(k.sejak / 1000) };
}

/** Pesan nomor ini yang dikirim langsung lewat SendWia (CRM): pemakaian bulanan & kuota penerima template ikut terhitung. */
export async function catatKirimanCrm(numberId: number, telepon: string, templat: boolean, biaya: number): Promise<void> {
  const k = [...st.perSesi.values()].find((x) => x.numberId === numberId);
  if (!k) return;
  await catatPakai(numberId, templat ? "templat" : "layanan", biaya);
  if (templat) await catatKirimanTemplat(k.waba, telepon);
}

/** Nomor terputus di SendWia: tandai (antrean menunggu) dan periksa lagi lewat cek berkala. */
function catatGagalSw(k: Kred, e: unknown): never {
  if (e instanceof WaError && /tidak terhubung di SendWia/.test(e.message)) {
    k.status = "DISCONNECTED";
    tandaiBahaya(k, e.message);
  }
  throw e;
}

async function kirimLewatSw(k: Kred, alamat: string, badan: Record<string, unknown>, padaId?: (id: string) => void): Promise<string> {
  const to = tujuan(alamat);
  const { waId } = await kirimSw(kredSw(k), { to, ...badan }, "layanan").catch((e) => catatGagalSw(k, e));
  padaId?.(waId);
  const jenis = String(badan.type);
  const isi = badan[jenis] as { body?: string; caption?: string; link?: string } | undefined;
  kabariCrm((c) => c.terkirim(k.numberId, { telepon: to, waId, jenis, teks: isi?.body ?? isi?.caption ?? "", mediaUrl: isi?.link ?? null }));
  return waId;
}

async function mediaSw(k: Kred, alamat: string, jenis: "image" | "video" | "document", data: Buffer, mime: string, nama: string, caption: string, padaId?: (id: string) => void): Promise<string> {
  tujuan(alamat);
  const link = await unggahSw(kredSw(k), data, mime, nama).catch((e) => catatGagalSw(k, e));
  return kirimLewatSw(k, alamat, { type: jenis, [jenis]: { link, ...(caption ? { caption } : {}) } }, padaId);
}

interface BarisTemplatKirim {
  isi: string;
  status: string;
  meta_id: string | null;
  ekstra: EkstraTemplat | null;
}
async function templatUntukKirim(numberId: number, nama: string, bahasa: string): Promise<BarisTemplatKirim | undefined> {
  const sql = await db();
  const [r] = await sql<BarisTemplatKirim[]>`SELECT isi, status, meta_id, ekstra FROM templat_wa WHERE number_id = ${numberId} AND nama = ${nama} AND bahasa = ${bahasa}`;
  return r;
}

/**
 * Template siap dikirim ke satu pelanggan: isi yang akan diterimanya (untuk histori AI) atau galat yang jelas (belum
 * disetujui, variabel kurang, tombol dinamis kosong). Dipakai POST /pesan sebelum masuk antrean.
 */
export async function siapkanTemplatKirim(numberId: number, t: TemplatKirim): Promise<{ teks: string }> {
  const n = await nomorById(numberId);
  const k = n ? st.perSesi.get(n.sesi) : undefined;
  if (!k) throw new WaError("Template hanya bisa dikirim dari nomor yang memakai jalur WhatsApp resmi.");
  const r = await templatUntukKirim(numberId, t.nama, t.bahasa);
  if (!r) throw new WaError(`Template ${t.nama} (${t.bahasa}) tidak ada di nomor ini. Ajukan dulu lewat POST /nomor/{id}/templat-wa.`);
  if (r.status !== "APPROVED") throw new WaError(`Template ${t.nama} belum disetujui Meta (status ${r.status}).`);
  const kurang = variabelKurang(r.isi, t.variabel);
  if (kurang.length) throw new WaError(`Isi variabel template: ${kurang.join(", ")}.`);
  if (tombolDinamis(r.ekstra) && !rapikanTombol(t.tombol)) throw new WaError(`Template ${t.nama} punya tombol dengan tautan dinamis: isi \`tombol\` (tanpa spasi, maks 200).`);
  return { teks: teksTemplat(r.isi, nilaiTemplat(r.isi, t.variabel), r.ekstra) };
}

async function templatSw(k: Kred, alamat: string, t: TemplatKirim, padaId?: (id: string) => void): Promise<string> {
  const to = tujuan(alamat);
  const r = await templatUntukKirim(k.numberId, t.nama, t.bahasa);
  if (!r?.meta_id) throw new WaError(`Template ${t.nama} tidak ada di nomor ini.`);
  if (r.status !== "APPROVED") throw new WaError(`Template ${t.nama} belum disetujui Meta (status ${r.status}).`);
  const tombol = tombolDinamis(r.ekstra) ? rapikanTombol(t.tombol) : null;
  if (tombolDinamis(r.ekstra) && !tombol) throw new WaError(`Template ${t.nama} punya tombol dengan tautan dinamis: isi \`tombol\`.`);
  const { waId } = await kirimSw(kredSw(k), { to, type: "template", template_id: Number(r.meta_id), components: komponenSendwia(nilaiTemplat(r.isi, t.variabel), tombol) }, "templat").catch(
    (e) => catatGagalSw(k, e),
  );
  padaId?.(waId);
  await catatKirimanTemplat(k.waba, to).catch(() => {});
  kabariCrm((c) => c.terkirim(k.numberId, { telepon: to, waId, jenis: "template", teks: teksTemplat(r.isi, nilaiTemplat(r.isi, t.variabel), r.ekstra), mediaUrl: null }));
  return waId;
}

// --- webhook ---

const teksSw = (v: unknown, maks: number): string => (typeof v === "string" ? v.replace(/\u0000/g, "").slice(0, maks) : "");
const digitSw = (v: unknown): string => teksSw(v, 40).replace(/\D/g, "");
/** Hanya berkas di penyimpanan SendWia. */
const mediaSahSw = (v: unknown): string | null => {
  if (typeof v !== "string" || v.length > 1000) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && (u.hostname === "sendwia.com" || u.hostname.endsWith(".sendwia.com")) ? u.href : null;
  } catch {
    return null;
  }
};
async function unduhSw(url: string, maks: number): Promise<Buffer | null> {
  try {
    const r = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(30_000) });
    if (!r.ok || Number(r.headers.get("content-length") ?? 0) > maks) return null;
    const data = Buffer.from(await r.arrayBuffer());
    return data.length <= maks ? data : null;
  } catch {
    return null;
  }
}
const JENIS_SW: Record<string, JenisMedia> = { image: "foto", video: "video", audio: "suara", voice: "suara", document: "dokumen", sticker: "stiker" };
const MIME_SW: Record<JenisMedia, string> = { foto: "image/jpeg", video: "video/mp4", suara: "audio/ogg", audio: "audio/mpeg", dokumen: "application/octet-stream", stiker: "image/webp" };
/** Media di event SendWia (pesan masuk maupun yang dikirim dari HP). */
function berkasSw(d: Record<string, unknown>, jenis: string): MediaCatat | null {
  const url = mediaSahSw(d.media_url);
  const j = JENIS_SW[jenis];
  if (!url || !j) return null;
  return { jenis: j, mime: teksSw(d.media_mime, 100) || MIME_SW[j], nama: j === "dokumen" ? teksSw(d.media_filename ?? d.filename, 200) || null : null, kecil: lazimKecil(j), sumber: { j: "sendwia", url } };
}
const LABEL_JENIS_SW: Record<string, string> = { video: "video", document: "dokumen", location: "lokasi", sticker: "stiker", contacts: "kontak" };

/**
 * POST /api/wa/sendwia/{kunci} untuk nomor jalur resmi lewat SendWia. 404 = bukan kunci nomor mana pun (route lalu
 * mencoba CRM internal). Pemrosesan di latar, berurutan per nomor; event yang sama tidak diproses dua kali.
 */
export async function terimaWebhookSendwia(kunci: string, body: string, tanda: string | null): Promise<number> {
  await muatResmi();
  const k = st.perKunci.get(kunci);
  if (!k || k.penyedia !== "sendwia") return 404;
  if (!tandaSahSendwia(body, tanda, k.rahasia)) return 401;
  let ev: { type?: string; data?: Record<string, unknown> };
  try {
    ev = JSON.parse(body);
  } catch {
    return 400;
  }
  const d = ev?.data;
  // Akun SendWia yang sama bisa punya nomor lain: hanya nomor ini yang diproses.
  if (!d || typeof d !== "object" || (d.account_id !== undefined && d.account_id !== k.pnid)) return 200;
  const jenisEvent = ev.type ?? "";
  kabariCrm((c) => c.event(k.numberId, jenisEvent, d));
  switch (ev.type) {
    case "message.received":
      masukSw(k, d);
      break;
    case "message.status":
    case "message.failed": {
      const waId = teksSw(d.message_id, 300);
      const ack = ev.type === "message.failed" ? 0 : ackSendwia(d.status);
      if (waId && ack !== null && !sudahTerlihat(`s:${waId}:${ack}`)) ackDariLuar(k.sesi, waId, ack);
      break;
    }
    case "message.sent_from_phone":
    case "message.sent_by_agent":
      keluarSw(k, d);
      break;
  }
  return 200;
}

function masukSw(k: Kred, d: Record<string, unknown>): void {
  const tel = digitSw(d.from);
  const waId = teksSw(d.message_id, 300);
  if (!/^\d{8,15}$/.test(tel) || !waId || d.chat_type === "group" || sudahTerlihat(`m:${waId}`)) return;
  const jenis = teksSw(d.type, 20) || "text";
  const isi = teksSw(d.text, 8000);
  const kini = sekarang();
  const diterima = Math.floor(Date.parse(teksSw(d.received_at, 40)) / 1000);
  // Waktu asli (webhook bisa terlambat): tidak pernah dari masa depan.
  const pada = Number.isFinite(diterima) && diterima > 0 ? Math.min(diterima, kini) : kini;
  const mediaUrl = mediaSahSw(d.media_url);
  const mime = teksSw(d.media_mime, 100).split(";")[0].trim();
  const alamat = `${tel}@s.whatsapp.net`;
  const teksSaja = jenis === "text" || jenis === "interactive" || jenis === "button";
  const ev: Extract<EventWa, { jenis: "pesan" }> = {
    jenis: "pesan",
    sesi: k.sesi,
    id: waId,
    chat: alamat,
    alamat,
    dariSaya: false,
    teks: isi,
    lampiran: !teksSaja,
    waktu: pada,
    telepon: tel,
    namaPengirim: teksSw(d.contact_name, 100) || null,
    media: teksSaja || jenis === "image" || jenis === "audio" ? null : (LABEL_JENIS_SW[jenis] ?? jenis),
    kutip: { key: { id: waId, remoteJid: alamat, fromMe: false } } as never,
    foto:
      jenis === "image" && mediaUrl && (MIME_FOTO as readonly string[]).includes(mime)
        ? async () => {
            const data = await unduhSw(mediaUrl, MAKS_FOTO_BYTE);
            return data ? { mime: mime as Foto["mime"], data: data.toString("base64") } : null;
          }
        : null,
    suara:
      jenis === "audio" && mediaUrl
        ? async () => {
            const data = await unduhSw(mediaUrl, MAKS_SUARA.byte);
            return data ? { data, mime: mime || "audio/ogg", detik: 0 } : null;
          }
        : null,
    berkas: berkasSw(d, jenis),
    kutipan: null,
    iklan: null,
  };
  antre(k.sesi, async () => {
    if (await alihkanSw(k, ev, isi, pada)) return;
    await kabariDariLuar(ev);
  });
}

/** Chat yang diketik dari HP / dasbor SendWia: balasan manusia, AI di chat itu diam selama jeda nomor. */
function keluarSw(k: Kred, d: Record<string, unknown>): void {
  const tel = digitSw(d.to);
  const id = teksSw(d.message_id, 300);
  if (!/^\d{8,15}$/.test(tel) || !id || sudahTerlihat(`o:${id}`)) return;
  const alamat = `${tel}@s.whatsapp.net`;
  const isi = teksSw(d.text, 8000);
  const jenis = teksSw(d.type, 20);
  const berkas = berkasSw(d, jenis);
  const media = !berkas || jenis === "image" ? null : berkas.jenis === "suara" ? "pesan suara" : (LABEL_JENIS_SW[jenis] ?? jenis);
  antre(k.sesi, () => kabariDariLuar({ jenis: "pesan", sesi: k.sesi, id, chat: alamat, alamat, dariSaya: true, teks: isi, lampiran: !isi || !!berkas, waktu: sekarang(), telepon: tel, media: jenis === "image" ? "foto" : media, berkas }));
}

/**
 * Mode tautan (jatah balasan gratis bulan ini hampir habis & ada nomor cadangan yang terhubung): pesan tetap tercatat di
 * histori (dan webhook pesan.masuk), AI nomor resmi diam di chat itu, dan pelanggan dikirimi satu tautan ke nomor
 * cadangan (paling sering sekali per 24 jam) berisi pertanyaannya. false = dilayani AI di nomor resmi seperti biasa.
 */
async function alihkanSw(k: Kred, ev: Extract<EventWa, { jenis: "pesan" }>, isi: string, pada: number): Promise<boolean> {
  if (!k.cadanganId || !ev.telepon) return false;
  if ((await modeSw(k)) !== "tautan") return false;
  const cad = await nomorById(k.cadanganId);
  // Nomor cadangan belum siap: tetap dilayani di nomor resmi (berbayar lebih baik daripada tidak dijawab).
  if (!cad?.wa_id || infoSesi(cad.sesi).status !== "WORKING") return false;
  const { jedaChatAlamat, catatKirimanAwal } = await import("./bridge");
  await jedaChatAlamat(k.sesi, ev.alamat, sekarang() + JEDA_AI_DIALIHKAN_DTK);
  await kabariDariLuar(ev);
  const kini = sekarang();
  if (kini - pada > 600) return true; // pesan lama (webhook terlambat): tidak dikirimi tautan
  const sql = await db();
  const [baru] = await sql`
    INSERT INTO alih_resmi (number_id, telepon, pada) VALUES (${k.numberId}, ${ev.telepon}, ${kini})
    ON CONFLICT (number_id, telepon) DO UPDATE SET pada = EXCLUDED.pada WHERE alih_resmi.pada < ${kini - JEDA_TAUTAN_DTK}
    RETURNING 1`;
  if (!baru) return true;
  const teks = isiPesanPindah(k.pesanPindah, tautanPindah(cad.wa_id, teksAwalPindah(isi)));
  const telepon = ev.telepon;
  try {
    const { waId } = await kirimSw(kredSw(k), { to: telepon, type: "text", text: { body: teks } }, "tautan");
    catatKirimanAwal({ numberId: k.numberId, sesi: k.sesi, telepon, nama: ev.namaPengirim ?? null, teks, waId });
  } catch (e) {
    await sql`DELETE FROM alih_resmi WHERE number_id = ${k.numberId} AND telepon = ${telepon} AND pada = ${kini}`;
    console.warn(`[wa-resmi ${k.sesi}] tautan pindah gagal dikirim:`, e instanceof Error ? e.message : e);
  }
  return true;
}

async function modeSw(k: Kred): Promise<ModeJatah> {
  return modeJatah(await pakaiBulanIni(k.numberId), k.batasGratis, k.cadanganId !== null);
}

// --- pasang & setelan ---

export interface MasukanSendwia {
  api_key: string;
  akun_id?: string | null;
  setelan: SetelanSendwia;
}

/** Nomor cadangan harus nomor QR (Baileys) milik pemilik yang sama, bukan nomor ini sendiri. */
async function periksaCadangan(n: Nomor, cadanganId: number | null | undefined): Promise<void> {
  if (cadanganId === null || cadanganId === undefined) return;
  if (cadanganId === n.id) throw new WaError("Nomor cadangan tidak boleh nomor ini sendiri.");
  const c = await nomorById(cadanganId);
  if (!c || c.user_id !== n.user_id) throw new WaError("Nomor cadangan tidak ditemukan.");
  if (c.jalur === "resmi") throw new WaError("Nomor cadangan harus nomor QR (jalur baileys), supaya obrolan lanjutannya tanpa biaya WhatsApp.");
}

/**
 * Pasang jalur resmi lewat SendWia: API key dicek, nomor Official dipilih, webhook SendWia didaftarkan ke mesin ini,
 * lalu kredensial disimpan terenkripsi dan sesi Baileys nomor ini dilepas (satu nomor satu jalur).
 */
export async function pasangResmiSendwia(numberId: number, masukan: MasukanSendwia): Promise<HasilPasang> {
  const n = await nomorById(numberId);
  if (!n) throw new WaError("Nomor tidak ditemukan.", "Number not found.");
  const apiKey = masukan.api_key.trim();
  if (!POLA_KEY_SENDWIA.test(apiKey)) throw new WaError("API key SendWia harus diawali swk_ (dari dasbor SendWia → Developer).");
  const a = await pilihAkun(apiKey, masukan.akun_id ?? null);
  const sql = await db();
  const [lain] = await sql<{ number_id: number }[]>`SELECT number_id FROM nomor_resmi WHERE phone_number_id = ${a.akun} AND number_id <> ${numberId}`;
  if (lain) throw new WaError("Nomor SendWia ini sudah dipasang di nomor lain.");
  const [ada] = await sql<{ kunci_webhook: string; penyedia: string; token_enkrip: string; webhook_id: string | null; cadangan_id: number | null; batas_gratis: number; pesan_pindah: string | null }[]>`
    SELECT kunci_webhook, penyedia, token_enkrip, webhook_id, cadangan_id, batas_gratis, pesan_pindah FROM nomor_resmi WHERE number_id = ${numberId}`;
  const s = masukan.setelan;
  const cadangan = s.cadangan_id !== undefined ? s.cadangan_id : (ada?.cadangan_id ?? null);
  await periksaCadangan(n, cadangan);
  const batas = s.batas_gratis ?? ada?.batas_gratis ?? BATAS_GRATIS_BAWAAN;
  const pesanPindah = s.pesan_pindah !== undefined ? s.pesan_pindah : (ada?.pesan_pindah ?? null);

  const kunci = ada?.kunci_webhook ?? randomBytes(18).toString("base64url");
  const w = await daftarWebhookSw(apiKey, a.akun, urlWebhookSw(kunci), `ChatGerCep nomor ${numberId}`);
  const sts = await statusAkunSw({ numberId, akun: a.akun, apiKey });
  const t = sekarang();
  try {
    await sql`
      INSERT INTO nomor_resmi (number_id, penyedia, phone_number_id, waba_id, token_enkrip, rahasia_enkrip, kunci_webhook, verify_token,
                               nomor_tampil, nama_tampil, kualitas, tier, status, alasan, aktif, diperbarui, webhook_id, cadangan_id, batas_gratis, pesan_pindah)
      VALUES (${numberId}, 'sendwia', ${a.akun}, ${`sendwia:${a.akun}`}, ${enkripsiKredensial(apiKey)}, ${enkripsiKredensial(w.rahasia)}, ${kunci}, ${randomBytes(18).toString("base64url")},
              ${a.nomor}, ${a.nama}, null, null, ${sts?.status ?? "CONNECTED"}, null, true, ${t}, ${w.id}, ${cadangan}, ${batas}, ${pesanPindah})
      ON CONFLICT (number_id) DO UPDATE SET
        penyedia = 'sendwia', phone_number_id = EXCLUDED.phone_number_id, waba_id = EXCLUDED.waba_id, token_enkrip = EXCLUDED.token_enkrip,
        rahasia_enkrip = EXCLUDED.rahasia_enkrip, nomor_tampil = EXCLUDED.nomor_tampil, nama_tampil = EXCLUDED.nama_tampil, kualitas = null, tier = null,
        status = EXCLUDED.status, alasan = null, aktif = true, diperbarui = EXCLUDED.diperbarui, webhook_id = EXCLUDED.webhook_id,
        cadangan_id = EXCLUDED.cadangan_id, batas_gratis = EXCLUDED.batas_gratis, pesan_pindah = EXCLUDED.pesan_pindah`;
  } catch (e) {
    await hapusWebhookSw(apiKey, w.id);
    throw e;
  }
  // Pasang ulang: webhook lama di SendWia dicabut supaya event tidak datang dua kali.
  if (ada?.penyedia === "sendwia" && ada.webhook_id && ada.webhook_id !== w.id) {
    try {
      await hapusWebhookSw(dekripsiKredensial(ada.token_enkrip), ada.webhook_id);
    } catch {
      // kredensial lama tidak bisa dibuka: biarkan
    }
  }
  if (n.jalur !== "resmi") {
    await logout(n.sesi).catch(() => {});
    await setJalur(numberId, "resmi");
    await satukan(n);
  }
  await sql`UPDATE numbers SET wa_id = NULL WHERE wa_id = ${a.nomor} AND id <> ${numberId}`;
  await sql`UPDATE numbers SET wa_id = ${a.nomor}, nama_wa = COALESCE(${a.nama}, nama_wa), last_connected_at = ${t} WHERE id = ${numberId}`;
  await transaksi((tx) => catatPercobaan(tx, numberId, a.nomor));
  const baru = await nomorById(numberId);
  const [b] = await sql<BarisResmi[]>`SELECT * FROM nomor_resmi WHERE number_id = ${numberId}`;
  if (baru && b) simpanDiMemori(jadiKred(b, baru));
  await muatTahap(numberId);
  pancarkan({ jenis: "nomor.terhubung", sesi: n.sesi, waId: a.nomor, nama: a.nama });
  const peringatan = sts?.status && sts.status !== "CONNECTED" ? [`Status nomor di SendWia: ${sts.status}. Hubungkan ulang di dasbor SendWia.`] : [];
  return { webhook_url: urlWebhookSw(kunci), verify_token: "", nomor: a.nomor, nama: a.nama, peringatan };
}

/** Ubah setelan nomor SendWia (nomor cadangan, batas gratis, pesan pindah) tanpa memasang ulang. */
export async function aturSendwia(numberId: number, s: SetelanSendwia): Promise<void> {
  const k = await kredNomor(numberId);
  if (k.penyedia !== "sendwia") throw new WaError("Nomor ini tidak memakai SendWia.");
  const n = await nomorById(numberId);
  if (s.cadangan_id !== undefined && n) await periksaCadangan(n, s.cadangan_id);
  const cadangan = s.cadangan_id !== undefined ? s.cadangan_id : k.cadanganId;
  const batas = s.batas_gratis ?? k.batasGratis;
  const pesan = s.pesan_pindah !== undefined ? s.pesan_pindah : k.pesanPindah;
  const sql = await db();
  await sql`UPDATE nomor_resmi SET cadangan_id = ${cadangan}, batas_gratis = ${batas}, pesan_pindah = ${pesan}, diperbarui = ${sekarang()} WHERE number_id = ${numberId}`;
  k.cadanganId = cadangan;
  k.batasGratis = batas;
  k.pesanPindah = pesan;
}

export interface StatusSendwia {
  akun_id: string;
  terhubung: boolean;
  saldo: number | null;
  bulan: number;
  jatah: { gratis: number; batas: number; terpakai: number; sisa: number; berbayar: number };
  templat: number;
  tautan: number;
  biaya: number;
  mode: ModeJatah;
  nomor_cadangan_id: number | null;
  nomor_cadangan: string | null;
  pesan_pindah: string | null;
}

/** Pemakaian bulan ini & setelan pengalihan nomor SendWia. */
export async function statusSendwia(numberId: number): Promise<StatusSendwia> {
  const k = await kredNomor(numberId);
  if (k.penyedia !== "sendwia") throw new WaError("Nomor ini tidak memakai SendWia.");
  const [p, saldo, cad] = await Promise.all([pakaiBulanIni(numberId), saldoSw(k.token), k.cadanganId ? nomorById(k.cadanganId) : undefined]);
  return {
    akun_id: k.pnid,
    terhubung: (k.status ?? "CONNECTED").toUpperCase() === "CONNECTED",
    saldo,
    bulan: p.bulan,
    jatah: { gratis: JATAH_GRATIS, batas: k.batasGratis, terpakai: p.layanan, sisa: Math.max(0, k.batasGratis - p.layanan), berbayar: p.layanan_berbayar },
    templat: p.templat,
    tautan: p.tautan,
    biaya: p.biaya,
    mode: modeJatah(p, k.batasGratis, k.cadanganId !== null),
    nomor_cadangan_id: k.cadanganId,
    nomor_cadangan: cad?.wa_id ?? null,
    pesan_pindah: k.pesanPindah,
  };
}

// --- template ---

const STATUS_AKHIR = new Set(["APPROVED", "REJECTED", "DISABLED"]);
/** Pembanding tombol & footer: jsonb menyimpan kunci dengan urutan lain, jadi JSON.stringify langsung selalu dianggap berbeda. */
const sidikEkstra = (e: EkstraTemplat | null | undefined): string => JSON.stringify([e?.footer ?? "", e?.tombol?.teks ?? "", e?.tombol?.url ?? "", e?.tombol?.contoh ?? ""]);

async function simpanTemplatSw(k: Kred, t: MasukanTemplat & { bahasa: string; kode: KodeTahap | null }): Promise<BarisTemplat> {
  const vars = variabelTemplat(t.isi);
  const dasar: Record<string, string> = { nama: "Budi", usaha: k.namaTampil || k.label || "Toko Kami" };
  const contoh = vars.map((v) => rapikanNilaiSw(t.contoh?.[v], dasar[v] ?? ""));
  const kosong = vars.filter((_, i) => !contoh[i]);
  if (kosong.length) throw new WaError(`Isi contoh untuk variabel ${kosong.map((v) => `{{${v}}}`).join(", ")} (dipakai peninjau Meta), mis. "contoh": {"${kosong[0]}": "..."}.`);
  const ekstra = t.ekstra ?? {};
  const kategori = t.kategori ?? "MARKETING";
  const sql = await db();
  const [lama] = await sql<{ isi: string; status: string; meta_id: string | null; kategori: string; ekstra: EkstraTemplat | null }[]>`
    SELECT isi, status, meta_id, kategori, ekstra FROM templat_wa WHERE number_id = ${k.numberId} AND nama = ${t.nama} AND bahasa = ${t.bahasa}`;
  let h: HasilTemplatSw | null = null;
  let alasan: string | null = null;
  if (lama?.meta_id) {
    // Meta tidak mengizinkan isi template yang sudah diajukan diubah: nama baru = template baru.
    if (lama.isi !== t.isi || sidikEkstra(lama.ekstra) !== sidikEkstra(ekstra))
      throw new WaError(`Template ${t.nama} sudah diajukan, isinya tidak bisa diubah. Pakai nama baru (mis. ${t.nama.slice(0, 96)}_v2).`);
    h = ["REJECTED", "DRAFT", "PAUSED"].includes(lama.status.toUpperCase())
      ? await ajukanUlangSw(kredSw(k), lama.meta_id, kategori)
      : { id: lama.meta_id, status: lama.status, kategori: lama.kategori, alasan: null };
  } else {
    try {
      // Pernah gagal tanpa kepastian: pakai yang sudah tersimpan di SendWia bila ada, jangan mengajukan dobel.
      h = lama ? await cariTemplatSw(kredSw(k), t.nama) : null;
      h ??= await ajukanTemplatSw(kredSw(k), { nama: t.nama, bahasa: t.bahasa, kategori, isi: t.isi, contoh, ekstra });
    } catch (e) {
      h = await cariTemplatSw(kredSw(k), t.nama);
      if (!h) alasan = e instanceof Error ? e.message : String(e);
    }
  }
  const [b] = await sql<BarisTemplat[]>`
    INSERT INTO templat_wa (number_id, nama, bahasa, kategori, kode_tahap, isi, status, alasan, meta_id, diperbarui, ekstra)
    VALUES (${k.numberId}, ${t.nama}, ${t.bahasa}, ${h?.kategori ?? kategori}, ${t.kode}, ${t.isi}, ${h?.status ?? "GAGAL_AJU"}, ${h?.alasan ?? alasan}, ${h?.id ?? null}, ${sekarang()},
            ${Object.keys(ekstra).length ? sql.json(ekstra as never) : null})
    ON CONFLICT (number_id, nama, bahasa) DO UPDATE SET kode_tahap = EXCLUDED.kode_tahap, isi = EXCLUDED.isi, status = EXCLUDED.status, alasan = EXCLUDED.alasan,
      kategori = EXCLUDED.kategori, meta_id = COALESCE(EXCLUDED.meta_id, templat_wa.meta_id), diperbarui = EXCLUDED.diperbarui, ekstra = EXCLUDED.ekstra
    RETURNING nama, bahasa, kategori, kode_tahap, isi, status, alasan, diperbarui, ekstra`;
  if (b.status.toUpperCase() === "APPROVED") await pakaiPengganti(k.numberId, t.nama, t.bahasa);
  await muatTahap(k.numberId);
  return b;
}

/** Tarik status template dari SendWia/Meta. semua = juga yang sudah final (tombol sinkron). Mengembalikan jumlah yang berubah. */
async function segarkanTemplatSw(k: Kred, semua: boolean): Promise<number> {
  const sql = await db();
  const baris = await sql<{ nama: string; bahasa: string; status: string; meta_id: string }[]>`
    SELECT nama, bahasa, status, meta_id FROM templat_wa WHERE number_id = ${k.numberId} AND meta_id IS NOT NULL`;
  let berubah = 0;
  for (const r of baris) {
    if (!semua && STATUS_AKHIR.has(r.status.toUpperCase())) continue;
    const h = await cekTemplatSw(kredSw(k), r.meta_id, true);
    if (!h || (h.status === r.status.toUpperCase() && !semua)) continue;
    await sql`UPDATE templat_wa SET status = ${h.status}, alasan = ${h.alasan}, kategori = COALESCE(${h.kategori}, kategori), diperbarui = ${sekarang()}
               WHERE number_id = ${k.numberId} AND nama = ${r.nama} AND bahasa = ${r.bahasa}`;
    if (h.status !== r.status.toUpperCase()) {
      if (h.status === "APPROVED") await pakaiPengganti(k.numberId, r.nama, r.bahasa);
      berubah++;
      pancarkan({ jenis: "templat.status", numberId: k.numberId, nama: r.nama, status: h.status, alasan: h.alasan });
    }
  }
  if (berubah || semua) await muatTahap(k.numberId);
  return berubah;
}

/** Tiap 10 menit: template nomor SendWia yang menunggu Meta, dan nomor yang sedang terputus. */
async function cekSendwia(): Promise<void> {
  for (const k of [...st.perSesi.values()]) {
    if (k.penyedia !== "sendwia") continue;
    await segarkanTemplatSw(k, false).catch(() => {});
    if ((k.status ?? "").toUpperCase() !== "CONNECTED") await segarkanStatus(k.numberId).catch(() => {});
  }
}
