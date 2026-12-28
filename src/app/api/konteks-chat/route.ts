import { terlaluSering } from "@/lib/batas";
import { aturJedaTelepon } from "@/lib/bridge";
import { sekarang } from "@/lib/db";
import { rapikanNomorWa } from "@/lib/format";
import { alasanBelumSiap, batalkanKiriman, daftarKiriman, konfirmasiKiriman, nomorDariKunci } from "@/lib/konteks-luar";
import { nomorById } from "@/lib/numbers";
import { idChatTelepon } from "@/lib/wa";

/**
 * Sambungan aplikasi pengirim template (LEADS -> SendWia): mendaftarkan pesan pembuka SEBELUM dikirim, supaya AI nomor
 * ini tahu apa yang sedang dibalas lead (src/lib/konteks-luar.ts). Dari server ke server: `Authorization: Bearer cgk_...`,
 * satu kunci per nomor, dan nomornya selalu dari kunci itu (nomor apa pun di isi permintaan diabaikan). Semua aksi aman
 * diulang. Galat selalu { galat: { kode, pesan } } dengan kode tetap; detail galat server hanya masuk log.
 */

const MAKS_BYTE = 16 * 1024;
const MAKS_PER_MENIT = 120;
/** Aplikasi yang boleh mendaftarkan pembuka. */
const SUMBER = "leads";

const KODE = { kunci_tidak_sah: 401, isian_tidak_sah: 400, terlalu_besar: 413, terlalu_sering: 429, nomor_tidak_siap: 409, galat_server: 500 } as const;

const jawab = (data: unknown, status = 200): Response => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const galat = (kode: keyof typeof KODE, pesan: string): Response => jawab({ galat: { kode, pesan } }, KODE[kode]);

class IsianSalah extends Error {}

type Isi = Record<string, unknown>;

function teks(d: Isi, nama: string, maks: number, wajib = true): string {
  const v = d[nama];
  if ((v === undefined || v === null) && !wajib) return "";
  if (typeof v !== "string") throw new IsianSalah(`Isian '${nama}' wajib berupa teks.`);
  if (v.length > maks) throw new IsianSalah(`Isian '${nama}' maksimal ${maks} karakter.`);
  return v.replace(/\u0000/g, "").trim();
}

function uuid(d: Isi): string {
  const v = teks(d, "id", 36);
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)) throw new IsianSalah("Isian 'id' wajib berupa UUID.");
  return v.toLowerCase();
}

/** Digit berawalan kode negara, sama dengan nomor di event WhatsApp ("0812…" -> "62812…"). */
function telepon(d: Isi): string {
  const v = teks(d, "telepon", 15);
  const n = /^\d{8,15}$/.test(v) ? rapikanNomorWa(v) : null;
  if (!n) throw new IsianSalah("Isian 'telepon' wajib 8-15 digit.");
  return n;
}

function bulat(d: Isi, nama: string, min: number, maks: number): number {
  const v = d[nama];
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > maks) throw new IsianSalah(`Isian '${nama}' wajib bilangan bulat ${min}-${maks}.`);
  return v;
}

function isian(d: Isi): string[] {
  const v = d.isian;
  if (!Array.isArray(v) || v.length > 8 || !v.every((x): x is string => typeof x === "string" && x.length <= 300)) throw new IsianSalah("Isian 'isian' wajib berupa daftar teks (maksimal 8, masing-masing 300 karakter).");
  return v.map((x) => x.replace(/\u0000/g, "").trim());
}

/** Badan permintaan sebagai teks; berhenti membaca begitu melewati batas (sebelum JSON diurai). null = terlalu besar. */
async function bacaBadan(req: Request): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > MAKS_BYTE) return null;
  if (!req.body) return "";
  const pembaca = req.body.getReader();
  const potongan: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await pembaca.read();
    if (done) break;
    n += value.byteLength;
    if (n > MAKS_BYTE) {
      await pembaca.cancel().catch(() => {});
      return null;
    }
    potongan.push(value);
  }
  return Buffer.concat(potongan).toString("utf8");
}

