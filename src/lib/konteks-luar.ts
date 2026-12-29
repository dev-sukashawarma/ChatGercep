import "server-only";
import { timingSafeEqual } from "node:crypto";
import { type Sql, db, sekarang } from "./db";
import { adaKnowledge } from "./knowledge";
import { type DataKiriman, type Tawaran, cocokPembuka, teksPembuka } from "./konteks-luar-def";
import { sisaKuotaAi } from "./langganan";
import { base62, hashRahasia } from "./lisensi-def";
import { type Nomor, nomorById, nomorOtak } from "./numbers";
import { catatPesan } from "./percakapan";
import { infoSesi } from "./wa";

/**
 * Chat yang dibuka aplikasi lain dari nomor yang dijawab AI di sini: LEADS mengirim template pembuka lewat SendWia, lalu
 * semua balasan lead dijawab ChatGerCep lewat Baileys. LEADS mendaftarkan pembukanya lebih dulu (/api/konteks-chat),
 * supaya balasan sependek "boleh" dipahami sebagai "ya, jelaskan produk yang tadi ditawarkan ke usaha saya".
 *
 * Fitur internal: hanya untuk akun yang izinnya dinyalakan developer (users.pengirim_izin, bawaan mati). Tanpa izin,
 * kartunya tidak tampil, kuncinya ditolak, dan pembuka yang pernah terdaftar tidak dipakai.
 *
 *   - Tabel `kiriman_luar`: satu baris per pembuka, unik per (nomor, sumber, id_luar), jadi pendaftaran ulang aman.
 *   - Tabel `kunci_luar`: satu kunci API per nomor. Nomornya SELALU dari kunci, tidak pernah dari isi permintaan; yang
 *     disimpan hanya SHA-256 rahasianya.
 *   - Nomor yang punya baris dipegang di memori: nomor lain (hampir semua) tidak menambah satu query pun per pesan.
 *   - Tawaran dibaca dari database di setiap giliran AI (bridge.ts), bukan catatan sekali pakai: tetap ada setelah
 *     restart maupun setelah AI gagal lalu dicoba lagi.
 */

/** Pembuka yang sudah terkirim berlaku selama ini; yang belum dikonfirmasi LEADS lebih pendek. */
const UMUR_TERKIRIM_DTK = 30 * 86400;
const UMUR_SIAP_DTK = 24 * 3600;
/** `dipakai_pada` kunci ditulis paling sering sekali per ini. */
const JEDA_CATAT_PAKAI_DTK = 60;

const STATUS = { siap: 0, terkirim: 1, batal: 2 } as const;
/** Cari Leads (admin, leads/leads.ts). */
const SUMBER_SENDIRI = "maps";

interface KunciMemori {
  numberId: number;
  hash: string;
  dipakaiPada: number;
}
interface Keadaan {
  /** Nomor -> punya pembuka dari Cari Leads (sumber "maps", milik ChatGerCep sendiri: tidak butuh izin developer). */
  nomor: Promise<Map<number, boolean>> | null;
  kunci: Promise<Map<string, KunciMemori>> | null;
}
const g = globalThis as unknown as { __waKonteksLuar?: Keadaan };
const st: Keadaan = (g.__waKonteksLuar ??= { nomor: null, kunci: null });

// ---------- Kunci API per nomor ----------

const POLA_KUNCI = /^[Bb]earer +cgk_([0-9A-Za-z]{8})_([0-9A-Za-z]{32})$/;

function semuaKunci(): Promise<Map<string, KunciMemori>> {
  return (st.kunci ??= (async () => {
    const sql = await db();
    const baris = await sql<{ number_id: number; awalan: string; hash: string; dipakai_pada: number | null }[]>`SELECT number_id, awalan, hash, dipakai_pada FROM kunci_luar`;
    return new Map(baris.map((b) => [b.awalan, { numberId: b.number_id, hash: b.hash, dipakaiPada: b.dipakai_pada ?? 0 }]));
  })().catch((e) => {
    st.kunci = null;
    throw e;
  }));
}

