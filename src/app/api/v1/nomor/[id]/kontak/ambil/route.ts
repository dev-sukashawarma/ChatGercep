import { ambilDariHp, ringkasanKontak, tarikUlangKontak } from "@/lib/kontak";
import { nomorById } from "@/lib/numbers";
import { WaError } from "@/lib/wa";
import { aman, bukanKonteks, galat, nomorAtau404, ok, otorisasi } from "@/lib/mesin/api";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/v1/nomor/{id}/kontak/ambil -> {jumlah}. Nomor QR: perbarui daftar kontak dari HP-nya sendiri (sakelar "AI tidak
 * membalas kontak tersimpan" harus menyala, kontak tidak disimpan tanpa itu). Nomor resmi: salin buku telepon HP nomor QR yang pengetahuannya dipakai nomor resmi
 * ini. Hanya menyimpan nama & nomornya; AI baru diam bila sakelarnya menyala atau aturannya dipilih "diam".
 */
export async function POST(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  return aman(k, async () => {
    const n = await nomorAtau404((await ctx.params).id, k);
    if (n instanceof Response) return n;
    if (n.jalur !== "resmi") {
      if (!n.abaikan_kontak) return galat("isian_tidak_sah", "Nyalakan `abaikan_kontak` dulu (PATCH …/kontak): kontak HP hanya disimpan selama sakelarnya menyala.", k.id, k.kepala);
      const h = await tarikUlangKontak(n);
      return h.ok ? ok({ jumlah: (await ringkasanKontak(n.id)).total }, k) : galat("nomor_belum_terhubung", h.pesan ?? "Kontak gagal diambil.", k.id, k.kepala);
    }
    const hp = n.jalur === "resmi" && n.otak_dari ? await nomorById(n.otak_dari) : undefined;
    if (!hp || hp.jalur === "resmi") return galat("isian_tidak_sah", "Nomor ini tidak punya HP yang kontaknya bisa diambil.", k.id, k.kepala);
    try {
      return ok(await ambilDariHp(n.id, hp), k);
    } catch (e) {
      if (e instanceof WaError) return galat("nomor_belum_terhubung", e.message, k.id, k.kepala);
      throw e;
    }
  });
}
