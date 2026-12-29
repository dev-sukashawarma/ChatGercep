import "server-only";
import { db } from "./db";
import {
  type AngkaPeriode,
  type PeriodeTetap,
  type Rentang,
  HARI_RIWAYAT_CHAT,
  PERIODE_TETAP,
  awalWib,
  daftarHari,
  geserHari,
  nomorHari,
  rentangLalu,
  rentangTetap,
} from "./periode-nomor";

/**
 * Statistik satu nomor per periode (halaman detail nomor). Hemat: semua periode tetap dihitung dari DUA query kecil
 * lalu dipilih di klien tanpa permintaan baru; rentang custom = dua query yang sama untuk rentang itu.
 *   - pesan masuk & dibalas AI: tabel stats (satu baris per nomor per tanggal WIB, PK (number_id, tanggal));
 *   - chat & siapa yang menjawab: (percakapan, hari, peran) dari histori pesan, lewat percakapan_nomor_waktu_idx (hanya chat
 *     yang aktif sejak awal rentang) + pesan_chat_percakapan_idx; histori pesan hanya HARI_RIWAYAT_CHAT hari;
 *   - prospek hot/warm/cold: penilaian minat terakhir AI per chat (percakapan.minat, minat_pada), indeks yang sama.
 */

type Sql = Awaited<ReturnType<typeof db>>;

async function barisStat(sql: Sql, numberId: number, dari: string, sampai: string) {
  const baris = await sql<{ tanggal: string; masuk: number; dibalas: number }[]>`
    SELECT to_char(tanggal, 'YYYY-MM-DD') AS tanggal, masuk, dibalas
      FROM stats
     WHERE number_id = ${numberId} AND tanggal BETWEEN ${dari}::date AND ${sampai}::date`;
  return new Map(baris.map((b) => [b.tanggal, b]));
}

interface Aktivitas {
  /** percakapan, nomor hari WIB, peran pengirim (0 pelanggan, 1 AI, 2 admin), chat disaring (spam / dibisukan penyaring). */
  c: number;
  h: number;
  r: number;
  s: boolean;
}

/** Siapa saja yang mengirim pesan di tiap chat per hari WIB dalam rentang (satu baris per chat x hari x peran). */
async function aktivitasChat(sql: Sql, numberId: number, dari: string, sampai: string): Promise<Aktivitas[]> {
  const a = awalWib(dari);
  const z = awalWib(geserHari(sampai, 1));
  return sql<Aktivitas[]>`
    SELECT m.percakapan_id AS c, ((m.waktu + 25200) / 86400)::int AS h, m.peran::int AS r, (p.spam = 1 OR p.prospek IN (2, 3)) AS s
      FROM percakapan p
      JOIN pesan_chat m ON m.percakapan_id = p.id AND m.waktu >= ${a} AND m.waktu < ${z}
     WHERE p.number_id = ${numberId} AND p.terakhir_pada >= ${a}
     GROUP BY 1, 2, 3, 4`;
}

/**
 * Tingkat minat & hari penilaian terakhir tiap chat prospek (prospek = 1, bukan spam) yang dinilai dalam rentang.
 * Lewat percakapan_nomor_waktu_idx: chat yang dinilai sejak `dari` pasti aktif sejak `dari` (terakhir_pada >= minat_pada).
 */
async function minatProspek(sql: Sql, numberId: number, dari: string, sampai: string): Promise<BarisMinat[]> {
  const a = awalWib(dari);
  const z = awalWib(geserHari(sampai, 1));
  return sql<BarisMinat[]>`
    SELECT minat AS m, ((minat_pada + 25200) / 86400)::int AS h,
           CASE WHEN beli_pada >= COALESCE(minat_pada, 0) THEN ((beli_pada + 25200) / 86400)::int END AS b
      FROM percakapan
     WHERE number_id = ${numberId} AND terakhir_pada >= ${a} AND prospek = 1 AND spam <> 1
       AND ((minat IS NOT NULL AND minat_pada >= ${a} AND minat_pada < ${z}) OR (beli_pada >= ${a} AND beli_pada < ${z}))`;
}

/** m = tingkat minat, h = hari dinilai, b = hari menyatakan beli (null bila belum, atau minatnya dinilai lagi sesudah itu). */
interface BarisMinat {
  m: number | null;
  h: number | null;
  b: number | null;
}

