import "server-only";
import { awalHariWib } from "../crm-def";
import { type Sql, db, sekarang, transaksi } from "../db";
import { jalurSesi } from "../wa";
import { BATAS_GOOGLE_BULAN, JENIS_USAHA, type JenisUsaha, type SetelanLeads, type StatusLead, jenisUsaha, skorCocok } from "./def";
import { jamWib, nomorLeads, pakaiGoogle, setelanLeads } from "./leads";
import { GalatMaps, KOTA, type Kota, type UsahaMaps, cariSekali, kunciMaps } from "./maps";

/**
 * Pencarian otomatis harian: tiap hari sekian usaha (bawaan 3) ditawari tanpa ditunggui. Jenis usaha dan kotanya acak
 * dari seluruh Indonesia, tiap lead di hari yang sama dari daerah berbeda, lalu dari hasil Google diambil satu yang
 * paling cocok (skorCocok). Pengirimannya memakai antrean yang sama (putaranKirim di leads.ts).
 *
 *   - Target dihitung dari yang masih antre + yang sudah disapa hari ini, jadi gangguan sehari tidak menumpuk besoknya
 *     dan restart tidak menambah kiriman. Yang gagal diganti usaha lain, paling banyak sebanyak targetnya.
 *   - Hemat: satu permintaan Google per calon, dan setelah target terpenuhi hanya satu query tiap 10 menit di jam kirim.
 */
const JEDA_CEK_MS = 10 * 60_000;
const JEDA_GALAT_MS = 30 * 60_000;
const INGAT_KOTA_HARI = 30;

export type Daerah = "Jawa" | "Sumatra" | "Kalimantan" | "Sulawesi" | "Bali & Nusa Tenggara" | "Maluku & Papua";
/** Peluang tiap daerah terpilih: mengikuti banyaknya usaha, tapi luar Jawa tetap sering kebagian. */
const BOBOT: Record<Daerah, number> = { Jawa: 40, Sumatra: 22, Kalimantan: 12, Sulawesi: 12, "Bali & Nusa Tenggara": 9, "Maluku & Papua": 5 };
export function daerahKota({ lat, lng }: Pick<Kota, "lat" | "lng">): Daerah {
  if (lng >= 125.8 && (lat < -2 || lng >= 127)) return "Maluku & Papua";
  if (lat < -8.05 && lng >= 114.42) return "Bali & Nusa Tenggara";
  if (lng >= 118.7) return "Sulawesi";
  if (lng >= 108.8 && lat > -4.6) return "Kalimantan";
  return (lng < 106.2 && lat > -5.95) || (lng < 108.8 && lat > -3.5) ? "Sumatra" : "Jawa";
}
const PER_DAERAH = new Map<Daerah, Kota[]>();
for (const k of KOTA) PER_DAERAH.set(daerahKota(k), [...(PER_DAERAH.get(daerahKota(k)) ?? []), k]);

export interface Riwayat {
  jenis: string | null;
  kota: string | null;
  dibuat: number;
}
const satu = <T>(a: readonly T[], acak: () => number): T => a[Math.min(a.length - 1, Math.floor(acak() * a.length))];

/** Jenis usaha & kota berikutnya. Jenis yang paling lama tidak dipakai didahulukan; kota tidak diulang dalam 30 hari. */
export function pilihSasaran(riwayat: readonly Riwayat[], awalHari: number, acak: () => number = Math.random): { jenis: JenisUsaha; kota: Kota; daerah: Daerah } {
  const terakhir = new Map<string, number>();
  for (const r of riwayat) if (r.jenis) terakhir.set(r.jenis, Math.max(terakhir.get(r.jenis) ?? 0, r.dibuat));
  const urut = [...JENIS_USAHA].sort((a, b) => (terakhir.get(a.kode) ?? 0) - (terakhir.get(b.kode) ?? 0));
  const jenis = satu(urut.slice(0, Math.ceil(urut.length / 2)), acak);

  const kotaIni = new Set(riwayat.map((r) => r.kota));
  const daerahHariIni = new Set(riwayat.filter((r) => r.dibuat >= awalHari).flatMap((r) => KOTA.filter((k) => k.nama === r.kota).map(daerahKota)));
  const semua = [...PER_DAERAH.keys()];
  const sisa = semua.filter((d) => !daerahHariIni.has(d));
  const calon = sisa.length ? sisa : semua;
  let undi = acak() * calon.reduce((n, d) => n + BOBOT[d], 0);
  const daerah = calon.find((d) => (undi -= BOBOT[d]) < 0) ?? calon[0];
  const kota = PER_DAERAH.get(daerah)!;
  const segar = kota.filter((k) => !kotaIni.has(k.nama));
  return { jenis, kota: satu(segar.length ? segar : kota, acak), daerah };
}

