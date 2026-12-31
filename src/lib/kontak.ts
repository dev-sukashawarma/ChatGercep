import "server-only";
import { db, sekarang } from "./db";
import { type Nomor, nomorById, nomorBySesi } from "./numbers";
import { skala } from "./skala-waktu";
import { type KontakWa, WaError, padaKontak, tarikKontak } from "./wa";

/**
 * "Jangan balas kontak yang tersimpan di HP" (numbers.abaikan_kontak, bawaan mati). Pesan dari nomor yang disimpan
 * pemilik di buku telepon HP tetap tercatat di histori, tetapi tidak dibalas AI; pemilik membalasnya sendiri. Kontak
 * yang dipilih pemilik sebagai pengecualian (`tetap_balas`) tetap dilayani AI. Nomor yang tidak tersimpan selalu
 * dilayani seperti biasa.
 *
 * Sumber kontak: app-state WhatsApp (`contactAction`), diteruskan wa.ts lewat padaKontak. Hanya disimpan selama fitur
 * ini aktif di nomor itu (tidak menimbun buku telepon pemilik yang tidak memakainya). Saat fitur dinyalakan, daftar
 * lengkapnya ditarik ulang dari WhatsApp (tarikUlangKontak); tarikan penuh juga membuang kontak yang sudah dihapus di HP.
 * Jalur resmi (Cloud API Meta) tidak punya buku telepon: kontaknya diisi lewat API (`simpanKontak`: CRM, impor berkas
 * kontak) atau disalin dari HP nomor QR yang pengetahuannya dipakai nomor resmi itu (`ambilDariHp`).
 *
 * Kendali per kontak (`aturan`): "umum" = ikut sakelar, "balas" = selalu dibalas AI, "diam" = tidak pernah dibalas AI,
 * juga saat sakelarnya mati.
 *
 * Pengecekan per pesan memakai peta di memori per nomor (hanya nomor yang fiturnya aktif, dimuat sekali lalu
 * dibuang setiap kali kontaknya berubah), jadi tanpa query di jalur pesan.
 */

export type AturanKontak = "umum" | "balas" | "diam";
export interface InfoKontak {
  nama: string | null;
  aturan: AturanKontak;
}
/** Kunci peta: `t:<digit>` (nomor telepon) atau `l:<lid>`. */
type Peta = Map<string, InfoKontak>;
const aturanDari = (b: { tetap_balas: boolean; selalu_diam: boolean }): AturanKontak => (b.selalu_diam ? "diam" : b.tetap_balas ? "balas" : "umum");

interface StatusTarik {
  sedang: boolean;
  /** Detik epoch tarikan terakhir selesai (berhasil atau gagal). */
  pada: number;
  /** Jumlah kontak yang dikirim WhatsApp pada tarikan terakhir. */
  jumlah: number;
  galat: string | null;
  galatEn: string | null;
}

interface Keadaan {
  peta: Map<number, Promise<Peta>>;
  tulis: Map<number, Promise<void>>;
  tarik: Map<number, StatusTarik>;
  /** Kontak yang tiba selama tarikan penuh sedang berjalan, per nomor. */
  diterima: Map<number, number>;
  /** Nomor HP (QR) -> nomor resmi yang sedang menyalin buku teleponnya (ambilDariHp). */
  salin: Map<number, number>;
}
const g = globalThis as unknown as { __waKontak?: Keadaan };
const st: Keadaan = (g.__waKontak ??= { peta: new Map(), tulis: new Map(), tarik: new Map(), diterima: new Map(), salin: new Map() });

const BATAS_SISIP = 500;
/** Jarak minimum antar-tarikan penuh per nomor (tombol "Perbarui daftar" ditekan berulang). */
const JEDA_TARIK_DTK = 30;

const tidur = (ms: number) => new Promise<void>((r) => setTimeout(r, skala(ms)));

