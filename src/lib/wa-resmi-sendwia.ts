import "server-only";
import { randomBytes } from "node:crypto";
import { db, sekarang } from "./db";
import { GalatSendwia, sendwia } from "./sendwia";
import { WaError } from "./wa";
import {
  type EkstraTemplat,
  type KategoriSendwia,
  MAKS_BIAYA_LAYANAN,
  MAKS_BIAYA_TEMPLAT,
  type PakaiBulan,
  bodySendwia,
  bulanWib,
  pakaiKosong,
} from "./wa-resmi-sendwia-def";

/**
 * Panggilan SendWia untuk nomor di jalur resmi (penyedia 'sendwia'); pendaftaran & pengiriman per nomor tetap di
 * wa-resmi.ts. Terpisah dari CRM internal (crm-wa.ts), yang memakai satu nomor milik ChatGerCep.
 */

export interface KredSw {
  numberId: number;
  /** Id akun (device) Official di SendWia. */
  akun: string;
  apiKey: string;
}

interface AkunSendwia {
  id: string;
  name?: string;
  phone_number?: string;
  gateway?: string;
  status?: string;
  waba_mode?: string | null;
}

/** SendWia -> galat yang dipahami wa.ts & antrean API ("tidak terhubung" = pesan menunggu, tidak dibuang). */
function galatWa(e: unknown): WaError {
  if (e instanceof GalatSendwia) {
    if (e.kode === "device_disconnected") return new WaError("Nomor resmi tidak terhubung di SendWia. Hubungkan ulang di dasbor SendWia.", "The official number is not connected in SendWia.");
    if (!e.pasti) return new WaError(`Belum pasti terkirim: ${e.message}`, "Delivery uncertain: SendWia did not respond.");
    return new WaError(e.message);
  }
  return e instanceof WaError ? e : new WaError(e instanceof Error ? e.message : String(e));
}

/** Periksa API key & pilih nomor Official. Lebih dari satu nomor: `akunId` wajib. */
export async function pilihAkun(apiKey: string, akunId?: string | null): Promise<{ akun: string; nama: string; nomor: string }> {
  let akun: { data?: AkunSendwia[] };
  try {
    akun = await sendwia<{ data?: AkunSendwia[] }>(apiKey, "GET", "/accounts");
  } catch (e) {
    throw galatWa(e);
  }
  const resmi = (Array.isArray(akun.data) ? akun.data : []).filter((a) => a.gateway === "official" && typeof a.id === "string");
  if (!resmi.length) throw new WaError("Belum ada nomor Official di akun SendWia ini. Tambahkan device Official (Sistem TopUp) dulu. Nomor Unofficial tidak dipakai.");
  const pilih = akunId ? resmi.find((a) => a.id === akunId) : resmi.length === 1 ? resmi[0] : undefined;
  if (!pilih) {
    const daftar = resmi.map((a) => `${a.id} (${a.name ?? "tanpa nama"}, ${a.phone_number ?? "-"})`).join("; ");
    throw new WaError(akunId ? `akun_id ${akunId} bukan nomor Official di akun SendWia ini. Pilihan: ${daftar}.` : `Akun SendWia ini punya beberapa nomor Official. Kirim akun_id salah satunya: ${daftar}.`);
  }
  if (pilih.waba_mode && pilih.waba_mode !== "managed") throw new WaError("Nomor ini memakai Pembayaran Mandiri (butuh kartu di Meta). Ganti ke Sistem TopUp di SendWia.");
  const nomor = (pilih.phone_number ?? "").replace(/\D/g, "");
  if (!/^\d{8,15}$/.test(nomor)) throw new WaError("Nomor Official ini belum selesai didaftarkan di SendWia.");
  return { akun: pilih.id, nama: pilih.name ?? nomor, nomor };
}

const EVENT = ["message.received", "message.status", "message.failed", "message.sent_from_phone", "message.sent_by_agent", "contact.opted_out", "contact.opted_in"];