interface Memori {
  jalan: boolean;
  /** Pemeriksaan berikutnya (ms). */
  pada: number;
}
const g = globalThis as unknown as { __leadsOtomatis?: Memori };
const m: Memori = (g.__leadsOtomatis ??= { jalan: false, pada: 0 });
/** Sakelar atau jumlahnya diubah: langsung diperiksa di putaran berikutnya. */
export const segeraOtomatis = (): void => void (m.pada = 0);

async function hitung(sql: Sql, awal: number): Promise<{ jalan: number; gagal: number; permintaan: number }> {
  const [[l], [c]] = await Promise.all([
    sql<{ jalan: number; gagal: number }[]>`
      SELECT COUNT(*) FILTER (WHERE (l.status IN ('antre', 'mengirim') AND l.kirim_n = 0) OR (l.disapa_pada >= ${awal} AND l.status <> 'gagal'))::int AS jalan,
             COUNT(*) FILTER (WHERE l.status = 'gagal' AND COALESCE(l.disapa_pada, ${awal}) >= ${awal})::int AS gagal
        FROM leads l JOIN lead_cari c ON c.id = l.cari_id AND c.otomatis WHERE l.status = 'antre' OR l.kirim_pada >= ${awal}`,
    sql<{ n: number }[]>`SELECT COALESCE(SUM(permintaan), 0)::int AS n FROM lead_cari WHERE otomatis AND dibuat >= ${awal}`,
  ]);
  return { ...l, permintaan: c.n };
}

/** Cari sampai target hari ini terpenuhi. Mengembalikan banyaknya lead baru. Diekspor untuk uji. */
export async function putaranOtomatis(jam = jamWib(), acak: () => number = Math.random): Promise<number> {
  if (m.jalan || Date.now() < m.pada) return 0;
  m.jalan = true;
  let dapat = 0;
  try {
    const s = await setelanLeads();
    m.pada = Date.now() + JEDA_CEK_MS;
    if (!s.otomatis || !kunciMaps()) return 0;
    if (jam < s.jamMulai || jam >= s.jamAkhir) {
      m.pada = Date.now() + 60_000;
      return 0;
    }
    const n = await nomorLeads();
    if (!n || !n.bot_aktif || jalurSesi(n.sesi) !== "resmi") return 0;
    const sql = await db();
    const kini = sekarang();
    const awal = awalHariWib(kini);
    const h = await hitung(sql, awal);
    const target = s.jumlahOtomatis;
    let kurang = Math.min(target - h.jalan, 2 * target - h.jalan - h.gagal);
    if (kurang <= 0) return 0;
    let jatah = Math.min(5 * target - h.permintaan, BATAS_GOOGLE_BULAN - (await pakaiGoogle()));
    const riwayat = [...(await sql<Riwayat[]>`SELECT jenis, kota, dibuat FROM lead_cari WHERE otomatis AND dibuat >= ${kini - INGAT_KOTA_HARI * 86400}`)];
    for (; kurang > 0 && jatah > 0; jatah--) {
      const x = pilihSasaran(riwayat, awal, acak);
      riwayat.push({ jenis: x.jenis.kode, kota: x.kota.nama, dibuat: kini });
      if (!(await cariSatu(sql, n.id, x.jenis, x.kota, acak))) continue;
      dapat++;
      kurang--;
    }
    return dapat;
  } catch (e) {
    m.pada = Date.now() + JEDA_GALAT_MS;
    if (!(e instanceof GalatMaps)) console.error("[leads] pencarian otomatis:", e instanceof Error ? e.message : e);
    return dapat;
  } finally {
    m.jalan = false;
  }
}