const hitungProspek = (baris: BarisMinat[], r: Rentang): Pick<AngkaPeriode, "prospek" | "beli"> => {
  const a = nomorHari(r.dari);
  const z = nomorHari(r.sampai);
  const prospek = { hot: 0, warm: 0, cold: 0 };
  let beli = 0;
  for (const x of baris) {
    if (x.b !== null) {
      if (x.b >= a && x.b <= z) beli += 1;
    } else if (x.h !== null && x.m !== null && x.h >= a && x.h <= z) prospek[x.m >= 2 ? "hot" : x.m === 1 ? "warm" : "cold"] += 1;
  }
  return { prospek, beli };
};

function rakit(r: Rentang, stat: Map<string, { masuk: number; dibalas: number }>, chat: AngkaPeriode["chat"], minat: Pick<AngkaPeriode, "prospek" | "beli">): AngkaPeriode {
  const jumlah = (x: Rentang) =>
    daftarHari(x.dari, x.sampai).reduce((s, t) => ({ masuk: s.masuk + (stat.get(t)?.masuk ?? 0), dibalas: s.dibalas + (stat.get(t)?.dibalas ?? 0) }), { masuk: 0, dibalas: 0 });
  const kini = jumlah(r);
  const lalu = jumlah(rentangLalu(r));
  const hariDeret = r.dari === r.sampai ? daftarHari(geserHari(r.sampai, -6), r.sampai) : daftarHari(r.dari, r.sampai);
  return {
    ...r,
    masuk: kini.masuk,
    dibalas: kini.dibalas,
    masukLalu: lalu.masuk,
    dibalasLalu: lalu.dibalas,
    pelanggan: chat ? chat.ai + chat.admin + chat.belum : null,
    chat,
    ...minat,
    deret: hariDeret.map((t) => ({ tanggal: t, masuk: stat.get(t)?.masuk ?? 0, dibalas: stat.get(t)?.dibalas ?? 0 })),
  };
}

/**
 * Chat pelanggan dalam rentang (ada pesan pelanggan) menurut siapa yang menjawabnya di rentang itu: AI bila ada
 * balasan AI, admin bila hanya dijawab manusia, selain itu belum dijawab (disaring = belum dijawab karena spam /
 * dibisukan penyaring prospek, memang sengaja tidak dijawab AI).
 */
const hitungChat = (baris: Aktivitas[], r: Rentang): NonNullable<AngkaPeriode["chat"]> => {
  const a = nomorHari(r.dari);
  const z = nomorHari(r.sampai);
  const per = new Map<number, { pelanggan: boolean; ai: boolean; admin: boolean; saring: boolean }>();
  for (const b of baris) {
    if (b.h < a || b.h > z) continue;
    const x = per.get(b.c) ?? { pelanggan: false, ai: false, admin: false, saring: b.s };
    if (b.r === 0) x.pelanggan = true;
    else if (b.r === 1) x.ai = true;
    else x.admin = true;
    per.set(b.c, x);
  }
  const hasil = { ai: 0, admin: 0, belum: 0, disaring: 0 };
  for (const x of per.values()) {
    if (!x.pelanggan) continue;
    if (x.ai) hasil.ai += 1;
    else if (x.admin) hasil.admin += 1;
    else {
      hasil.belum += 1;
      if (x.saring) hasil.disaring += 1;
    }
  }
  return hasil;
};

/** Pelanggan chat bisa dihitung bila awal rentang masih di dalam histori pesan. */
const dalamRiwayat = (r: Rentang, hariIni: string): boolean => r.dari >= geserHari(hariIni, -(HARI_RIWAYAT_CHAT - 1));

/** Angka kelima periode tetap sekaligus (dua query). */
export async function angkaPeriodeTetap(numberId: number, hariIni: string): Promise<Record<PeriodeTetap, AngkaPeriode>> {
  const sql = await db();
  const rentang = Object.fromEntries(PERIODE_TETAP.map((p) => [p, rentangTetap(p, hariIni)])) as Record<PeriodeTetap, Rentang>;
  // Paling awal yang dibutuhkan: pembanding 30 hari / bulan ini, dan deret 7 hari untuk "kemarin".
  const awal = [...Object.values(rentang).map((r) => rentangLalu(r).dari), geserHari(hariIni, -7)].sort()[0];
  // Histori chat: 30 hari terakhir sudah mencakup semua periode tetap yang masih di dalam histori.
  const awalMinat = [rentang["30"].dari, rentang.bulan.dari].sort()[0];
  const [stat, aktivitas, minat] = await Promise.all([
    barisStat(sql, numberId, awal, hariIni),
    aktivitasChat(sql, numberId, rentang["30"].dari, hariIni),
    minatProspek(sql, numberId, awalMinat, hariIni),
  ]);
  return Object.fromEntries(
    PERIODE_TETAP.map((p) => [
      p,
      rakit(rentang[p], stat, dalamRiwayat(rentang[p], hariIni) ? hitungChat(aktivitas, rentang[p]) : null, hitungProspek(minat, rentang[p])),
    ]),
  ) as Record<PeriodeTetap, AngkaPeriode>;
}

