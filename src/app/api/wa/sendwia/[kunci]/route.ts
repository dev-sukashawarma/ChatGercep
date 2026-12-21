import { NextResponse } from "next/server";
import { modeMesin } from "@/lib/mode";

/**
 * Webhook SendWia: /api/wa/sendwia/{kunci}. Publik (tanpa cookie, lihat proxy.ts); keabsahan dari X-SendWia-Signature.
 * Kunci milik nomor jalur resmi lewat SendWia (wa-resmi.ts) dilayani dulu; selain itu WhatsApp resmi CRM (crm-wa.ts,
 * hanya di pusat). CRM menulis ke database dulu baru menjawab 200: kalau gagal, SendWia mengirim ulang.
 */
const MAKS_BODY = 512 * 1024;
const kepala = { "Cache-Control": "no-store" };

export async function POST(req: Request, ctx: { params: Promise<{ kunci: string }> }) {
  const { kunci } = await ctx.params;
  if (Number(req.headers.get("content-length") ?? 0) > MAKS_BODY) return NextResponse.json({ ok: false }, { status: 413, headers: kepala });
  const body = await req.text();
  if (body.length > MAKS_BODY) return NextResponse.json({ ok: false }, { status: 413, headers: kepala });
  const tanda = req.headers.get("x-sendwia-signature");
  const { terimaWebhookSendwia } = await import("@/lib/wa-resmi");
  const nomor = await terimaWebhookSendwia(kunci, body, tanda).catch((e) => {
    console.error("[wa-resmi] webhook SendWia gagal:", e instanceof Error ? e.message : e);
    return 500;
  });
  if (nomor !== 404 || modeMesin()) return NextResponse.json({ ok: nomor === 200 }, { status: nomor, headers: kepala });
  const { terimaWebhookCrm } = await import("@/lib/crm-wa");
  const kode = await terimaWebhookCrm(kunci, body, tanda).catch((e) => {
    console.error("[crm-wa] webhook gagal:", e instanceof Error ? e.message : e);
    return 500;
  });
  return NextResponse.json({ ok: kode === 200 }, { status: kode, headers: kepala });
}
