import { type AturanKontak, type KontakBaru, gantiPengecualian, hapusKontak, kontakBasi, kontakUntukApi, rapikanTelepon, saranKontak, simpanKontak, tarikUlangKontak } from "@/lib/kontak";
import { nomorById, setAbaikanKontak } from "@/lib/numbers";
import { aman, bacaJson, bukanKonteks, galat, nomorAtau404, ok, otorisasi } from "@/lib/mesin/api";

type Ctx = { params: Promise<{ id: string }> };

const ATURAN: readonly string[] = ["umum", "balas", "diam"];
const MAKS_KIRIM = 2_000;

/**
 * GET /api/v1/nomor/{id}/kontak?cari=&aturan=umum|balas|diam&mulai=0&batas=50: kontak tersimpan & aturan AI-nya, urut nama.
 * `abaikan_kontak` = sakelar "AI tidak membalas kontak tersimpan". `saran` (halaman pertama tanpa saringan) = lawan bicara
 * yang menurut AI bukan pelanggan dan belum tersimpan. `hp` = nomor QR yang buku teleponnya bisa disalin (POST …/kontak/ambil).
 */
export async function GET(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  return aman(k, async () => {
    const n = await nomorAtau404((await ctx.params).id, k);
    if (n instanceof Response) return n;
    const q = new URL(req.url).searchParams;
    const aturan = q.get("aturan");
    if (aturan && !ATURAN.includes(aturan)) return galat("isian_tidak_sah", "`aturan` harus umum, balas, atau diam.", k.id, k.kepala);
    const mulai = Math.max(0, Math.floor(Number(q.get("mulai")) || 0));
    const cari = q.get("cari") ?? "";
    const [d, saran, hp] = await Promise.all([
      kontakUntukApi(n.id, { cari, aturan: (aturan || undefined) as AturanKontak | undefined, mulai, batas: Math.floor(Number(q.get("batas")) || 50) }),
      !mulai && !cari && !aturan ? saranKontak(n.id) : [],
      n.jalur === "resmi" && n.otak_dari ? nomorById(n.otak_dari) : undefined,
    ]);
    return ok(
      {
        abaikan_kontak: n.abaikan_kontak,
        jumlah: d.jumlah,
        data: d.data,
        berikutnya: d.adaLagi ? mulai + d.data.length : null,
        saran,
        hp: hp && hp.jalur !== "resmi" ? { nomor_id: String(hp.id), label: hp.label } : null,
      },
      k,
    );
  });
}

/** PUT /api/v1/nomor/{id}/kontak {data: [{telepon, nama?, aturan?}]}: tambah / ubah, maksimal 2.000 per permintaan -> {disimpan, dilewati}. */
export async function PUT(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  const b = await bacaJson(req, k);
  if (!("teks" in b)) return b;
  return aman(k, async () => {
    const n = await nomorAtau404((await ctx.params).id, k);
    if (n instanceof Response) return n;
    const data = b.data.data;
    if (!Array.isArray(data) || !data.length || data.length > MAKS_KIRIM) return galat("isian_tidak_sah", `\`data\` harus daftar berisi 1-${MAKS_KIRIM} kontak.`, k.id, k.kepala);
    const sah: KontakBaru[] = [];
    for (const x of data as Record<string, unknown>[]) {
      const telepon = rapikanTelepon(x?.telepon);
      if (x?.aturan !== undefined && !ATURAN.includes(String(x.aturan))) return galat("isian_tidak_sah", "`aturan` harus umum, balas, atau diam.", k.id, k.kepala);
      if (telepon) sah.push({ telepon, nama: typeof x.nama === "string" ? x.nama : null, ...(x.aturan === undefined ? {} : { aturan: x.aturan as AturanKontak }) });
    }
    return ok({ disimpan: await simpanKontak(n.id, sah), dilewati: data.length - sah.length }, k);
  });
}

/**
 * PATCH /api/v1/nomor/{id}/kontak {abaikan_kontak?, kecuali?: ["62…"]}: sakelar "AI tidak membalas kontak tersimpan", dan
 * daftar pengecualiannya (tetap dibalas AI; bebas berapa pun, maks 2.000 per permintaan). `kecuali` MENGGANTI daftar lama;
 * [] = tanpa pengecualian. Menambah satu-satu: PUT dengan aturan "balas".
 */
export async function PATCH(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  const b = await bacaJson(req, k);
  if (!("teks" in b)) return b;
  return aman(k, async () => {
    const n = await nomorAtau404((await ctx.params).id, k);
    if (n instanceof Response) return n;
    const v = b.data.abaikan_kontak;
    const kecuali = b.data.kecuali;
    if (v === undefined && kecuali === undefined) return galat("isian_tidak_sah", "Isi `abaikan_kontak` atau `kecuali`.", k.id, k.kepala);
    if (v !== undefined && typeof v !== "boolean") return galat("isian_tidak_sah", "`abaikan_kontak` harus true/false.", k.id, k.kepala);
    let telepon: string[] | null = null;
    if (kecuali !== undefined) {
      const rapi = Array.isArray(kecuali) && kecuali.length <= MAKS_KIRIM ? kecuali.map(rapikanTelepon) : [null];
      if (rapi.some((x) => !x)) return galat("isian_tidak_sah", `\`kecuali\` harus daftar nomor telepon yang sah (maks ${MAKS_KIRIM}).`, k.id, k.kepala);
      telepon = [...new Set(rapi as string[])];
      await gantiPengecualian(n.id, telepon);
    }
    if (v !== undefined && v !== n.abaikan_kontak) {
      await setAbaikanKontak(n.id, v);
      kontakBasi(n.id);
      if (v && n.jalur !== "resmi") void tarikUlangKontak({ ...n, abaikan_kontak: true });
    }
    return ok({ abaikan_kontak: v ?? n.abaikan_kontak, ...(telepon ? { kecuali: telepon.length } : {}) }, k);
  });
}

/** DELETE /api/v1/nomor/{id}/kontak {telepon: ["62…"]} -> {dihapus}. Orangnya kembali dilayani AI seperti nomor baru. */
export async function DELETE(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  const b = await bacaJson(req, k);
  if (!("teks" in b)) return b;
  return aman(k, async () => {
    const n = await nomorAtau404((await ctx.params).id, k);
    if (n instanceof Response) return n;
    const t = Array.isArray(b.data.telepon) ? b.data.telepon.map(rapikanTelepon).filter((x): x is string => !!x) : [];
    if (!t.length || t.length > MAKS_KIRIM) return galat("isian_tidak_sah", "`telepon` harus daftar nomor telepon.", k.id, k.kepala);
    return ok({ dihapus: await hapusKontak(n.id, t) }, k);
  });
}
