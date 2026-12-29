import "server-only";
import { db, sekarang } from "./db";
import { tidakPerluJawab } from "./prospek-def";

/**
 * Chat yang menunggu jawaban pemilik: pesan terakhirnya dari pelanggan dan belum dibalas AI maupun manusia. Dipakai daftar
 * di Beranda dan angka merah di menu Chat, jadi keduanya selalu memakai ukuran yang sama.
 *
 * Tidak dihitung: spam & chat yang dibisukan penyaring (memang sengaja tidak dijawab), ucapan penutup ("ok makasih"),
 * chat yang baru saja masuk (AI masih punya kesempatan menjawab), dan yang sudah lebih lama dari UMUR_MENUNGGU_DTK.
 * Hemat: satu Index Scan percakapan_nomor_waktu_idx per nomor, tanpa menyentuh pesan_chat.
 */
export const UMUR_MENUNGGU_DTK = 3 * 86400;
export const JEDA_MENUNGGU_DTK = 180;
/** Paling banyak dibaca per nomor (nomor ramai tidak menghabiskan jatah nomor sepi); di atas 50 menu menulis "50+". */
const BATAS = 60;

export interface Menunggu {
  id: number;
  number_id: number;
  telepon: string | null;
  nama: string | null;
  cuplikan: string;
  terakhir_pada: number;
}

export async function daftarMenunggu(numberIds: number[]): Promise<Menunggu[]> {
  if (!numberIds.length) return [];
  const sql = await db();
  const kini = sekarang();
  const baris = await sql<Menunggu[]>`
    SELECT p.*
      FROM unnest(${numberIds}::int[]) AS n(id)
     CROSS JOIN LATERAL (
       SELECT id, number_id, telepon, nama, cuplikan, terakhir_pada
         FROM percakapan
        WHERE number_id = n.id AND terakhir_pada BETWEEN ${kini - UMUR_MENUNGGU_DTK} AND ${kini - JEDA_MENUNGGU_DTK}
          AND pengirim_akhir = 0 AND spam <> 1 AND prospek NOT IN (2, 3)
        ORDER BY terakhir_pada DESC, id DESC
        LIMIT ${BATAS}) p
     ORDER BY p.terakhir_pada DESC, p.id DESC`;
  return baris.filter((b) => !tidakPerluJawab(b.cuplikan));
}

const UMUR_MEMO_MS = 30_000;
const g = globalThis as unknown as { __waMenunggu?: Map<number, { at: number; nilai: Record<number, number> }> };

/** Jumlah chat menunggu per nomor untuk polling status (tiap 20 dtk): query-nya paling sering 30 detik sekali per akun. */
export async function jumlahMenunggu(userId: number, numberIds: number[]): Promise<Record<number, number>> {
  const memo = (g.__waMenunggu ??= new Map());
  const ada = memo.get(userId);
  if (ada && Date.now() - ada.at < UMUR_MEMO_MS) return ada.nilai;
  const nilai: Record<number, number> = {};
  for (const b of await daftarMenunggu(numberIds)) nilai[b.number_id] = (nilai[b.number_id] ?? 0) + 1;
  if (memo.size > 500) for (const [k, v] of memo) if (Date.now() - v.at >= UMUR_MEMO_MS) memo.delete(k);
  memo.set(userId, { at: Date.now(), nilai });
  return nilai;
}
