import "server-only";
import { db } from "./db";

/**
 * Tambahan untuk Ringkasan panel admin: pendaftar per hari sejak awal tahun atau 30 hari terakhir (mana yang lebih awal), dan
 * antrean pengembalian dana. Dua agregasi kecil; hasilnya dimemo semenit karena halaman ini sering dibuka ulang.
 */
export interface RingkasanAdmin {
  /** Kunci YYYY-MM-DD (WIB) -> jumlah akun pengguna baru. */
  daftar: Record<string, number>;
  pengembalian: { jumlah: number; tertua: number | null };
}

const g = globalThis as unknown as { __waRingkasanAdmin?: { at: number; nilai: Promise<RingkasanAdmin> } };

export function ringkasanAdmin(): Promise<RingkasanAdmin> {
  const memo = g.__waRingkasanAdmin;
  if (memo && Date.now() - memo.at < 60_000) return memo.nilai;
  const nilai = (async () => {
    const sql = await db();
    const [daftar, [p]] = await Promise.all([
      sql<{ t: string; n: number }[]>`
        SELECT to_char(to_timestamp(created_at) AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS t, COUNT(*)::int AS n
          FROM users
         WHERE peran = 'user' AND created_at >= LEAST(extract(epoch FROM date_trunc('year', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta'), extract(epoch FROM now()) - 31 * 86400)
         GROUP BY 1`,
      sql<{ jumlah: number; tertua: number | null }[]>`SELECT COUNT(*)::int AS jumlah, MIN(dibuat) AS tertua FROM pengembalian_dana WHERE status IN ('menunggu', 'diproses', 'gagal')`,
    ]);
    return { daftar: Object.fromEntries(daftar.map((x) => [x.t, x.n])), pengembalian: { jumlah: p.jumlah, tertua: p.tertua } };
  })();
  g.__waRingkasanAdmin = { at: Date.now(), nilai };
  nilai.catch(() => (g.__waRingkasanAdmin = undefined));
  return nilai;
}
