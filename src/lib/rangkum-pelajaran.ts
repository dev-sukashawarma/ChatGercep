import "server-only";
import { tanyaAi } from "./ai";
import { belajarPintar } from "./belajar-pintar";
import { db, sekarang, transaksi } from "./db";
import { antreBelajar } from "./gaya-admin";
import { konteksPengetahuan } from "./knowledge";
import { aiUntukAkun } from "./langganan";
import { fiturBoleh } from "./mesin/lisensi";
import { embedBanyak } from "./ml/embed";
import { nomorById, semuaNomor } from "./numbers";
import { STATUS_INTI, segarkanInti } from "./pelajaran-inti";
import { ARTI_SAMA, type BahanPelajaran, type CalonInti, PER_KELOMPOK, SISTEM_PERIKSA, SISTEM_RANGKUM, type TolakInti, VERSI_RANGKUM, alasanSaring, susunBahan, susunPeriksa, uraiPutusan, uraiRangkuman } from "./rangkum-def";
import { skala } from "./skala-waktu";

/**
 * Tiap malam, balasan admin yang baru dirangkum AI menjadi tanya-jawab umum. Tiga lapis pemeriksaan sebelum dipakai:
 * bahan disaring di kode, hasilnya diperiksa di kode (kutipan & angka wajib ada di balasan admin), lalu AI kedua kali
 * membandingkannya dengan Informasi Usaha. Yang tidak lolos disimpan beserta alasannya, tidak pernah dipakai.
 *
 * Hemat: hanya balasan yang belum pernah dirangkum, minimal MIN_BARU, dua panggilan AI per PER_KELOMPOK balasan, paling
 * banyak MAKS_KELOMPOK per malam per nomor (sisanya malam berikutnya).
 */
const MIN_BARU = 3;
const MAKS_KELOMPOK = 6;
const MAKS_AKTIF = 150;
const MAKS_DITOLAK = 60;
const JAM_WIB = 3;

export interface HasilRangkum {
  bahan: number;
  jadi: number;
  ditolak: number;
}