export async function daftarWebhookSw(apiKey: string, akun: string, url: string, keterangan: string): Promise<{ id: string; rahasia: string }> {
  let w: { data?: { id?: string; initial_secret?: string } };
  try {
    w = await sendwia(apiKey, "POST", "/webhooks", { url, events: EVENT, account_ids: [akun], include_groups: false, description: keterangan.slice(0, 100) });
  } catch (e) {
    throw galatWa(e);
  }
  if (!w.data?.id || !w.data.initial_secret) throw new WaError("SendWia tidak mengembalikan rahasia webhook. Coba lagi.");
  return { id: w.data.id, rahasia: w.data.initial_secret };
}

export async function hapusWebhookSw(apiKey: string, id: string | null): Promise<void> {
  if (id) await sendwia(apiKey, "DELETE", `/webhooks/${encodeURIComponent(id)}`).catch(() => {});
}

/** Status device di SendWia; null = SendWia tidak menjawab. */
export async function statusAkunSw(k: KredSw): Promise<{ status: string; nama: string | null; nomor: string | null } | null> {
  const r = await sendwia<{ data?: AkunSendwia[] }>(k.apiKey, "GET", "/accounts").catch(() => null);
  if (!r) return null;
  const a = (r.data ?? []).find((x) => x.id === k.akun);
  if (!a) return { status: "TIDAK_ADA", nama: null, nomor: null };
  return { status: a.status === "connected" ? "CONNECTED" : String(a.status ?? "DISCONNECTED").toUpperCase(), nama: a.name ?? null, nomor: (a.phone_number ?? "").replace(/\D/g, "") || null };
}

interface Memori {
  saldo: Map<string, { pada: number; nilai: number | null; gagalPada: number; proses: Promise<void> | null }>;
  pakai: Map<number, PakaiBulan>;
}
const g = globalThis as unknown as { __waResmiSw?: Memori };
const m: Memori = (g.__waResmiSw ??= { saldo: new Map(), pakai: new Map() });

const SALDO_SEGAR_MS = 60_000;
/** SendWia sedang bermasalah: saldo terakhir masih ditampilkan selama ini, sesudahnya "belum terbaca". */
const SALDO_BASI_MS = 10 * 60_000;
const SALDO_COBA_LAGI_MS = 3_000;
const SALDO_TUNGGU_MS = 6_000;

/**
 * Saldo SendWia (Rp), disimpan 60 dtk. Kegagalan TIDAK disimpan selama itu: dicoba lagi pada permintaan berikutnya, dan
 * sebabnya masuk log. SendWia lambat = halaman tidak ikut menunggu lama; hasilnya dipakai begitu datang.
 */
export async function saldoSw(apiKey: string): Promise<number | null> {
  let a = m.saldo.get(apiKey);
  if (!a) m.saldo.set(apiKey, (a = { pada: 0, nilai: null, gagalPada: 0, proses: null }));
  const c = a;
  const terakhir = () => (c.nilai !== null && Date.now() - c.pada < SALDO_BASI_MS ? c.nilai : null);
  if (c.nilai !== null && Date.now() - c.pada < SALDO_SEGAR_MS) return c.nilai;
  if (Date.now() - c.gagalPada < SALDO_COBA_LAGI_MS) return terakhir();
  c.proses ??= sendwia<{ data?: { spendable?: number | null; amount?: number | null } }>(apiKey, "GET", "/balance")
    .then((r) => {
      const n = r?.data?.spendable ?? r?.data?.amount;
      if (n == null || !Number.isFinite(Number(n))) throw new Error("jawaban tanpa angka saldo");
      c.nilai = Number(n);
      c.pada = Date.now();
    })
    .catch((e) => {
      c.gagalPada = Date.now();
      console.warn("[sendwia] saldo tidak terbaca:", e instanceof GalatSendwia ? `${e.kode}: ${e.message}` : e instanceof Error ? e.message : e);
    })
    .finally(() => {
      c.proses = null;
    });
  let jam: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([c.proses, new Promise<void>((r) => (jam = setTimeout(r, SALDO_TUNGGU_MS)))]);
  clearTimeout(jam);
  return terakhir();
}

// ---------- Pemakaian per bulan ----------