/** Buat (atau ganti) kunci nomor ini. Kunci lengkapnya hanya ada di nilai kembali ini; kunci lama langsung mati. */
export async function buatKunciLuar(numberId: number): Promise<string> {
  const awalan = base62(8);
  const rahasia = base62(32);
  const sql = await db();
  await sql`
    INSERT INTO kunci_luar (number_id, awalan, hash, dibuat) VALUES (${numberId}, ${awalan}, ${hashRahasia(rahasia)}, ${sekarang()})
    ON CONFLICT (number_id) DO UPDATE SET awalan = EXCLUDED.awalan, hash = EXCLUDED.hash, dibuat = EXCLUDED.dibuat, dipakai_pada = NULL`;
  st.kunci = null;
  return `cgk_${awalan}_${rahasia}`;
}

export async function cabutKunciLuar(numberId: number): Promise<void> {
  const sql = await db();
  await sql`DELETE FROM kunci_luar WHERE number_id = ${numberId}`;
  st.kunci = null;
}

export interface StatusKunciLuar {
  awalan: string;
  dibuat: number;
  dipakai_pada: number | null;
}

/** Untuk kartu di halaman nomor (tanpa rahasia maupun hash-nya); null = belum ada kunci. */
export async function statusKunciLuar(numberId: number): Promise<StatusKunciLuar | null> {
  const sql = await db();
  const [r] = await sql<StatusKunciLuar[]>`SELECT awalan, dibuat, dipakai_pada FROM kunci_luar WHERE number_id = ${numberId}`;
  return r ? { ...r } : null;
}

const HASH_PALSU = Buffer.alloc(32);

/**
 * Nomor pemilik kunci di header Authorization, atau null. Dicocokkan dari memori dengan perbandingan waktu-tetap (juga
 * saat awalannya tidak dikenal), jadi permintaan berkunci palsu tidak menyentuh database.
 */
export async function nomorDariKunci(otorisasi: string | null): Promise<{ numberId: number; awalan: string } | null> {
  const m = POLA_KUNCI.exec((otorisasi ?? "").trim());
  if (!m) return null;
  const k = (await semuaKunci()).get(m[1]);
  const sama = timingSafeEqual(Buffer.from(hashRahasia(m[2]), "hex"), k ? Buffer.from(k.hash, "hex") : HASH_PALSU);
  if (!k || !sama) return null;
  const t = sekarang();
  if (t - k.dipakaiPada >= JEDA_CATAT_PAKAI_DTK) {
    k.dipakaiPada = t;
    void db()
      .then((sql) => sql`UPDATE kunci_luar SET dipakai_pada = ${t} WHERE number_id = ${k.numberId}`)
      .catch((e) => console.warn("[konteks-luar] waktu pakai kunci gagal dicatat:", e instanceof Error ? e.message : e));
  }
  return { numberId: k.numberId, awalan: m[1] };
}

/** Yang kurang sebelum balasan lead bisa dijawab di nomor ini (Bahasa Indonesia); null = siap. */
export async function alasanBelumSiap(nomor: Nomor): Promise<string | null> {
  if (nomor.jalur !== "baileys") return "Nomor ini memakai WhatsApp resmi, bukan sambungan QR ChatGerCep.";
  if (infoSesi(nomor.sesi).status !== "WORKING") return "Nomor belum tersambung ke WhatsApp di ChatGerCep.";
  if (!nomor.pemilik_aktif) return "Akun pemilik nomor sedang tidak aktif.";
  if (!nomor.bot_aktif) return "Balasan otomatis nomor ini sedang dimatikan.";
  if (!(await adaKnowledge((await nomorOtak(nomor)).id))) return "Informasi Usaha nomor ini masih kosong.";
  // Kuota habis = AI diam (bridge.ts): lead yang dibuka sekarang tidak akan ada yang menjawab.
  const sisa = nomor.user_id === null ? null : await sisaKuotaAi(nomor.user_id);
  if (sisa !== null && sisa <= 0) return "Kuota balasan AI akun ini habis.";
  return null;
}

// ---------- Pendaftaran pembuka ----------