/** Angka rentang custom (sudah diperiksa periksaCustom). */
export async function angkaRentang(numberId: number, r: Rentang, hariIni: string): Promise<AngkaPeriode> {
  const sql = await db();
  const pakaiChat = dalamRiwayat(r, hariIni);
  const [stat, aktivitas, minat] = await Promise.all([
    // Pembanding + deret 7 hari bila rentangnya satu hari.
    barisStat(sql, numberId, [rentangLalu(r).dari, geserHari(r.sampai, -6)].sort()[0], r.sampai),
    pakaiChat ? aktivitasChat(sql, numberId, r.dari, r.sampai) : Promise.resolve([]),
    minatProspek(sql, numberId, r.dari, r.sampai),
  ]);
  return rakit(r, stat, pakaiChat ? hitungChat(aktivitas, r) : null, hitungProspek(minat, r));
}

/** Angka Beranda satu nomor: chat pelanggan 7 hari terakhir, siapa yang menjawab hari ini, dan status prospek hari ini. */
export interface AngkaBeranda {
  /** Chat pelanggan per hari (jumlah orang yang mengirim pesan hari itu), terlama dulu; yang terakhir = hari ini. */
  chat: { tanggal: string; jumlah: number }[];
  ai: number;
  admin: number;
  hot: number;
  warm: number;
  cold: number;
  beli: number;
}

/**
 * Dua agregasi di database lewat percakapan_nomor_waktu_idx + pesan_chat_percakapan_idx (hanya chat yang aktif dalam 7
 * hari); paling banyak 8 baris kembali. Aturan hitungnya sama dengan laporan per periode di atas; chat spam dan yang
 * dibisukan penyaring tidak dihitung karena memang sengaja tidak dijawab.
 */
export async function angkaBeranda(numberId: number, hariIni: string): Promise<AngkaBeranda> {
  const sql = await db();
  const hari = daftarHari(geserHari(hariIni, -6), hariIni);
  const awal = awalWib(hari[0]);
  const kini = awalWib(hariIni);
  const [perHari, [minat]] = await Promise.all([
    sql<{ h: number; chat: number; ai: number; admin: number }[]>`
      SELECT h, COUNT(*)::int AS chat, COUNT(*) FILTER (WHERE ai)::int AS ai, COUNT(*) FILTER (WHERE NOT ai AND admin)::int AS admin
        FROM (SELECT ((m.waktu + 25200) / 86400)::int AS h, bool_or(m.peran = 0) AS pelanggan, bool_or(m.peran = 1) AS ai, bool_or(m.peran = 2) AS admin
                FROM percakapan p
                JOIN pesan_chat m ON m.percakapan_id = p.id AND m.waktu >= ${awal}
               WHERE p.number_id = ${numberId} AND p.terakhir_pada >= ${awal} AND p.spam <> 1 AND p.prospek NOT IN (2, 3)
               GROUP BY p.id, 1) x
       WHERE pelanggan
       GROUP BY h`,
    sql<Pick<AngkaBeranda, "hot" | "warm" | "cold" | "beli">[]>`
      SELECT COUNT(*) FILTER (WHERE beli)::int AS beli,
             COUNT(*) FILTER (WHERE NOT beli AND nilai AND minat >= 2)::int AS hot,
             COUNT(*) FILTER (WHERE NOT beli AND nilai AND minat = 1)::int AS warm,
             COUNT(*) FILTER (WHERE NOT beli AND nilai AND minat = 0)::int AS cold
        FROM (SELECT minat, minat IS NOT NULL AND minat_pada >= ${kini} AS nilai,
                     COALESCE(beli_pada >= ${kini} AND beli_pada >= COALESCE(minat_pada, 0), false) AS beli
                FROM percakapan
               WHERE number_id = ${numberId} AND terakhir_pada >= ${kini} AND prospek = 1 AND spam <> 1) x`,
  ]);
  const per = new Map(perHari.map((x) => [x.h, x]));
  const ini = per.get(nomorHari(hariIni));
  return { chat: hari.map((t) => ({ tanggal: t, jumlah: per.get(nomorHari(t))?.chat ?? 0 })), ai: ini?.ai ?? 0, admin: ini?.admin ?? 0, ...minat };
}
