import { db } from "@/lib/db";
import { aman, bukanKonteks, galat, ok, otorisasi } from "@/lib/mesin/api";
import { TANPA_ID_WA, chatAtauGalat } from "@/lib/mesin/chat-api";
import { tandaiDibaca } from "@/lib/wa";

type Ctx = { params: Promise<{ id: string; pid: string }> };

/** POST /api/v1/nomor/{id}/percakapan/{pid}/dibaca -> {dibaca}: centang biru untuk pesan pelanggan terbaru (maks 20). */
export async function POST(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  return aman(k, async () => {
    const c = await chatAtauGalat(await ctx.params, k, { terhubung: true });
    if (c instanceof Response) return c;
    const sql = await db();
    // Lama -> baru: di jalur resmi Meta, menandai yang terbaru ikut menandai semua sebelumnya.
    const ids = (await sql<{ wa_id: string | null; peran: number }[]>`SELECT wa_id, peran FROM pesan_chat WHERE percakapan_id = ${c.p.id} ORDER BY id DESC LIMIT 20`)
      .filter((m) => m.peran === 0 && m.wa_id)
      .map((m) => m.wa_id!)
      .reverse();
    if (!ids.length || !c.alamat) return galat("isian_tidak_sah", TANPA_ID_WA, k.id, k.kepala);
    await tandaiDibaca(c.n.sesi, c.alamat, ids);
    return ok({ dibaca: ids.length }, k);
  });
}