/** Nomor-nomor yang punya pembuka terdaftar, dimuat sekali per proses lalu diperbarui saat mendaftar. */
function semuaNomorLuar(): Promise<Map<number, boolean>> {
  return (st.nomor ??= (async () => {
    const sql = await db();
    const baris = await sql<{ id: number; sendiri: boolean }[]>`SELECT number_id AS id, BOOL_OR(sumber = ${SUMBER_SENDIRI}) AS sendiri FROM kiriman_luar GROUP BY number_id`;
    return new Map(baris.map((b) => [b.id, b.sendiri]));
  })().catch((e) => {
    st.nomor = null; // dicoba lagi di pesan berikutnya
    throw e;
  }));
}

/** Nomor ini memakai fitur ini (punya pembuka terdaftar, dan akunnya masih diizinkan)? Dari memori; gagal memuat = dianggap tidak (pesan ditangani seperti biasa). */
export async function punyaKiriman(numberId: number): Promise<boolean> {
  try {
    const sendiri = (await semuaNomorLuar()).get(numberId);
    return sendiri === true || (sendiri === false && !!(await nomorById(numberId))?.pengirim_izin);
  } catch (e) {
    console.warn("[konteks-luar] daftar nomor gagal dimuat:", e instanceof Error ? e.message : e);
    return false;
  }
}

export interface KirimanBaru extends DataKiriman {
  id: string;
  sumber: string;
  telepon: string;
  teks: string;
}

/**
 * Daftarkan pembuka (idempoten per id). Diulang sebelum terkirim = isinya diperbarui; diulang setelah batal = berlaku
 * lagi (LEADS mencoba kirim ulang dengan id yang sama); diulang setelah terkirim = tidak mengubah apa pun.
 */
export async function daftarKiriman(numberId: number, d: KirimanBaru): Promise<void> {
  const sql = await db();
  const data: DataKiriman = { usaha: d.usaha, kota: d.kota, kategori: d.kategori, isian: d.isian, arahan: d.arahan };
  await sql`
    INSERT INTO kiriman_luar (number_id, telepon, sumber, id_luar, teks, data, dibuat)
    VALUES (${numberId}, ${d.telepon}, ${d.sumber}, ${d.id}, ${d.teks}, ${sql.json(data as never)}, ${sekarang()})
    ON CONFLICT (number_id, sumber, id_luar) DO UPDATE SET
      telepon = EXCLUDED.telepon, teks = EXCLUDED.teks, data = EXCLUDED.data, dibuat = EXCLUDED.dibuat, status = ${STATUS.siap},
      pada = NULL, pesan_id = NULL, kunci = NULL, tercatat_pada = NULL, dijawab_pada = NULL
     WHERE kiriman_luar.status <> ${STATUS.terkirim}`;
  // Daftar yang gagal dimuat dibaca ulang nanti dari database, yang sudah memuat baris ini.
  await semuaNomorLuar().then((s) => s.set(numberId, s.get(numberId) === true || d.sumber === SUMBER_SENDIRI), () => {});
}

/** Pembuka sudah diterima WhatsApp. Yang sudah batal tidak dihidupkan lagi oleh konfirmasi yang terlambat. */
export async function konfirmasiKiriman(numberId: number, sumber: string, d: { id: string; pada: number; pesanId: string | null }): Promise<void> {
  const sql = await db();
  await sql`
    UPDATE kiriman_luar SET status = ${STATUS.terkirim}, pada = ${Math.min(d.pada, sekarang())}, pesan_id = COALESCE(${d.pesanId}, pesan_id)
     WHERE number_id = ${numberId} AND sumber = ${sumber} AND id_luar = ${d.id} AND status <> ${STATUS.batal}`;
}

export async function batalkanKiriman(numberId: number, sumber: string, id: string): Promise<void> {
  const sql = await db();
  await sql`UPDATE kiriman_luar SET status = ${STATUS.batal} WHERE number_id = ${numberId} AND sumber = ${sumber} AND id_luar = ${id}`;
}

// ---------- Dipakai jembatan WhatsApp (bridge.ts), hanya untuk nomor di punyaKiriman ----------

interface Baris {
  id: number;
  teks: string;
  data: DataKiriman;
  pada: number;
  kunci: string | null;
  dijawab: boolean;
}
const kolom = (sql: Sql) => sql`id, teks, data, COALESCE(pada, dibuat) AS pada, kunci, dijawab_pada IS NOT NULL AS dijawab`;
const tawaranDari = (b: Baris): Tawaran => ({ ...b.data, id: b.id, teks: b.teks, pada: b.pada, kunci: b.kunci, dijawab: b.dijawab });

