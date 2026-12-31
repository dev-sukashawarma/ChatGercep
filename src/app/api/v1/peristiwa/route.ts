import { bukanKonteks, galat, idJalur, otorisasi } from "@/lib/mesin/api";
import { layananBoleh } from "@/lib/mesin/lisensi";
import { type EventWebhook, EVENT_WEBHOOK, dengarLangsung, eventSah, jumlahPendengarLangsung } from "@/lib/mesin/webhook";

const MAKS_ALIRAN = 20;
const DENYUT_MS = 20_000;

/**
 * GET /api/v1/peristiwa?nomor_id=&jenis=pesan.masuk,pesan.status -> text/event-stream (Server-Sent Events).
 * Event yang sama dengan webhook, langsung lewat satu koneksi: cocok untuk inbox yang bergerak sendiri dan untuk aplikasi
 * tanpa alamat publik. Event selama koneksi terputus TIDAK diulang; untuk yang wajib sampai, pakai webhook.
 */
export async function GET(req: Request) {
  const k = await otorisasi(req, "pesan.terima");
  if (bukanKonteks(k)) return k;
  const q = new URL(req.url).searchParams;
  const nomorId = q.get("nomor_id") ? idJalur(q.get("nomor_id")!) : null;
  if (q.get("nomor_id") && !nomorId) return galat("isian_tidak_sah", "`nomor_id` tidak sah.", k.id, k.kepala);
  const minta = (q.get("jenis") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  if (!minta.every(eventSah)) return galat("isian_tidak_sah", `\`jenis\` tidak dikenal; pilihan: ${EVENT_WEBHOOK.join(", ")}.`, k.id, k.kepala);
  if (jumlahPendengarLangsung() >= MAKS_ALIRAN) return galat("terlalu_sering", `Maks ${MAKS_ALIRAN} aliran peristiwa bersamaan.`, k.id, k.kepala);

  const pilih = new Set<EventWebhook>(minta as EventWebhook[]);
  const enc = new TextEncoder();
  let tutup = () => {};
  const isi = new ReadableStream<Uint8Array>({
    start(c) {
      let no = 0;
      const tulis = (teks: string) => {
        try {
          // Pembaca yang macet tidak boleh menimbun memori mesin: aliran ditutup, pembaca menyambung lagi sendiri.
          if ((c.desiredSize ?? 0) < -500) return tutup();
          c.enqueue(enc.encode(teks));
        } catch {
          tutup();
        }
      };
      const lepas = dengarLangsung((jenis, id, data) => {
        if ((pilih.size && !pilih.has(jenis)) || (nomorId && id !== nomorId)) return;
        no += 1;
        tulis(`id: ${no}\nevent: ${jenis}\ndata: ${JSON.stringify({ jenis, waktu: Math.floor(Date.now() / 1000), nomor_id: id === null ? null : String(id), data })}\n\n`);
      });
      const denyut = setInterval(() => (layananBoleh() ? tulis(": denyut\n\n") : tutup()), DENYUT_MS);
      denyut.unref?.();
      let sudah = false;
      tutup = () => {
        if (sudah) return;
        sudah = true;
        lepas();
        clearInterval(denyut);
        try {
          c.close();
        } catch {
          // sudah ditutup pembaca
        }
      };
      req.signal.addEventListener("abort", () => tutup(), { once: true });
      if (req.signal.aborted) return tutup();
      tulis("retry: 3000\n: tersambung\n\n");
    },
    cancel: () => tutup(),
  });
  return new Response(isi, { headers: { ...k.kepala, "X-Request-Id": k.id, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
}
