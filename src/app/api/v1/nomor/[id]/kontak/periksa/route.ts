import { infoKontak, kontakDiam, rapikanTelepon } from "@/lib/kontak";
import { aman, bukanKonteks, galat, nomorAtau404, ok, otorisasi } from "@/lib/mesin/api";
import { botBoleh } from "@/lib/mesin/lisensi";

type Ctx = { params: Promise<{ id: string }> };

/**
 * GET /api/v1/nomor/{id}/kontak/periksa?telepon=62... -> apakah AI akan membalas orang ini, dan sebabnya.
 * `alasan`: bot_mati | aturan_diam | kontak_tersimpan | aturan_balas | bukan_kontak | sakelar_mati. Hanya aturan nomor &
 * kontak; jeda per chat, saringan spam & prospek dilihat di percakapannya.
 */
export async function GET(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  return aman(k, async () => {
    const n = await nomorAtau404((await ctx.params).id, k);
    if (n instanceof Response) return n;
    const telepon = rapikanTelepon(new URL(req.url).searchParams.get("telepon"));
    if (!telepon) return galat("isian_tidak_sah", "`telepon` harus nomor WhatsApp (mis. 6289876543210).", k.id, k.kepala);
    const c = await infoKontak(n.id, telepon);
    const diam = kontakDiam(c, n.abaikan_kontak);
    const alasan = !n.bot_aktif || !botBoleh() ? "bot_mati" : c?.aturan === "diam" ? "aturan_diam" : diam ? "kontak_tersimpan" : c?.aturan === "balas" ? "aturan_balas" : c ? "sakelar_mati" : "bukan_kontak";
    return ok({ telepon, dibalas_ai: alasan !== "bot_mati" && !diam, alasan, kontak: c }, k);
  });
}
