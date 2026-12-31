import { bolehLihatChat, sesiDanNomor } from "@/lib/akses";
import { teksPermintaan } from "@/lib/bahasa-server";
import { jawabMedia, nomorMedia } from "@/lib/media-chat";
import { fiturBoleh } from "@/lib/mesin/lisensi";

/**
 * Isi media di chat dashboard: ?id=<media>&mini=1|unduh=1. Aturannya sama dengan isi chat: hanya pemilik nomor &
 * developer; milik orang lain dijawab seolah tidak ada.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = Number(q.get("id"));
  const tidakAda = async () => new Response((await teksPermintaan()).t("Media tidak ditemukan.", "Media not found."), { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!fiturBoleh("percakapan") || !Number.isSafeInteger(id) || id <= 0) return tidakAda();
  const { user, nomor } = await sesiDanNomor(await nomorMedia(id));
  if (!user || !nomor || !bolehLihatChat(user, nomor)) return tidakAda();
  return (await jawabMedia(req, id, nomor.id, { mini: q.get("mini") === "1", unduh: q.get("unduh") === "1" })) ?? tidakAda();
}