/**
 * Tawaran yang berlaku untuk lawan bicara ini: pembuka terbaru yang tidak batal, terkirim dalam 30 hari atau didaftarkan
 * dalam 24 jam. Satu Index Scan pada kiriman_luar_telepon_idx.
 */
export async function tawaranAktif(numberId: number, telepon: string): Promise<Tawaran | null> {
  const sql = await db();
  const t = sekarang();
  const [b] = await sql<Baris[]>`
    SELECT ${kolom(sql)} FROM kiriman_luar
     WHERE number_id = ${numberId} AND telepon = ${telepon}
       AND ((status = ${STATUS.terkirim} AND pada >= ${t - UMUR_TERKIRIM_DTK}) OR (status = ${STATUS.siap} AND dibuat >= ${t - UMUR_SIAP_DTK}))
     ORDER BY dibuat DESC, id DESC LIMIT 1`;
  return b ? tawaranDari(b) : null;
}

/** Pembuka terdaftar untuk nomor ini yang teksnya sama dengan pesan keluar `teks` (gema kiriman SendWia); null = bukan. */
export async function pembukaCocok(numberId: number, telepon: string, teks: string): Promise<Tawaran | null> {
  if (!teks.trim()) return null;
  const sql = await db();
  const baris = await sql<Baris[]>`
    SELECT ${kolom(sql)} FROM kiriman_luar WHERE number_id = ${numberId} AND telepon = ${telepon} ORDER BY dibuat DESC, id DESC LIMIT 10`;
  const b = baris.find((x) => cocokPembuka(teks, x.teks));
  return b ? tawaranDari(b) : null;
}

/**
 * Tulis pembuka SEKALI sebagai pesan kita di chat yang sebenarnya (`kunci` dari event WhatsApp), dengan waktu
 * terkirimnya. Dilewati bila teks yang sama sudah tercatat di sana (gemanya terbaca lebih dulu). Dipanggil lewat antrean
 * tulis jembatan, sebelum pesan masuknya, jadi urutannya di histori benar dan chat-nya tidak dianggap chat baru.
 */
export async function catatPembuka(d: { numberId: number; kunci: string; telepon: string; nama: string | null; alamat: string; tawaran: Tawaran; waktu: number }): Promise<void> {
  const sql = await db();
  const teks = teksPembuka(d.tawaran);
  const pada = Math.min(d.tawaran.pada, d.waktu);
  const akhir = await sql<{ teks: string }[]>`
    SELECT teks FROM pesan_chat
     WHERE percakapan_id = (SELECT id FROM percakapan WHERE kunci = ${d.kunci}) AND peran > 0 AND waktu >= ${pada - 600}
     ORDER BY id DESC LIMIT 20`;
  if (!akhir.some((m) => cocokPembuka(m.teks, d.tawaran.teks) || cocokPembuka(m.teks, teks)))
    await catatPesan({ numberId: d.numberId, kunci: d.kunci, peran: 1, teks, waktu: pada, telepon: d.telepon, nama: d.nama, alamat: d.alamat });
  await sql`UPDATE kiriman_luar SET kunci = ${d.kunci}, tercatat_pada = ${sekarang()} WHERE id = ${d.tawaran.id}`;
}

/** AI sudah membalas tawaran ini: penyaring chat berlaku lagi seperti biasa. */
export async function tandaiDijawab(id: number): Promise<void> {
  const sql = await db();
  await sql`UPDATE kiriman_luar SET dijawab_pada = ${sekarang()} WHERE id = ${id} AND dijawab_pada IS NULL`;
}

/** Pemilik membalas sendiri di chat orang ini: semua pembuka yang terkirim sebelum `waktu` dianggap terjawab. */
export async function tandaiDijawabPemilik(numberId: number, telepon: string, waktu: number): Promise<void> {
  const sql = await db();
  await sql`
    UPDATE kiriman_luar SET dijawab_pada = ${waktu}
     WHERE number_id = ${numberId} AND telepon = ${telepon} AND dijawab_pada IS NULL AND COALESCE(pada, dibuat) <= ${waktu}`;
}
