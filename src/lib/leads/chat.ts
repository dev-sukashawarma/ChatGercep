import "server-only";
import { db } from "../db";
import { type DataKiriman, cocokPembuka, teksPembuka } from "../konteks-luar-def";
import type { PeranPesan } from "../percakapan";
import type { KodeLeads, StatusLead } from "./def";

/** Chat satu lead untuk admin: pembuka persis seperti yang diterimanya, lalu percakapannya dengan AI / admin. */
export interface PesanLead {
  id: string;
  /** Pembuka = template yang kita kirim lebih dulu; selain itu lihat PeranPesan. */
  peran: PeranPesan | "pembuka";
  teks: string;
  waktu: number;
  /** Hanya pembuka: 2 terkirim, 3 sampai, 4 dibaca; null = belum pasti terkirim. */
  ack?: number | null;
}
export interface ChatLead {
  id: number;
  nama: string;
  telepon: string;
  status: StatusLead;
  templat: KodeLeads | null;
  pesan: PesanLead[];
}
const MAKS_PESAN = 100;

export async function chatLead(id: number): Promise<ChatLead | null> {
  const sql = await db();
  const [l] = await sql<(Omit<ChatLead, "pesan"> & { ack: number | null; waId: string | null })[]>`
    SELECT id, nama, telepon, status, templat, ack, wa_id AS "waId" FROM leads WHERE id = ${id}`;
  if (!l) return null;
  // Hanya chat di nomor yang menyapa lead ini (nomor CS ChatGerCep), bukan nomor pengguna lain yang kebetulan pernah dihubunginya.
  const { nomorLeads } = await import("./leads");
  const n = await nomorLeads();
  const { ack, waId, ...lead } = l;
  if (!n) return { ...lead, pesan: [] };
  const [kiriman, chat] = await Promise.all([
    sql<{ id: number; teks: string; data: DataKiriman; waktu: number; pesanId: string | null; terkirim: boolean }[]>`
      SELECT id, teks, data, COALESCE(pada, dibuat) AS waktu, pesan_id AS "pesanId", status = 1 AS terkirim FROM kiriman_luar
       WHERE number_id = ${n.id} AND telepon = ${l.telepon} AND sumber = 'maps' AND status <> 2 ORDER BY dibuat DESC, id DESC LIMIT 5`,
    sql<{ id: number; peran: PeranPesan; teks: string; waktu: number }[]>`
      SELECT m.id, m.peran, m.teks, m.waktu FROM percakapan p
       CROSS JOIN LATERAL (SELECT id, peran, teks, waktu FROM pesan_chat WHERE percakapan_id = p.id ORDER BY id DESC LIMIT ${MAKS_PESAN}) m
       WHERE p.number_id = ${n.id} AND p.telepon = ${l.telepon} ORDER BY m.id DESC LIMIT ${MAKS_PESAN}`,
  ]);
  // Begitu lead membalas, pembukanya ikut tertulis di histori chat (catatPembuka): cukup tampil sekali.
  const sama = (teks: string) => kiriman.some((k) => cocokPembuka(teks, k.teks) || cocokPembuka(teks, teksPembuka({ ...k.data, teks: k.teks })));
  // Urutan yang sama detiknya dijaga: keduanya dibaca dari yang terbaru, pembuka selalu mendahului balasannya.
  const pesan: PesanLead[] = [
    // Pesan yang lebih baru sudah sampai = yang sebelumnya juga, jadi hanya kiriman terakhir yang memakai ack-nya sendiri.
    ...kiriman.reverse().map((k) => ({ id: `k${k.id}`, peran: "pembuka" as const, teks: k.teks, waktu: k.waktu, ack: !k.terkirim ? null : k.pesanId === waId ? ack : 3 })),
    ...chat.reverse().filter((m) => m.peran === 0 || !sama(m.teks)).map((m) => ({ ...m, id: `p${m.id}` })),
  ];
  return { ...lead, pesan: pesan.sort((a, b) => a.waktu - b.waktu) };
}