export async function rangkumNomor(numberId: number, paksa = false): Promise<HasilRangkum | null> {
  const nomor = await nomorById(numberId);
  if (!nomor?.belajar || !fiturBoleh("belajar") || !(await belajarPintar(numberId))) return null;
  // Gaya dulu: di situ chat dipilah pelanggan / internal, dan chat internal tidak boleh ikut dirangkum.
  await antreBelajar(numberId);
  const sql = await db();
  // Cara merangkum berubah (VERSI_RANGKUM): mulai dari awal, hasil lama diganti begitu rangkuman barunya ada.
  const [lalu] = await sql<{ sampai: number; sampai_id: number }[]>`SELECT sampai, sampai_id FROM pelajaran_rangkum WHERE number_id = ${numberId} AND versi = ${VERSI_RANGKUM}`;
  const maks = PER_KELOMPOK * MAKS_KELOMPOK;
  // Pertama kali: mulai dari balasan terbaru (yang lama sering sudah basi), selebihnya dilanjutkan urut waktu.
  const baru = await sql<(BahanPelajaran & { terakhir_pada: number })[]>`SELECT * FROM (
    SELECT p.id, p.pertanyaan, p.jawaban, p.terakhir_pada FROM pelajaran p LEFT JOIN percakapan c ON c.id = p.percakapan_id
     WHERE p.number_id = ${numberId} AND (p.terakhir_pada, p.id) > (${lalu?.sampai ?? 0}, ${lalu?.sampai_id ?? 0}) AND c.pihak IS DISTINCT FROM 2
     ORDER BY p.terakhir_pada ${lalu ? sql`ASC` : sql`DESC`}, p.id ${lalu ? sql`ASC` : sql`DESC`} LIMIT ${maks * 3}) x ORDER BY terakhir_pada, id`;
  const lolos = baru.filter((p) => !alasanSaring(p));
  const layak = lalu ? lolos.slice(0, maks) : lolos.slice(-maks);
  const habis = !lalu || lolos.length <= maks;
  const catat = (akhir: { terakhir_pada: number; id: number } | undefined) => sql`
    INSERT INTO pelajaran_rangkum(number_id, pada, sampai, sampai_id, versi) VALUES (${numberId}, ${sekarang()}, ${akhir?.terakhir_pada ?? lalu?.sampai ?? 0}, ${akhir?.id ?? lalu?.sampai_id ?? 0}, ${VERSI_RANGKUM})
    ON CONFLICT (number_id) DO UPDATE SET pada = EXCLUDED.pada, sampai = EXCLUDED.sampai, sampai_id = EXCLUDED.sampai_id, versi = EXCLUDED.versi`;
  if (layak.length < (paksa ? 1 : MIN_BARU)) {
    await catat(undefined);
    return { bahan: layak.length, jadi: 0, ditolak: 0 };
  }

  const ai = await aiUntukAkun(nomor.user_id);
  let ke = 0;
  const tanya = async (sistem: string, pesan: string): Promise<string> =>
    (await tanyaAi({ sessionId: `rangkum-${numberId}-${Date.now()}-${++ke}`, sistem, pesan, paksa: { penyedia: ai.penyedia }, cadanganHermes: ai.cadanganHermes, maksToken: 4_000, tanpaSoul: true, timeoutMs: 120_000 })).teks;
  const hasil: HasilRangkum = { bahan: 0, jadi: 0, ditolak: 0 };
  for (let i = 0; i < layak.length; i += PER_KELOMPOK) {
    const bagian = layak.slice(i, i + PER_KELOMPOK);
    const peta = new Map(bagian.map((p) => [p.id, p]));
    const r = uraiRangkuman(await tanya(SISTEM_RANGKUM, susunBahan(bagian)), peta);
    // Jawaban AI rusak: kelompok ini dan sesudahnya dicoba lagi malam berikutnya, tidak dilewati diam-diam.
    if (!r) throw new Error("rangkuman AI tidak terbaca");
    let sah: CalonInti[] = [];
    const tolak = [...r.tolak];
    if (r.calon.length) {
      const resmi = await Promise.all(r.calon.map((c) => konteksPengetahuan(numberId, c.tanya).then((k) => k.teks, () => "")));
      const p = uraiPutusan(await tanya(SISTEM_PERIKSA, susunPeriksa(r.calon, peta, resmi)), r.calon);
      if (!p) throw new Error("putusan pemeriksa tidak terbaca");
      sah = p.sah;
      tolak.push(...p.tolak);
    }
    await simpan(numberId, sah, tolak, !lalu && i === 0);
    await catat(i + PER_KELOMPOK >= layak.length && habis ? baru.at(-1) : bagian.at(-1));
    hasil.bahan += bagian.length;
    hasil.jadi += sah.length;
    hasil.ditolak += tolak.length;
  }
  console.info(`[belajar] nomor ${numberId}: ${hasil.bahan} balasan admin dirangkum, ${hasil.jadi} tanya-jawab dipakai, ${hasil.ditolak} ditolak pemeriksa`);
  return hasil;
}