async function denganKunci(req: Request, kerja: (numberId: number) => Promise<Response>): Promise<Response> {
  try {
    // Kunci tidak boleh dipakai dari halaman web: browser lintas asal selalu mengirim Origin, server tidak.
    if (req.headers.has("origin")) return galat("kunci_tidak_sah", "Kunci sambungan tidak boleh dipakai dari browser.");
    const k = await nomorDariKunci(req.headers.get("authorization"));
    if (!k) return galat("kunci_tidak_sah", "Kunci sambungan tidak sah atau sudah dicabut.");
    if (terlaluSering(`konteks-chat:${k.awalan}`, MAKS_PER_MENIT, 60_000)) return galat("terlalu_sering", `Terlalu banyak permintaan (maksimal ${MAKS_PER_MENIT} per menit).`);
    return await kerja(k.numberId);
  } catch (e) {
    if (e instanceof IsianSalah) return galat("isian_tidak_sah", e.message);
    console.error("[konteks-chat]", e instanceof Error ? e.message : e);
    return galat("galat_server", "Terjadi galat di server. Coba lagi.");
  }
}

export async function GET(req: Request) {
  return denganKunci(req, async (numberId) => {
    const nomor = await nomorById(numberId);
    if (!nomor?.pengirim_izin) return galat("kunci_tidak_sah", "Kunci sambungan tidak sah, sudah dicabut, atau fiturnya dimatikan untuk akun ini.");
    const alasan = await alasanBelumSiap(nomor);
    return jawab({ ok: true, nomor: { wa: nomor.wa_id ?? "", label: nomor.label }, siap: alasan === null, alasan });
  });
}

export async function POST(req: Request) {
  return denganKunci(req, async (numberId) => {
    const badan = await bacaBadan(req);
    if (badan === null) return galat("terlalu_besar", "Isi permintaan maksimal 16 KB.");
    let d: Isi;
    try {
      d = JSON.parse(badan);
      if (!d || typeof d !== "object" || Array.isArray(d)) throw 0;
    } catch {
      return galat("isian_tidak_sah", "Isi permintaan harus objek JSON yang sah.");
    }
    const nomor = await nomorById(numberId);
    if (!nomor?.pengirim_izin) return galat("kunci_tidak_sah", "Kunci sambungan tidak sah, sudah dicabut, atau fiturnya dimatikan untuk akun ini.");

    switch (d.aksi) {
      case "daftar": {
        if (d.sumber !== SUMBER) throw new IsianSalah("Isian 'sumber' tidak dikenal.");
        const kiriman = {
          id: uuid(d),
          sumber: SUMBER,
          telepon: telepon(d),
          teks: teks(d, "teks", 2_000),
          usaha: teks(d, "usaha", 120),
          kota: teks(d, "kota", 80, false) || null,
          kategori: teks(d, "kategori", 80, false) || null,
          isian: isian(d),
          arahan: teks(d, "arahan", 1_200, false) || null,
        };
        if (!kiriman.teks) throw new IsianSalah("Isian 'teks' tidak boleh kosong.");
        const alasan = await alasanBelumSiap(nomor);
        if (alasan) return galat("nomor_tidak_siap", alasan);
        await daftarKiriman(numberId, kiriman);
        // Di latar: LID lead ditanyakan sekali supaya balasan yang tiba hanya dengan LID tetap dikenali.
        void idChatTelepon(nomor.sesi, kiriman.telepon);
        return jawab({ ok: true });
      }
      case "terkirim": {
        const id = uuid(d);
        const pada = bulat(d, "pada", 1_600_000_000, 4_102_444_800);
        await konfirmasiKiriman(numberId, SUMBER, { id, pada, pesanId: teks(d, "pesan_id", 200, false) || null });
        return jawab({ ok: true });
      }
      case "batal":
        await batalkanKiriman(numberId, SUMBER, uuid(d));
        return jawab({ ok: true });
      case "jeda":
        await aturJedaTelepon(nomor, telepon(d), sekarang() + bulat(d, "menit", 1, 1_440) * 60);
        return jawab({ ok: true });
      case "lanjut":
        await aturJedaTelepon(nomor, telepon(d), 0);
        return jawab({ ok: true });
      default:
        throw new IsianSalah("Isian 'aksi' tidak dikenal.");
    }
  });
}
