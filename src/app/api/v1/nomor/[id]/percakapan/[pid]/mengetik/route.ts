import { aman, bacaJson, bukanKonteks, galat, hitungLaju, ok, otorisasi } from "@/lib/mesin/api";
import { chatAtauGalat } from "@/lib/mesin/chat-api";
import { mengetik } from "@/lib/wa";

type Ctx = { params: Promise<{ id: string; pid: string }> };
const MAKS_DETIK = 25;

/**
 * POST /api/v1/nomor/{id}/percakapan/{pid}/mengetik {detik?: 1-25}: tampilkan "sedang mengetik…" di WhatsApp pelanggan
 * selama itu (bawaan 5 dtk), lalu berhenti sendiri. Nomor jalur resmi tidak punya indikator ini: `ditampilkan` false.
 */
export async function POST(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  const b = await bacaJson(req, k);
  if (!("teks" in b)) return b;
  return aman(k, async () => {
    const c = await chatAtauGalat(await ctx.params, k, { terhubung: true });
    if (c instanceof Response) return c;
    const detik = b.data.detik === undefined ? 5 : Number(b.data.detik);
    if (!Number.isInteger(detik) || detik < 1 || detik > MAKS_DETIK) return galat("isian_tidak_sah", `\`detik\` harus 1-${MAKS_DETIK}.`, k.id, k.kepala);
    const laju = hitungLaju(`ketik:${c.n.id}`, 30, 60_000);
    if (!laju.boleh) return galat("terlalu_sering", "Maks 30 permintaan mengetik per menit per nomor.", k.id, laju.kepala);
    const tampil = c.n.jalur !== "resmi" && !!c.alamat;
    if (tampil) {
      const { sesi } = c.n;
      const alamat = c.alamat!;
      await mengetik(sesi, alamat, true);
      setTimeout(() => void mengetik(sesi, alamat, false), detik * 1000).unref?.();
    }
    return ok({ ditampilkan: tampil, detik: tampil ? detik : 0 }, k);
  });
}