function antreTulis(numberId: number, kerja: () => Promise<void>): Promise<void> {
  const janji = (st.tulis.get(numberId) ?? Promise.resolve()).then(kerja).catch((e) => console.error(`[kontak] gagal menyimpan kontak nomor ${numberId}:`, e instanceof Error ? e.message : e));
  st.tulis.set(numberId, janji);
  void janji.finally(() => {
    if (st.tulis.get(numberId) === janji) st.tulis.delete(numberId);
  });
  return janji;
}

const jidTelepon = (telepon: string): string => `${telepon}@s.whatsapp.net`;

async function simpan(numberId: number, daftar: KontakWa[]): Promise<void> {
  // Satu jid sekali per INSERT (ON CONFLICT tidak boleh menyentuh baris yang sama dua kali).
  const unik = new Map<string, KontakWa>();
  for (const k of daftar) unik.set(k.jid, { ...k, nama: k.nama ?? unik.get(k.jid)?.nama ?? null });
  const sql = await db();
  const t = sekarang();
  const baris = [...unik.values()].map((k) => ({ number_id: numberId, jid: k.jid, telepon: k.telepon, lid: k.lid, nama: k.nama?.slice(0, 120) ?? null, diperbarui: t }));
  for (let i = 0; i < baris.length; i += BATAS_SISIP) {
    const potong = baris.slice(i, i + BATAS_SISIP);
    await sql`
      INSERT INTO kontak_wa ${sql(potong, "number_id", "jid", "telepon", "lid", "nama", "diperbarui")}
      ON CONFLICT (number_id, jid) DO UPDATE
         SET telepon = COALESCE(EXCLUDED.telepon, kontak_wa.telepon),
             lid = COALESCE(EXCLUDED.lid, kontak_wa.lid),
             nama = COALESCE(EXCLUDED.nama, kontak_wa.nama),
             diperbarui = EXCLUDED.diperbarui`;
  }
  st.peta.delete(numberId);
}

/** Kontak dari wa.ts: disimpan hanya bila fiturnya aktif di nomor itu. */
function terima(sesi: string, daftar: KontakWa[]): void {
  void nomorBySesi(sesi)
    .then((n) => {
      const tujuan = n && st.salin.get(n.id);
      if (tujuan !== undefined) {
        st.diterima.set(tujuan, (st.diterima.get(tujuan) ?? 0) + daftar.length);
        // Nomor resmi mengenali orang dari nomor teleponnya saja.
        void antreTulis(tujuan, () => simpan(tujuan, daftar.filter((k) => k.telepon).map((k) => ({ ...k, jid: jidTelepon(k.telepon!) }))));
      }
      if (!n?.abaikan_kontak) return;
      if (st.diterima.has(n.id)) st.diterima.set(n.id, st.diterima.get(n.id)! + daftar.length);
      return antreTulis(n.id, () => simpan(n.id, daftar));
    })
    .catch((e) => console.error("[kontak] gagal menerima kontak:", e instanceof Error ? e.message : e));
}
padaKontak(terima);

function petaKontak(numberId: number): Promise<Peta> {
  let janji = st.peta.get(numberId);
  if (!janji) {
    janji = (async () => {
      const sql = await db();
      const baris = await sql<{ telepon: string | null; lid: string | null; nama: string | null; tetap_balas: boolean; selalu_diam: boolean }[]>`
        SELECT telepon, lid, nama, tetap_balas, selalu_diam FROM kontak_wa WHERE number_id = ${numberId}`;
      const peta: Peta = new Map();
      // Orang yang sama bisa punya dua baris (PN & LID): yang aturannya dipilih pemilik menang atas "umum".
      const pasang = (k: string, v: InfoKontak) => {
        const ada = peta.get(k);
        if (!ada || ada.aturan === "umum") peta.set(k, v);
      };
      for (const b of baris) {
        const v = { nama: b.nama, aturan: aturanDari(b) };
        if (b.telepon) pasang(`t:${b.telepon}`, v);
        if (b.lid) pasang(`l:${b.lid}`, v);
      }
      return peta;
    })();
    janji.catch(() => {
      if (st.peta.get(numberId) === janji) st.peta.delete(numberId);
    });
    st.peta.set(numberId, janji);
  }
  return janji;
}

