import { aturSendwia, statusSendwia } from "@/lib/wa-resmi";
import { rapikanSetelan } from "@/lib/wa-resmi-sendwia-def";
import { aman, bacaJson, bukanKonteks, galat, nomorAtau404, ok, otorisasi } from "@/lib/mesin/api";
import { galatLayanan, sendwiaApi } from "@/lib/mesin/api-followup";

type Ctx = { params: Promise<{ id: string }> };

/**
 * GET /api/v1/nomor/{id}/jalur/sendwia: pemakaian bulan ini (jatah balasan gratis, template, tautan pindah, biaya),
 * saldo SendWia, mode (gratis = AI menjawab di nomor resmi; tautan = balasan dialihkan ke nomor cadangan).
 */
export async function GET(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "wa.sendwia");
  if (bukanKonteks(k)) return k;
  return aman(k, async () => {
    const n = await nomorAtau404((await ctx.params).id, k);
    if (n instanceof Response) return n;
    try {
      return ok(sendwiaApi(n.id, await statusSendwia(n.id)), k);
    } catch (e) {
      return galatLayanan(e, k);
    }
  });
}

/** PATCH /api/v1/nomor/{id}/jalur/sendwia {nomor_cadangan_id?, batas_gratis?, pesan_pindah?}: hanya kolom yang dikirim. */
export async function PATCH(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "wa.sendwia");
  if (bukanKonteks(k)) return k;
  const b = await bacaJson(req, k);
  if (!("teks" in b)) return b;
  return aman(k, async () => {
    const n = await nomorAtau404((await ctx.params).id, k);
    if (n instanceof Response) return n;
    const s = rapikanSetelan(b.data);
    if ("galat" in s) return galat("isian_tidak_sah", s.galat, k.id, k.kepala);
    try {
      await aturSendwia(n.id, s.data);
      return ok(sendwiaApi(n.id, await statusSendwia(n.id)), k);
    } catch (e) {
      return galatLayanan(e, k);
    }
  });
}
