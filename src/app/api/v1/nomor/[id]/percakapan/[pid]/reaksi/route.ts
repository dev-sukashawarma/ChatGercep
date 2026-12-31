import { tandaiKirimanSistem } from "@/lib/bridge";
import { aman, bacaJson, bukanKonteks, galat, hitungLaju, ok, otorisasi } from "@/lib/mesin/api";
import { TANPA_ID_WA, chatAtauGalat, pesanWa } from "@/lib/mesin/chat-api";
import { fiturBoleh } from "@/lib/mesin/lisensi";
import { WaError, kirimReaksi } from "@/lib/wa";

type Ctx = { params: Promise<{ id: string; pid: string }> };
const PER_MENIT = 30;

/** POST /api/v1/nomor/{id}/percakapan/{pid}/reaksi {pesan_id, emoji}: beri reaksi ke satu pesan; emoji "" = cabut. */
export async function POST(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  if (!fiturBoleh("pesan.kirim")) return galat("fitur_tidak_dibuka", "Fitur 'pesan.kirim' belum dibuka untuk aplikasi ini.", k.id, k.kepala);
  const b = await bacaJson(req, k);
  if (!("teks" in b)) return b;
  return aman(k, async () => {
    const c = await chatAtauGalat(await ctx.params, k, { terhubung: true });
    if (c instanceof Response) return c;
    const emoji = b.data.emoji;
    if (typeof emoji !== "string" || (emoji !== "" && !/^\p{Extended_Pictographic}[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]{0,12}$/u.test(emoji)))
      return galat("isian_tidak_sah", "`emoji` harus satu emoji (mis. \"👍\"), atau \"\" untuk mencabut reaksi.", k.id, k.kepala);
    const m = await pesanWa(c.p.id, b.data.pesan_id);
    if (!m) return galat("tidak_ditemukan", "Pesan tidak ditemukan di percakapan ini.", k.id, k.kepala);
    if (!m.waId || !c.alamat) return galat("isian_tidak_sah", TANPA_ID_WA, k.id, k.kepala);
    const laju = hitungLaju(`reaksi:${c.n.id}`, PER_MENIT, 60_000);
    if (!laju.boleh) return galat("terlalu_sering", `Maks ${PER_MENIT} reaksi per menit per nomor.`, k.id, laju.kepala);
    try {
      await kirimReaksi(c.n.sesi, c.alamat, { id: m.waId, dariSaya: m.peran !== 0 }, emoji, tandaiKirimanSistem);
      return ok({ ok: true, pesan_id: String(b.data.pesan_id), emoji }, k);
    } catch (e) {
      if (e instanceof WaError) return galat(e.belumBerangkat ? "nomor_belum_terhubung" : "isian_tidak_sah", e.message, k.id, k.kepala);
      throw e;
    }
  });
}