/** Kontak tersimpan milik lawan bicara ini, dari peta di memori; null = tidak tersimpan. */
export async function infoKontak(numberId: number, telepon: string | null, chat = ""): Promise<InfoKontak | null> {
  const peta = await petaKontak(numberId);
  if (!peta.size) return null;
  const lid = chat.endsWith("@lid") ? chat.replace(/:\d+(?=@)/, "") : null;
  const ada = [telepon ? peta.get(`t:${telepon}`) : undefined, lid ? peta.get(`l:${lid}`) : undefined].filter((x) => !!x);
  return ada.find((x) => x.aturan !== "umum") ?? ada[0] ?? null;
}
export const kontakDiam = (k: InfoKontak | null, abaikanUmum: boolean): boolean => !!k && (k.aturan === "diam" || (k.aturan === "umum" && abaikanUmum));

/**
 * Pesan masuk dari lawan bicara ini tidak dibalas AI? `umum` = sakelar "jangan balas kontak tersimpan" nomor ini. Gagal
 * membaca database = false (AI tetap membalas; lebih baik membalas daripada diam tanpa sebab).
 */
export async function kontakDiabaikan(numberId: number, telepon: string | null, chat: string, umum: boolean): Promise<boolean> {
  try {
    return kontakDiam(await infoKontak(numberId, telepon, chat), umum);
  } catch (e) {
    console.warn(`[kontak] gagal membaca kontak nomor ${numberId}:`, e instanceof Error ? e.message : e);
    return false;
  }
}

export interface Kontak {
  jid: string;
  nama: string | null;
  telepon: string | null;
  tetap_balas: boolean;
}

export interface RingkasanKontak {
  total: number;
  tetap: number;
  /** Detik epoch kontak terakhir diperbarui dari HP; null = belum ada. */
  terakhir: number | null;
  sedang: boolean;
  galat: string | null;
  galatEn: string | null;
}

/**
 * Baris LID-saja (`lidContactAction`) untuk orang yang sudah punya baris PN dengan LID yang sama tidak ditampilkan,
 * supaya satu orang tidak muncul dua kali. Memakai indeks (number_id, lid).
 */
const BUKAN_GANDA = "NOT (k.telepon IS NULL AND EXISTS (SELECT 1 FROM kontak_wa d WHERE d.number_id = k.number_id AND d.lid = k.jid AND d.jid <> k.jid))";

export async function ringkasanKontak(numberId: number): Promise<RingkasanKontak> {
  const sql = await db();
  const [r] = await sql<{ total: number; tetap: number; terakhir: number | null }[]>`
    SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE k.tetap_balas)::int AS tetap, MAX(k.diperbarui)::bigint AS terakhir
      FROM kontak_wa k
     WHERE k.number_id = ${numberId} AND ${sql.unsafe(BUKAN_GANDA)}`;
  const s = st.tarik.get(numberId);
  return { total: r.total, tetap: r.tetap, terakhir: r.terakhir === null ? null : Number(r.terakhir), sedang: !!s?.sedang, galat: s?.galat ?? null, galatEn: s?.galatEn ?? null };
}

export const KONTAK_PER_HALAMAN = 30;

/**
 * Daftar kontak tersimpan satu nomor, urut nama. `cari` = potongan nama atau nomor; `tetap` = hanya pengecualian.
 * Paginasi offset (buku telepon paling banyak beberapa ribu baris per nomor, semuanya lewat primary key).
 */
