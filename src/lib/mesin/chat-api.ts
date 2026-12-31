import "server-only";
import type { NextResponse } from "next/server";
import { db } from "../db";
import type { Nomor } from "../numbers";
import { type ItemPercakapan, ambilPesanPercakapan } from "../percakapan";
import { infoSesi } from "../wa";
import { type Konteks, galat, idJalur, nomorAtau404 } from "./api";

/** Bagian bersama endpoint /nomor/{id}/percakapan/{pid}/...: nomor + percakapannya + alamat WhatsApp lawan bicara. */
export async function chatAtauGalat(p: { id: string; pid: string }, k: Konteks, o: { terhubung?: boolean } = {}): Promise<{ n: Nomor; p: ItemPercakapan; alamat: string | null } | NextResponse> {
  const n = await nomorAtau404(p.id, k);
  if (n instanceof Response) return n;
  const pid = idJalur(p.pid);
  const h = pid ? await ambilPesanPercakapan(n.id, pid, { batas: 1 }) : null;
  if (!h || !pid) return galat("tidak_ditemukan", "Percakapan tidak ditemukan.", k.id, k.kepala);
  if (o.terhubung && infoSesi(n.sesi).status !== "WORKING") return galat("nomor_belum_terhubung", "Nomor belum terhubung ke WhatsApp.", k.id, k.kepala);
  const sql = await db();
  const [a] = await sql<{ alamat: string | null }[]>`SELECT alamat FROM percakapan WHERE id = ${pid}`;
  return { n, p: h.percakapan, alamat: a?.alamat ?? (h.percakapan.telepon ? `${h.percakapan.telepon}@s.whatsapp.net` : null) };
}

/** Pesan di percakapan ini yang id WhatsApp-nya diketahui (untuk dikutip / diberi reaksi). null = tidak ada. */
export async function pesanWa(percakapanId: number, pesanId: unknown): Promise<{ waId: string | null; peran: number; teks: string } | null> {
  const id = idJalur(String(pesanId ?? ""));
  if (!id) return null;
  const sql = await db();
  const [m] = await sql<{ wa_id: string | null; peran: number; teks: string }[]>`SELECT wa_id, peran, teks FROM pesan_chat WHERE id = ${id} AND percakapan_id = ${percakapanId}`;
  return m ? { waId: m.wa_id, peran: m.peran, teks: m.teks } : null;
}
export const TANPA_ID_WA = "Pesan ini belum punya id WhatsApp (pesan lama, atau balasan yang dikirim lewat API).";
