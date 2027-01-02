import "server-only";
import { db, sekarang } from "./db";
import { type DataPelanggan, rapikanPelanggan } from "./pelanggan-def";

/** Pesanan & pesan otomatis per pembeli, dikirim aplikasi toko setiap berubah. Dibaca lewat kunci utama, sekali per balasan. */
export async function pelangganUntuk(numberId: number, telepon: string | null | undefined): Promise<DataPelanggan | null> {
  if (!telepon) return null;
  const sql = await db();
  const [r] = await sql<{ data: Record<string, unknown> }[]>`SELECT data FROM konteks_pelanggan WHERE number_id = ${numberId} AND telepon = ${telepon}`;
  return r ? rapikanPelanggan(r.data) : null;
}

/** Simpan banyak pembeli sekaligus (satu pernyataan). Yang tidak punya pesanan maupun pesan lagi dihapus. */
export async function simpanPelanggan(numberId: number, daftar: ReadonlyMap<string, DataPelanggan>): Promise<{ disimpan: number; dihapus: number }> {
  const isi = [...daftar].filter(([, d]) => d.pesanan.length || d.tagihan.length || d.pesan.length).map(([telepon, data]) => ({ telepon, data }));
  const kosong = [...daftar].filter(([, d]) => !d.pesanan.length && !d.tagihan.length && !d.pesan.length).map(([t]) => t);
  const sql = await db();
  if (isi.length)
    await sql`
      INSERT INTO konteks_pelanggan (number_id, telepon, data, diperbarui)
      SELECT ${numberId}, x.telepon, x.data, ${sekarang()} FROM jsonb_to_recordset(${sql.json(isi as never)}) AS x(telepon text, data jsonb)
      ON CONFLICT (number_id, telepon) DO UPDATE SET data = EXCLUDED.data, diperbarui = EXCLUDED.diperbarui`;
  const dihapus = kosong.length ? (await sql`DELETE FROM konteks_pelanggan WHERE number_id = ${numberId} AND telepon = ANY(${kosong})`).count : 0;
  return { disimpan: isi.length, dihapus };
}