export async function daftarKontak(numberId: number, o: { cari?: string; tetap?: boolean; mulai?: number } = {}): Promise<{ daftar: Kontak[]; adaLagi: boolean }> {
  const sql = await db();
  const cari = (o.cari ?? "").trim().slice(0, 60);
  const pola = cari ? `%${cari.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
  const digit = cari.replace(/\D/g, "");
  // 08xx diketik pengguna Indonesia = 628xx di WhatsApp.
  const polaDigit = digit.length >= 3 ? `%${digit.startsWith("0") ? `62${digit.slice(1)}` : digit}%` : null;
  const mulai = Math.max(0, Math.floor(o.mulai ?? 0));
  const baris = await sql<Kontak[]>`
    SELECT k.jid, k.nama, k.telepon, k.tetap_balas
      FROM kontak_wa k
     WHERE k.number_id = ${numberId}
       AND ${sql.unsafe(BUKAN_GANDA)}
       ${o.tetap ? sql`AND k.tetap_balas` : sql``}
       ${pola ? sql`AND (k.nama ILIKE ${pola} ${polaDigit ? sql`OR k.telepon LIKE ${polaDigit}` : sql``})` : sql``}
     ORDER BY (k.nama IS NULL), lower(COALESCE(k.nama, k.telepon, k.jid)), k.jid
     LIMIT ${KONTAK_PER_HALAMAN + 1} OFFSET ${mulai}`;
  return { daftar: baris.slice(0, KONTAK_PER_HALAMAN), adaLagi: baris.length > KONTAK_PER_HALAMAN };
}

/** Jadikan / batalkan pengecualian. Baris lain milik orang yang sama (PN & LID) ikut diubah. */
export async function setTetapBalas(numberId: number, jid: string, tetap: boolean): Promise<boolean> {
  const sql = await db();
  const [k] = await sql<{ telepon: string | null; lid: string | null }[]>`SELECT telepon, lid FROM kontak_wa WHERE number_id = ${numberId} AND jid = ${jid}`;
  if (!k) return false;
  await sql`
    UPDATE kontak_wa SET tetap_balas = ${tetap}, selalu_diam = false
     WHERE number_id = ${numberId}
       AND (jid = ${jid} ${k.lid ? sql`OR lid = ${k.lid} OR jid = ${k.lid}` : sql``} ${k.telepon ? sql`OR telepon = ${k.telepon}` : sql``})`;
  st.peta.delete(numberId);
  return true;
}

/** Hapus semua pengecualian nomor ini. */
export async function hapusSemuaTetapBalas(numberId: number): Promise<void> {
  const sql = await db();
  await sql`UPDATE kontak_wa SET tetap_balas = false WHERE number_id = ${numberId} AND tetap_balas`;
  st.peta.delete(numberId);
}

/**
 * Ganti seluruh daftar pengecualian nomor ini (API). Nomor yang dulu hanya dititipkan sebagai pengecualian (tanpa nama,
 * tidak ada di HP) ikut dihapus, bukan berubah menjadi "kontak tersimpan" yang malah tidak dibalas AI.
 */
export async function gantiPengecualian(numberId: number, telepon: string[]): Promise<void> {
  const sql = await db();
  await sql.begin(async (tx) => {
    await tx`DELETE FROM kontak_wa WHERE number_id = ${numberId} AND tetap_balas AND NOT selalu_diam AND sumber = 'manual' AND nama IS NULL AND NOT (telepon = ANY(${telepon}))`;
    await tx`UPDATE kontak_wa SET tetap_balas = false WHERE number_id = ${numberId} AND tetap_balas AND (telepon IS NULL OR NOT (telepon = ANY(${telepon})))`;
  });
  st.peta.delete(numberId);
  await simpanKontak(numberId, telepon.map((t) => ({ telepon: t, nama: null, aturan: "balas" })));
}

/** Fitur dimatikan/dinyalakan: peta lama tidak berlaku lagi. */
export function kontakBasi(numberId: number): void {
  st.peta.delete(numberId);
}

/**
 * Tarik ulang seluruh buku telepon HP dari WhatsApp. Berjalan di latar; statusnya dibaca lewat ringkasanKontak.
 * Kontak bernomor telepon yang tidak ada lagi di snapshot (dihapus di HP) dibuang, tetapi hanya bila snapshot-nya berisi.
 */
export async function tarikUlangKontak(nomor: Nomor): Promise<{ ok: boolean; pesan?: string; pesanEn?: string }> {
  if (nomor.jalur === "resmi") return { ok: false, pesan: "Nomor WhatsApp resmi tidak punya daftar kontak HP.", pesanEn: "Official WhatsApp numbers have no phone contact list." };
  const lama = st.tarik.get(nomor.id);
  if (lama?.sedang) return { ok: true };
  if (lama && sekarang() - lama.pada < JEDA_TARIK_DTK && !lama.galat) return { ok: true };
  const status: StatusTarik = { sedang: true, pada: lama?.pada ?? 0, jumlah: 0, galat: null, galatEn: null };
  st.tarik.set(nomor.id, status);
  st.diterima.set(nomor.id, 0);
  const mulai = sekarang();
  try {
    const jalan = await tarikKontak(nomor.sesi);
    if (!jalan) throw new WaError("Nomor belum tersambung. Daftar kontak diambil otomatis begitu nomor tersambung.", "The number isn't connected. The contact list is fetched automatically once it connects.");
    // Event Baileys dibuffer ±100 ms setelah tarikan selesai; lalu tunggu semua tulisan kontak tuntas.
    await tidur(400);
    await (st.tulis.get(nomor.id) ?? Promise.resolve());
    const jumlah = st.diterima.get(nomor.id) ?? 0;
    if (jumlah > 0) {
      const sql = await db();
      // Hanya kontak bernomor telepon (contactAction, pasti ada di snapshot critical_unblock_low). Baris LID-saja bisa
      // berasal dari lidContactAction yang belum tentu ikut snapshot ini: dibiarkan supaya kontak yang masih tersimpan
      // tidak tiba-tiba dibalas AI.
      await sql`DELETE FROM kontak_wa WHERE number_id = ${nomor.id} AND diperbarui < ${mulai} AND telepon IS NOT NULL AND sumber = 'hp'`;
      st.peta.delete(nomor.id);
    }
    status.jumlah = jumlah;
    console.info(`[kontak] nomor ${nomor.id}: ${jumlah} kontak dari HP`);
  } catch (e) {
    status.galat = e instanceof Error ? e.message : String(e);
    status.galatEn = e instanceof WaError ? (e.en ?? status.galat) : "Couldn't fetch the contact list. Try again in a moment.";
    console.warn(`[kontak] nomor ${nomor.id}: gagal menarik kontak: ${status.galat}`);
  } finally {
    status.sedang = false;
    status.pada = sekarang();
    st.diterima.delete(nomor.id);
  }
  return status.galat ? { ok: false, pesan: status.galat, pesanEn: status.galatEn ?? undefined } : { ok: true };
}

/**
 * Nomor baru tersambung: bila fiturnya aktif tetapi belum ada satu kontak pun tersimpan (mis. fitur dinyalakan saat
 * nomor terputus), tarik daftarnya sekali. Ditunda sebentar supaya koneksi yang baru terbuka tenang dulu.
 */
export function kontakSaatTerhubung(numberId: number): void {
  setTimeout(() => {
    void (async () => {
      const nomor = await nomorById(numberId);
      if (!nomor?.abaikan_kontak || nomor.jalur === "resmi" || st.tarik.get(numberId)?.sedang) return;
      const sql = await db();
      const [r] = await sql<{ ada: boolean }[]>`SELECT EXISTS (SELECT 1 FROM kontak_wa WHERE number_id = ${numberId}) AS ada`;
      if (!r.ada) await tarikUlangKontak(nomor);
    })().catch((e) => console.warn(`[kontak] gagal memeriksa kontak nomor ${numberId}:`, e instanceof Error ? e.message : e));
  }, skala(5_000));
}

// ---------- Dikelola lewat API (CRM), termasuk untuk nomor jalur resmi ----------

/** 08xx / +62 / 62 -> digit internasional; null = bukan nomor telepon. */
export function rapikanTelepon(v: unknown): string | null {
  const d = String(v ?? "").replace(/\D/g, "").replace(/^0+(?=8)/, "62").replace(/^620+/, "62").replace(/^8(?=\d{8,11}$)/, "628");
  return /^[1-9]\d{8,14}$/.test(d) ? d : null;
}

export interface KontakBaru {
  telepon: string;
  /** Kosong / tidak ada = nama lama dipertahankan. */
  nama?: string | null;
  /** Tidak ada = aturan lama dipertahankan (baru: "umum"). */
  aturan?: AturanKontak;
}
/** Tambah atau ubah kontak. Satu orang = satu nomor telepon; baris lain dengan nomor yang sama (dari HP) ikut diubah. */
export async function simpanKontak(numberId: number, daftar: KontakBaru[]): Promise<number> {
  const unik = new Map<string, KontakBaru>();
  for (const k of daftar) unik.set(k.telepon, { ...unik.get(k.telepon), ...k });
  const semua = [...unik.values()];
  if (!semua.length) return 0;
  const sql = await db();
  const t = sekarang();
  await antreTulisKetat(numberId, async () => {
    for (let i = 0; i < semua.length; i += BATAS_SISIP) {
      const b = semua.slice(i, i + BATAS_SISIP);
      await sql.begin(async (tx) => {
        const data = tx`unnest(${b.map((k) => k.telepon)}::text[], ${b.map((k) => k.nama?.trim().slice(0, 120) || null)}::text[], ${b.map((k) => k.aturan ?? null)}::text[]) AS d(telepon, nama, aturan)`;
        await tx`
          INSERT INTO kontak_wa (number_id, jid, telepon, nama, tetap_balas, selalu_diam, sumber, diperbarui)
          SELECT ${numberId}, d.telepon || '@s.whatsapp.net', d.telepon, d.nama, COALESCE(d.aturan = 'balas', false), COALESCE(d.aturan = 'diam', false), 'manual', ${t} FROM ${data}
          ON CONFLICT (number_id, jid) DO UPDATE SET nama = COALESCE(EXCLUDED.nama, kontak_wa.nama), telepon = EXCLUDED.telepon, diperbarui = EXCLUDED.diperbarui`;
        await tx`
          UPDATE kontak_wa k SET tetap_balas = d.aturan = 'balas', selalu_diam = d.aturan = 'diam'
            FROM ${data} WHERE k.number_id = ${numberId} AND k.telepon = d.telepon AND d.aturan IS NOT NULL`;
      });
    }
  });
  st.peta.delete(numberId);
  return semua.length;
}
/** Seperti antreTulis, tetapi galatnya sampai ke pemanggil. */
async function antreTulisKetat(numberId: number, kerja: () => Promise<void>): Promise<void> {
  let galat: unknown;
  await antreTulis(numberId, () => kerja().catch((e) => void (galat = e ?? new Error("gagal"))));
  if (galat) throw galat;
}

export async function hapusKontak(numberId: number, telepon: string[]): Promise<number> {
  const sql = await db();
  const r = await sql`DELETE FROM kontak_wa WHERE number_id = ${numberId} AND telepon = ANY(${telepon})`;
  st.peta.delete(numberId);
  return r.count;
}

export interface KontakApi {
  telepon: string;
  nama: string | null;
  aturan: AturanKontak;
}
/** Daftar bernomor telepon, urut nama, dengan jumlah per aturan. Satu perjalanan ke database per bagian, lewat primary key. */
export async function kontakUntukApi(numberId: number, o: { cari?: string; aturan?: AturanKontak; mulai?: number; batas?: number }): Promise<{ data: KontakApi[]; adaLagi: boolean; jumlah: Record<AturanKontak, number> }> {
  const sql = await db();
  const cari = (o.cari ?? "").trim().slice(0, 60);
  const pola = cari ? `%${cari.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
  const digit = cari.replace(/\D/g, "").replace(/^0/, "62");
  const batas = Math.min(Math.max(1, o.batas ?? 50), 200);
  const [baris, [j]] = await Promise.all([
    sql<{ telepon: string; nama: string | null; tetap_balas: boolean; selalu_diam: boolean }[]>`
      SELECT telepon, nama, tetap_balas, selalu_diam FROM kontak_wa
       WHERE number_id = ${numberId} AND telepon IS NOT NULL
         ${o.aturan === "diam" ? sql`AND selalu_diam` : o.aturan === "balas" ? sql`AND tetap_balas AND NOT selalu_diam` : o.aturan === "umum" ? sql`AND NOT tetap_balas AND NOT selalu_diam` : sql``}
         ${pola ? sql`AND (nama ILIKE ${pola} ${digit.length >= 3 ? sql`OR telepon LIKE ${`%${digit}%`}` : sql``})` : sql``}
       ORDER BY (nama IS NULL), lower(COALESCE(nama, telepon)), jid LIMIT ${batas + 1} OFFSET ${Math.max(0, Math.floor(o.mulai ?? 0))}`,
    sql<{ umum: number; balas: number; diam: number }[]>`
      SELECT COUNT(*) FILTER (WHERE NOT tetap_balas AND NOT selalu_diam)::int AS umum, COUNT(*) FILTER (WHERE tetap_balas AND NOT selalu_diam)::int AS balas, COUNT(*) FILTER (WHERE selalu_diam)::int AS diam
        FROM kontak_wa WHERE number_id = ${numberId} AND telepon IS NOT NULL`,
  ]);
  return { data: baris.slice(0, batas).map((b) => ({ telepon: b.telepon, nama: b.nama, aturan: aturanDari(b) })), adaLagi: baris.length > batas, jumlah: { ...j } };
}

/** Lawan bicara yang menurut AI bukan pelanggan (percakapan.pihak = 2, gaya-admin.ts) dan belum tersimpan sebagai kontak. */
export async function saranKontak(numberId: number): Promise<{ telepon: string; nama: string | null }[]> {
  const sql = await db();
  const baris = await sql<{ telepon: string; nama: string | null }[]>`
    SELECT p.telepon, p.nama FROM percakapan p
     WHERE p.number_id = ${numberId} AND p.pihak = 2 AND p.telepon IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM kontak_wa k WHERE k.number_id = p.number_id AND k.telepon = p.telepon)
     ORDER BY p.terakhir_pada DESC, p.id DESC LIMIT 50`;
  return [...baris];
}

/** Salin buku telepon HP nomor `hp` (QR) ke kontak nomor `tujuan` (resmi). Aturan yang sudah dipilih tidak berubah. */
export async function ambilDariHp(tujuan: number, hp: Nomor): Promise<{ jumlah: number }> {
  if (hp.jalur === "resmi" || st.salin.has(hp.id)) throw new WaError("Kontak sedang diambil. Tunggu sebentar.", "Contacts are being fetched. Please wait.");
  st.salin.set(hp.id, tujuan);
  st.diterima.set(tujuan, 0);
  const mulai = sekarang();
  try {
    if (!(await tarikKontak(hp.sesi))) throw new WaError(`HP nomor "${hp.label}" sedang tidak tersambung ke ChatGerCep.`, "That number is not connected.");
    await tidur(400);
    await (st.tulis.get(tujuan) ?? Promise.resolve());
    const jumlah = st.diterima.get(tujuan) ?? 0;
    if (jumlah) {
      const sql = await db();
      // Yang sudah dihapus di HP ikut hilang, kecuali yang aturannya dipilih sendiri.
      await sql`DELETE FROM kontak_wa WHERE number_id = ${tujuan} AND sumber = 'hp' AND diperbarui < ${mulai} AND NOT tetap_balas AND NOT selalu_diam`;
      st.peta.delete(tujuan);
    }
    return { jumlah };
  } finally {
    st.salin.delete(hp.id);
    st.diterima.delete(tujuan);
  }
}
