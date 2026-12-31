import { JENIS_MEDIA, type JenisMedia } from "@/lib/media-chat-def";
import { galeriMedia } from "@/lib/media-chat";
import { aman, bukanKonteks, galat, idJalur, nomorAtau404, ok, otorisasi, paginasi } from "@/lib/mesin/api";
import { mediaApi } from "@/lib/mesin/media-api";

type Ctx = { params: Promise<{ id: string }> };
const PERAN = ["pelanggan", "ai", "manusia"] as const;

/**
 * GET /api/v1/nomor/{id}/media?jenis=foto|video|suara|audio|dokumen|stiker&percakapan_id=&batas=50&setelah=<kursor>
 *   -> { data: Media[], berikutnya }. Galeri semua media chat nomor ini, terbaru dulu.
 */
export async function GET(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  return aman(k, async () => {
    const n = await nomorAtau404((await ctx.params).id, k);
    if (n instanceof Response) return n;
    const url = new URL(req.url);
    const jenis = url.searchParams.get("jenis");
    if (jenis && !(JENIS_MEDIA as readonly string[]).includes(jenis)) return galat("isian_tidak_sah", `\`jenis\` harus ${JENIS_MEDIA.join(", ")}.`, k.id, k.kepala);
    const pid = url.searchParams.get("percakapan_id");
    const percakapanId = pid ? idJalur(pid) : null;
    if (pid && !percakapanId) return galat("isian_tidak_sah", "`percakapan_id` tidak sah.", k.id, k.kepala);
    const { batas, setelah } = paginasi(url);
    const { data, adaLagi } = await galeriMedia(n.id, { jenis: (jenis || undefined) as JenisMedia | undefined, percakapanId: percakapanId ?? undefined, sebelumId: setelah ?? undefined, batas });
    return ok(
      {
        data: data.map((m) => ({ ...mediaApi(m, n.id), percakapan_id: String(m.percakapan_id), pesan_id: String(m.pesan_id), peran: PERAN[m.peran], waktu: m.waktu })),
        berikutnya: adaLagi ? String(data.at(-1)!.id) : null,
      },
      k,
    );
  });
}
