import { rapikanTelepon } from "@/lib/kontak";
import { simpanPelanggan } from "@/lib/pelanggan";
import { type DataPelanggan, rapikanPelanggan } from "@/lib/pelanggan-def";
import { aman, bacaJson, bukanKonteks, galat, nomorAtau404, ok, otorisasi } from "@/lib/mesin/api";

type Ctx = { params: Promise<{ id: string }> };

const MAKS_KIRIM = 500;

/**
 * PUT /api/v1/nomor/{id}/pelanggan {data: [{telepon, pesanan: [{waktu, status?, produk: [nama]}], pesan?: [{id?, waktu, teks}],
 *     tagihan?: [{nomor, waktu, total?, produk: [{nama, link?}], bayar?, sampai?}]}]}
 *   -> {disimpan, dihapus, dilewati}
 * Pesanan pembeli dan pesan otomatis yang dikirim aplikasi toko di luar mesin ini, supaya AI tahu siapa yang sedang chat.
 * `tagihan` = pesanan yang belum dibayar: `bayar` link pembayarannya, `sampai` detik epoch link itu berakhir.
 * Kiriman mengganti data lama orang itu; `pesanan`, `tagihan`, dan `pesan` kosong = dihapus.
 */
export async function PUT(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  const b = await bacaJson(req, k);
  if (!("teks" in b)) return b;
  return aman(k, async () => {
    const n = await nomorAtau404((await ctx.params).id, k);
    if (n instanceof Response) return n;
    const data = b.data.data;
    if (!Array.isArray(data) || !data.length || data.length > MAKS_KIRIM) return galat("isian_tidak_sah", `\`data\` harus daftar berisi 1-${MAKS_KIRIM} pelanggan.`, k.id, k.kepala);
    const sah = new Map<string, DataPelanggan>();
    for (const x of data as Record<string, unknown>[]) {
      const telepon = rapikanTelepon(x?.telepon);
      if (telepon) sah.set(telepon, rapikanPelanggan(x));
    }
    return ok({ ...(await simpanPelanggan(n.id, sah)), dilewati: data.length - sah.size }, k);
  });
}