/** Pemakaian bulan ini (WIB). Dari memori; database dibaca sekali per nomor per bulan. */
export async function pakaiBulanIni(numberId: number, kini = sekarang()): Promise<PakaiBulan> {
  const bulan = bulanWib(kini);
  const ada = m.pakai.get(numberId);
  if (ada?.bulan === bulan) return ada;
  const sql = await db();
  const [r] = await sql<PakaiBulan[]>`
    SELECT bulan, layanan, layanan_berbayar, templat, tautan, biaya FROM pakai_resmi WHERE number_id = ${numberId} AND bulan = ${bulan}`;
  const p = r ? { ...r } : pakaiKosong(bulan);
  m.pakai.set(numberId, p);
  return p;
}

export type JenisKirim = "layanan" | "templat" | "tautan";

export async function catatPakai(numberId: number, jenis: JenisKirim, biaya: number): Promise<void> {
  const bulan = bulanWib(sekarang());
  const layanan = jenis === "templat" ? 0 : 1;
  const sql = await db();
  const [r] = await sql<PakaiBulan[]>`
    INSERT INTO pakai_resmi (number_id, bulan, layanan, layanan_berbayar, templat, tautan, biaya)
    VALUES (${numberId}, ${bulan}, ${layanan}, ${layanan && biaya > 0 ? 1 : 0}, ${jenis === "templat" ? 1 : 0}, ${jenis === "tautan" ? 1 : 0}, ${biaya})
    ON CONFLICT (number_id, bulan) DO UPDATE SET
      layanan = pakai_resmi.layanan + EXCLUDED.layanan,
      layanan_berbayar = pakai_resmi.layanan_berbayar + EXCLUDED.layanan_berbayar,
      templat = pakai_resmi.templat + EXCLUDED.templat,
      tautan = pakai_resmi.tautan + EXCLUDED.tautan,
      biaya = pakai_resmi.biaya + EXCLUDED.biaya
    RETURNING bulan, layanan, layanan_berbayar, templat, tautan, biaya`;
  m.pakai.set(numberId, { ...r });
}

// ---------- Kirim ----------

/**
 * Kirim satu pesan. Pagar biaya: SendWia menolak bila lebih dari MAKS_BIAYA_* (balasan yang ternyata ditagih tetap
 * terkirim, lalu nomor beralih ke mode tautan lewat layanan_berbayar). Idempotency-Key membuat coba ulang aman.
 */
export async function kirimSw(k: KredSw, badan: Record<string, unknown>, jenis: JenisKirim): Promise<{ waId: string; biaya: number }> {
  let r: { data?: { message_id?: string; charge?: { total?: number } } };
  try {
    r = await sendwia(
      k.apiKey,
      "POST",
      "/messages",
      { from: k.akun, ...badan, max_charge_idr: jenis === "templat" ? MAKS_BIAYA_TEMPLAT : MAKS_BIAYA_LAYANAN },
      `cg-${randomBytes(16).toString("hex")}`,
    );
  } catch (e) {
    throw galatWa(e);
  }
  const waId = r.data?.message_id;
  if (!waId) throw new WaError("SendWia tidak mengembalikan id pesan.", "SendWia returned no message id.");
  const biaya = Math.max(0, Math.round(Number(r.data?.charge?.total ?? 0)) || 0);
  m.saldo.delete(k.apiKey);
  await catatPakai(k.numberId, jenis, biaya).catch((e) => console.error(`[wa-resmi-sw ${k.numberId}] pemakaian tidak tercatat:`, e instanceof Error ? e.message : e));
  return { waId, biaya };
}

/** Unggah berkas ke penyimpanan SendWia -> URL untuk pesan media. */
export async function unggahSw(k: KredSw, data: Buffer, mime: string, nama: string): Promise<string> {
  const f = new FormData();
  f.append("file", new Blob([new Uint8Array(data)], { type: mime }), nama);
  let r: { data?: { url?: string } };
  try {
    r = await sendwia(k.apiKey, "POST", "/media", f);
  } catch (e) {
    throw galatWa(e);
  }
  if (!r.data?.url) throw new WaError("SendWia tidak mengembalikan alamat berkas.", "SendWia returned no file URL.");
  return r.data.url;
}

