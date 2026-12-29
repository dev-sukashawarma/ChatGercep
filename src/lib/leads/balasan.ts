import "server-only";
import { db } from "../db";
import { POLA_STOP, POLA_STOP_PENDEK } from "../followup-def";

/**
 * Lead dari Google Maps membalas pembukanya. Dipanggil jembatan (bridge.ts) hanya untuk chat yang punya pembuka terdaftar;
 * terpisah dari leads.ts supaya jembatan tidak mengimpor mesin pencari & pengirimnya. "Stop" bersifat permanen.
 */
export async function catatBalasanLead(telepon: string, teks: string, waktu: number): Promise<void> {
  const isi = teks.replace(/\s+/g, " ").trim();
  const stop = /^\W*(stop|berhenti|unsubscribe)\W*$/i.test(isi) || (isi.length <= 200 && (POLA_STOP.test(isi) || POLA_STOP_PENDEK.test(isi)));
  const sql = await db();
  await sql`
    UPDATE leads SET status = CASE WHEN ${stop} THEN 'stop' WHEN status = 'stop' THEN status ELSE 'dibalas' END, antre_pada = NULL,
           balas_pada = COALESCE(balas_pada, ${waktu}::bigint), balasan = ${isi.slice(0, 200) || "(lampiran)"}
     WHERE telepon = ${telepon} AND (kirim_n > 0 OR status = 'mengirim')`;
}
