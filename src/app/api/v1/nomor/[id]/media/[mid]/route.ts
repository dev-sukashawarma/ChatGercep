import { jawabMedia } from "@/lib/media-chat";
import { bukanKonteks, galat, idJalur, nomorAtau404, otorisasi } from "@/lib/mesin/api";

type Ctx = { params: Promise<{ id: string; mid: string }> };

/**
 * GET /api/v1/nomor/{id}/media/{mid}?pratinjau=1&unduh=1 -> isi berkas (bukan JSON), mendukung header Range.
 * Media besar baru diambil dari WhatsApp saat pertama dibuka, jadi permintaan pertama bisa beberapa detik.
 */
export async function GET(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  try {
    const p = await ctx.params;
    const n = await nomorAtau404(p.id, k);
    if (n instanceof Response) return n;
    const id = idJalur(p.mid);
    const q = new URL(req.url).searchParams;
    const r = id ? await jawabMedia(req, id, n.id, { mini: q.get("pratinjau") === "1", unduh: q.get("unduh") === "1" }) : null;
    if (!r) return galat("tidak_ditemukan", "Media tidak ditemukan, atau sudah tidak tersedia di WhatsApp.", k.id, k.kepala);
    for (const [a, b] of Object.entries({ ...k.kepala, "X-Request-Id": k.id })) r.headers.set(a, b);
    return r;
  } catch (e) {
    console.error(`[api ${k.id}]`, e instanceof Error ? e.message : e);
    return galat("galat_server", "Terjadi galat di mesin. Coba lagi.", k.id, k.kepala);
  }
}