// ---------- Template ----------

interface TemplatSw {
  id?: number;
  status?: string | null;
  category?: string | null;
  rejection_reason?: string | null;
}
export interface HasilTemplatSw {
  id: string;
  status: string;
  kategori: string | null;
  alasan: string | null;
}
const hasil = (t: TemplatSw, idCadangan?: string): HasilTemplatSw => ({
  id: t.id !== undefined ? String(t.id) : (idCadangan ?? ""),
  status: (t.status ?? "PENDING").toUpperCase(),
  kategori: t.category ?? null,
  alasan: t.rejection_reason ?? null,
});

/** Ajukan template baru ke Meta lewat SendWia (variabel bernama -> {{varN}}). */
export async function ajukanTemplatSw(
  k: KredSw,
  t: { nama: string; bahasa: string; kategori: KategoriSendwia; isi: string; contoh: string[]; ekstra: EkstraTemplat },
): Promise<HasilTemplatSw> {
  const { body } = bodySendwia(t.isi);
  const tombol = t.ekstra.tombol;
  try {
    const r = await sendwia<{ data?: TemplatSw }>(k.apiKey, "POST", "/templates", {
      gateway: "official",
      account: k.akun,
      name: t.nama,
      meta_name: t.nama,
      category: t.kategori,
      language: t.bahasa,
      body,
      examples: t.contoh,
      ...(t.ekstra.footer ? { footer: t.ekstra.footer } : {}),
      ...(tombol ? { buttons: [{ type: "URL", text: tombol.teks, url: tombol.url, ...(tombol.contoh ? { example: tombol.contoh } : {}) }] } : {}),
    });
    if (!r.data || !Number.isInteger(r.data.id)) throw new WaError("SendWia tidak mengembalikan id template.");
    return hasil(r.data);
  } catch (e) {
    throw galatWa(e);
  }
}

/**
 * Template bernama ini di akun SendWia, atau null. Pengajuan yang jawabannya terlambat (15 dtk) sering tetap tersimpan di
 * sana: tanpa dicari dulu, ia tercatat gagal selamanya atau diajukan dobel (terjadi 2026-12-29).
 */
export async function cariTemplatSw(k: KredSw, nama: string): Promise<HasilTemplatSw | null> {
  const r = await sendwia<{ data?: { data?: (TemplatSw & { meta_name?: string | null })[] } }>(k.apiKey, "GET", `/templates?gateway=official&status=all&from=${encodeURIComponent(k.akun)}`).catch(() => null);
  const t = r?.data?.data?.find((x) => x.meta_name === nama);
  return t?.id !== undefined ? hasil(t) : null;
}

/** Ajukan ulang template yang ditolak / masih draf (isinya sama). */
export async function ajukanUlangSw(k: KredSw, id: string, kategori: string): Promise<HasilTemplatSw> {
  try {
    const r = await sendwia<{ data?: TemplatSw }>(k.apiKey, "POST", `/templates/${encodeURIComponent(id)}/submit`, { account: k.akun, category: kategori });
    return hasil(r.data ?? {}, id);
  } catch (e) {
    throw galatWa(e);
  }
}

/** Status satu template; refresh = tanya langsung ke Meta. null = gagal ditanyakan (status lama tetap). */
export async function cekTemplatSw(k: KredSw, id: string, refresh: boolean): Promise<HasilTemplatSw | null> {
  const r = await sendwia<{ data?: TemplatSw }>(k.apiKey, "GET", `/templates/${encodeURIComponent(id)}${refresh ? "?refresh=true" : ""}`).catch(() => null);
  return r?.data?.status ? hasil(r.data, id) : null;
}

export async function hapusTemplatSw(k: KredSw, id: string | null): Promise<void> {
  if (!id) return;
  try {
    await sendwia(k.apiKey, "DELETE", `/templates/${encodeURIComponent(id)}`);
  } catch (e) {
    // Sudah tidak ada di SendWia: tetap dihapus dari daftar kita.
    if (!(e instanceof GalatSendwia) || !(e.kode === "template_not_found" || e.kode === "not_found" || e.kode === "http_404")) throw galatWa(e);
  }
}