/** Satu permintaan Google -> paling banyak satu lead masuk antrean: yang skornya tertinggi dan belum pernah berhubungan. */
async function cariSatu(sql: Sql, numberId: number, jenis: JenisUsaha, kota: Kota, acak: () => number): Promise<boolean> {
  const t = sekarang();
  // Dicatat sebelum meminta: permintaan yang gagal pun dihitung Google.
  const [c] = await sql<{ id: number }[]>`
    INSERT INTO lead_cari (kata, jenis, kota, maks, status, permintaan, otomatis, dibuat, selesai)
    VALUES (${jenis.kueri}, ${jenis.kode}, ${kota.nama}, 1, 'selesai', 1, true, ${t}, ${t}) RETURNING id`;
  let r: { usaha: UsahaMaps[]; dilihat: number };
  try {
    r = await cariSekali(jenis.kueri, kota);
  } catch (e) {
    await sql`UPDATE lead_cari SET status = 'gagal', galat = ${e instanceof GalatMaps ? e.message : "Pencarian gagal."} WHERE id = ${c.id}`;
    throw e;
  }
  const calon = r.usaha
    .map((u) => ({ u, skor: skorCocok(u), undi: acak() }))
    .filter((x): x is { u: UsahaMaps; skor: number; undi: number } => x.skor !== null)
    .sort((a, b) => b.skor - a.skor || a.undi - b.undi)
    .map((x) => x.u);
  return transaksi(async (tx) => {
    let baru = 0;
    if (calon.length) {
      const telepon = calon.map((u) => u.telepon);
      const kenal = await tx<{ x: string }[]>`
        SELECT telepon AS x FROM leads WHERE telepon = ANY(${telepon})
        UNION ALL SELECT place_id FROM leads WHERE place_id = ANY(${calon.map((u) => u.placeId)})
        UNION ALL SELECT telepon FROM users WHERE telepon = ANY(${telepon})
        UNION ALL SELECT wa_id FROM numbers WHERE wa_id = ANY(${telepon})
        UNION ALL SELECT teruskan_ke FROM numbers WHERE teruskan_ke = ANY(${telepon})
        UNION ALL SELECT telepon FROM percakapan WHERE number_id = ${numberId} AND telepon = ANY(${telepon})
        UNION ALL SELECT telepon FROM crm_wa_chat WHERE telepon = ANY(${telepon})`;
      const sudah = new Set(kenal.map((k) => k.x));
      const u = calon.find((x) => !sudah.has(x.telepon) && !sudah.has(x.placeId));
      if (u)
        baru = (await tx`
          INSERT INTO leads ${tx({ place_id: u.placeId, cari_id: c.id, nama: u.nama, kategori: u.kategori, jenis: jenis.kode, alamat: u.alamat, kota: u.kota, kecamatan: u.kecamatan, telepon: u.telepon, website: u.website, rating: u.rating, ulasan: u.ulasan, status: "antre", antre_pada: t, dibuat: t })}
          ON CONFLICT DO NOTHING`).count;
    }
    await tx`UPDATE lead_cari SET dilihat = ${r.dilihat}, baru = ${baru} WHERE id = ${c.id}`;
    return baru > 0;
  });
}

// ---------- Panel ----------

export interface LeadHariIni {
  id: number;
  placeId: string;
  nama: string;
  jenis: string | null;
  kota: string | null;
  rating: number | null;
  ulasan: number | null;
  website: string | null;
  status: StatusLead;
}
export interface StatusOtomatis {
  setelan: SetelanLeads;
  hariIni: LeadHariIni[];
  /** Posisi sekarang terhadap jam kirim hari ini. */
  waktu: "sebelum" | "jam" | "lewat";
  /** Sejak awal: disapa & membalas. */
  disapa: number;
  dibalas: number;
}
export async function statusOtomatis(): Promise<StatusOtomatis> {
  const sql = await db();
  const awal = awalHariWib(sekarang());
  const [setelan, hariIni, [r]] = await Promise.all([
    setelanLeads(),
    sql<LeadHariIni[]>`
      SELECT l.id, l.place_id AS "placeId", l.nama, l.jenis, l.kota, l.rating, l.ulasan, l.website, l.status
        FROM leads l JOIN lead_cari c ON c.id = l.cari_id AND c.otomatis
       WHERE (l.status = 'antre' OR l.kirim_pada >= ${awal}) AND COALESCE(l.disapa_pada, ${awal}) >= ${awal} AND l.status <> 'gagal' ORDER BY l.id LIMIT 20`,
    sql<{ disapa: number; dibalas: number }[]>`
      SELECT COUNT(l.disapa_pada)::int AS disapa, COUNT(l.balas_pada)::int AS dibalas FROM lead_cari c JOIN leads l ON l.cari_id = c.id WHERE c.otomatis`,
  ]);
  const jam = jamWib();
  return { setelan, waktu: jam < setelan.jamMulai ? "sebelum" : jam < setelan.jamAkhir ? "jam" : "lewat", hariIni: hariIni.map((l) => ({ ...l, jenis: jenisUsaha(l.jenis)?.label ?? null })), ...r };
}