/** Pertanyaan yang maksudnya sama menggantikan yang lama; yang diubah atau dimatikan pemilik tidak pernah ditimpa. */
async function simpan(numberId: number, sah: CalonInti[], tolak: TolakInti[], dariAwal: boolean): Promise<void> {
  const kini = sekarang();
  const sql = await db();
  if (dariAwal) await sql`DELETE FROM pelajaran_inti WHERE number_id = ${numberId} AND status <> ${STATUS_INTI.dimatikan} AND NOT diubah`;
  const ada = [...(await sql<{ id: number; tanya: string; status: number; diubah: boolean; sumber: number[] }[]>`SELECT id, tanya, status, diubah, sumber FROM pelajaran_inti WHERE number_id = ${numberId}`)];
  const [vAda, vBaru] = await Promise.all([embedBanyak(ada.map((a) => a.tanya), "query"), embedBanyak([...sah, ...tolak].map((c) => c.tanya), "query")]);
  // Dibuat dari balasan yang sama dengan jawaban yang sudah diubah / dimatikan pemilik = hal yang sama, walau pertanyaannya ditulis lain.
  const diputuskan = ada.filter((a) => a.diubah || a.status === STATUS_INTI.dimatikan);
  const kembar = ({ tanya, sumber }: { tanya: string; sumber: number[] }, v: Float32Array | null) =>
    diputuskan.find((a) => sumber.length > 0 && sumber.filter((s) => a.sumber.includes(s)).length * 2 >= sumber.length) ??
    ada.find((a, i) => {
      if (a.tanya.toLowerCase() === tanya.toLowerCase()) return true;
      const w = vAda[i];
      if (!v || !w) return false;
      let s = 0;
      for (let j = 0; j < v.length; j++) s += v[j] * w[j];
      return s >= ARTI_SAMA;
    });
  await transaksi(async (tx) => {
    for (const [i, c] of sah.entries()) {
      const k = kembar(c, vBaru[i]);
      if (k?.status === STATUS_INTI.dimatikan) continue;
      if (k?.diubah) await tx`UPDATE pelajaran_inti SET sumber = ARRAY(SELECT DISTINCT x FROM unnest(sumber || ${c.sumber}::int[]) x) WHERE id = ${k.id}`;
      else if (k)
        await tx`UPDATE pelajaran_inti SET tanya = ${c.tanya}, jawab = ${c.jawab}, status = ${STATUS_INTI.aktif}, alasan = NULL, diperbarui = ${kini},
                        sumber = ARRAY(SELECT DISTINCT x FROM unnest(sumber || ${c.sumber}::int[]) x) WHERE id = ${k.id}`;
      else await tx`INSERT INTO pelajaran_inti(number_id, tanya, jawab, status, sumber, dibuat, diperbarui) VALUES (${numberId}, ${c.tanya}, ${c.jawab}, ${STATUS_INTI.aktif}, ${c.sumber}::int[], ${kini}, ${kini})`;
    }
    for (const [i, c] of tolak.entries())
      if (!kembar(c, vBaru[sah.length + i]))
        await tx`INSERT INTO pelajaran_inti(number_id, tanya, jawab, status, alasan, sumber, dibuat, diperbarui) VALUES (${numberId}, ${c.tanya}, ${c.jawab}, ${STATUS_INTI.ditolak}, ${c.alasan}, ${c.sumber}::int[], ${kini}, ${kini})`;
    // Tetap ramping: yang paling jarang dipakai dan paling lama dibuang dulu.
    await tx`DELETE FROM pelajaran_inti WHERE id IN (SELECT id FROM pelajaran_inti WHERE number_id = ${numberId} AND status = ${STATUS_INTI.aktif} ORDER BY diubah DESC, dipakai_n DESC, diperbarui DESC, id DESC OFFSET ${MAKS_AKTIF})`;
    await tx`DELETE FROM pelajaran_inti WHERE id IN (SELECT id FROM pelajaran_inti WHERE number_id = ${numberId} AND status = ${STATUS_INTI.ditolak} ORDER BY id DESC OFFSET ${MAKS_DITOLAK})`;
  });
  segarkanInti(numberId);
}

const g = globalThis as unknown as { __waRangkum?: { timer: ReturnType<typeof setInterval> | null; hari: string; jalan: boolean } };
const st = (g.__waRangkum ??= { timer: null, hari: "", jalan: false });

/** Satu per satu; kegagalan satu nomor dicatat dan dicoba lagi malam berikutnya. `perdana`: hanya yang belum pernah. */
async function rangkumSemua(perdana: boolean): Promise<void> {
  if (st.jalan) return;
  st.jalan = true;
  try {
    const sql = await db();
    const pernah = new Set((await sql<{ id: number }[]>`SELECT number_id AS id FROM pelajaran_rangkum WHERE versi = ${VERSI_RANGKUM}`).map((x) => x.id));
    for (const n of await semuaNomor())
      if (n.belajar && (!perdana || !pernah.has(n.id)) && (await belajarPintar(n.id)))
        await rangkumNomor(n.id).catch((e) => console.warn(`[belajar] nomor ${n.id} gagal dirangkum:`, e instanceof Error ? e.message : e));
  } finally {
    st.jalan = false;
  }
}

/** Tiap malam pukul 03.00 WIB (sesudah ujian ML pukul 02.00); nomor yang belum pernah dirangkum dikerjakan saat server mulai. */
export function mulaiRangkum(): void {
  if (st.timer) return;
  const jalan = (perdana: boolean) => void rangkumSemua(perdana).catch((e) => console.warn("[belajar] gagal:", e instanceof Error ? e.message : e));
  setTimeout(() => jalan(true), skala(120_000)).unref?.();
  st.timer = setInterval(() => {
    const wib = new Date(Date.now() + 7 * 3600_000);
    const hari = wib.toISOString().slice(0, 10);
    if (wib.getUTCHours() !== JAM_WIB || st.hari === hari) return;
    st.hari = hari;
    jalan(false);
  }, 15 * 60_000);
  st.timer.unref?.();
}
