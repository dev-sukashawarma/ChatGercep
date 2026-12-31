import { adaKnowledge } from "@/lib/knowledge";
import { aman, bukanKonteks, galat, hitungLaju, ok, otorisasi } from "@/lib/mesin/api";
import { AI_PER_MENIT } from "@/lib/mesin/batas-ai";
import { chatAtauGalat } from "@/lib/mesin/chat-api";
import { jawabAi } from "@/lib/mesin/jawab";
import { fiturBoleh } from "@/lib/mesin/lisensi";
import { ambilPesanPercakapan } from "@/lib/percakapan";

type Ctx = { params: Promise<{ id: string; pid: string }> };

/**
 * POST /api/v1/nomor/{id}/percakapan/{pid}/saran -> {saran, ms, token}: draf balasan AI untuk pesan pelanggan yang belum
 * dijawab, berdasarkan isi chat & Informasi Usaha. TIDAK dikirim: admin meninjau, lalu mengirim lewat .../balas.
 */
export async function POST(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  if (!fiturBoleh("ai")) return galat("fitur_tidak_dibuka", "Fitur 'ai' belum dibuka untuk aplikasi ini.", k.id, k.kepala);
  const laju = hitungLaju(`ai:${k.awalan}`, AI_PER_MENIT, 60_000);
  if (!laju.boleh) return galat("terlalu_sering", `Maks ${AI_PER_MENIT} panggilan AI per menit per key.`, k.id, laju.kepala);
  return aman(k, async () => {
    const c = await chatAtauGalat(await ctx.params, k);
    if (c instanceof Response) return c;
    if (!(await adaKnowledge(c.n.id))) return galat("isian_tidak_sah", "Isi Informasi Usaha nomor ini dulu (POST /nomor/{id}/knowledge).", k.id, k.kepala);
    const isi = (await ambilPesanPercakapan(c.n.id, c.p.id, { batas: 24 }))?.pesan ?? [];
    let batas = isi.length;
    while (batas > 0 && isi[batas - 1].peran === 0) batas -= 1;
    const pertanyaan = isi.slice(batas).map((m) => m.teks).join("\n").slice(-4000);
    if (!pertanyaan) return galat("isian_tidak_sah", "Tidak ada pesan pelanggan yang menunggu jawaban di percakapan ini.", k.id, k.kepala);
    try {
      const { jawaban, ...sisa } = await jawabAi(c.n, pertanyaan, isi.slice(0, batas).map((m) => ({ ai: m.peran !== 0, teks: m.teks })), `saran-${c.n.id}-${c.p.id}-${isi.at(-1)!.id}`);
      return ok({ saran: jawaban, ...sisa }, k);
    } catch (e) {
      console.error(`[api ${k.id}] AI tidak memberi saran nomor=${c.n.id}: ${e instanceof Error ? e.message : e}`);
      return galat("ai_tidak_tersedia", "AI sedang tidak bisa menjawab. Coba lagi sebentar lagi.", k.id, k.kepala);
    }
  });
}
