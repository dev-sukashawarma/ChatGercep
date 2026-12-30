import "server-only";
import { tanyaAi } from "./ai";
import { db, sekarang } from "./db";
import { type ChatBahan, type ContohGaya, type GayaAdmin, MIN_BAHAN, VERSI_GAYA, belajarDari } from "./gaya-admin-def";
import { kontakDiabaikan } from "./kontak";
import { aiUntukAkun } from "./langganan";
import { fiturBoleh } from "./mesin/lisensi";
import { embed, embedBanyak } from "./ml/embed";
import { belajarPintar } from "./belajar-pintar";
import { modeMesin } from "./mode";
import { type Nomor, nomorById, semuaNomor } from "./numbers";
import { skala } from "./skala-waktu";

/**
 * AI belajar GAYA BAHASA admin (pelengkap pelajaran.ts yang mempelajari isinya).
 *
 * 1. Bahan: balasan yang diketik manusia di nomor ini (HP, CRM, panel).
 * 2. Nomor usaha sering dipakai juga untuk urusan dalam (rekan kerja, kurir, teman). AI membaca cuplikan tiap chat dan
 *    memilahnya: pelanggan atau internal (percakapan.pihak). Chat internal tidak pernah jadi contoh gaya maupun sumber
 *    pelajaran, karena nada dan isinya tidak untuk pelanggan. Penilaian AI tidak dipercaya begitu saja: "pelanggan" harus
 *    disertai kutipan bukti yang diperiksa kode, dan cap internal tidak pernah dicabut otomatis.
 * 3. Dari balasan ke pelanggan (dan basa-basi murni dari chat mana pun), kode mengukur kebiasaan mengetiknya dan
 *    menyaring contoh (gaya-admin-def.ts). AI hanya merangkum cirinya; teks contohnya selalu tulisan asli admin.
 * 4. Tiap balasan: contoh yang paling mirip dengan pesan pelanggan dipilih lewat embedding lokal (ml/embed.ts).
 *
 * Hemat: beberapa panggilan AI per nomor (satu per CHAT_PER_TANYA chat yang belum dicap, satu rangkuman), hanya setelah ada MIN_BAHAN balasan admin baru dan paling sering tiap JEDA_DTK.
 * Hasilnya di numbers.gaya_admin dan dipegang di memori, jadi menjawab pelanggan tidak menambah query.
 */

/**
 * Menyala di mesin self-host (MODE=mesin) dan di nomor "belajar pintar" (belajar-pintar.ts); GAYA_ADMIN=aktif
 * menyalakannya untuk semua nomor.
 */
const gayaNyala = async (numberId: number): Promise<boolean> => modeMesin() || process.env.GAYA_ADMIN === "aktif" || belajarPintar(numberId);

/** Mesin toko online self-host memakai pemilah "toko" (gaya-admin-def.ts); nomor di chatgercep.com bisa usaha apa saja. */
const mesinToko = (): boolean => modeMesin() || process.env.GAYA_ADMIN === "aktif";

const MAKS_CHAT = 40;
const BARIS_PER_CHAT = 16;
const DIPAKAI = 5;
const JEDA_DTK = 6 * 3600;
/** Bahan masih sedikit: belajar lagi lebih cepat. */
const JEDA_AWAL_DTK = 3600;
const TUNDA_MS = 90_000;

interface Keadaan {
  memo: Map<number, Promise<GayaAdmin | null>>;
  timer: Map<number, ReturnType<typeof setTimeout>>;
  antre: Promise<unknown>;
}
const g = globalThis as unknown as { __waGaya?: Keadaan };
const st: Keadaan = (g.__waGaya ??= { memo: new Map(), timer: new Map(), antre: Promise.resolve() });

function gayaNomor(numberId: number): Promise<GayaAdmin | null> {
  let janji = st.memo.get(numberId);
  if (!janji) {
    janji = db().then(async (sql) => (await sql<{ g: GayaAdmin | null }[]>`SELECT gaya_admin AS g FROM numbers WHERE id = ${numberId}`)[0]?.g ?? null).then((g) => (g?.versi === VERSI_GAYA ? g : null));
    janji.catch(() => st.memo.delete(numberId));
    st.memo.set(numberId, janji);
  }
  return janji;
}

/**
 * Gaya untuk balasan di nomor `chat` yang memakai pengetahuan nomor `otak`: milik nomor chat itu, lalu milik otaknya,
 * lalu nomor lain dengan otak yang sama (adminnya orang yang sama).
 */
export async function gayaUntuk(chat: number, otak: number): Promise<GayaAdmin | null> {
  if (!(await gayaNyala(chat))) return null;
  const saudara = (await semuaNomor()).filter((n) => n.belajar && (n.id === chat || n.id === otak || n.otak_dari === otak));
  const urut = [...saudara].sort((a, b) => Number(b.id === chat) - Number(a.id === chat) || Number(b.id === otak) - Number(a.id === otak));
  for (const n of urut) {
    const gaya = await gayaNomor(n.id);
    if (gaya?.contoh.length) return gaya;
  }
  return null;
}

const kunciContoh = (c: ContohGaya): string => c.tanya || c.jawab;
/** Contoh yang paling mirip dengan pesan pelanggan. Tanpa ML: yang terbaru. */
export async function pilihContoh(gaya: GayaAdmin, pesan: string): Promise<ContohGaya[]> {
  if (gaya.contoh.length <= DIPAKAI) return gaya.contoh;
  const [v, semua] = await Promise.all([embed(pesan), embedBanyak(gaya.contoh.map(kunciContoh), "query")]);
  if (!v) return gaya.contoh.slice(0, DIPAKAI);
  const nilai = gaya.contoh.map((c, i) => {
    const w = semua[i];
    let s = -1;
    if (w) for (let j = (s = 0); j < v.length; j++) s += v[j] * w[j];
    return { c, s };
  });
  return nilai.sort((a, b) => b.s - a.s).slice(0, DIPAKAI).map((x) => x.c);
}

interface Baris {
  id: number;
  nama: string | null;
  telepon: string | null;
  kunci: string;
  mid: number;
  pihak: number | null;
  peran: 0 | 1 | 2;
  teks: string;
}
const total = async (numberId: number): Promise<number> => {
  const sql = await db();
  const [r] = await sql<{ n: number }[]>`SELECT COALESCE(SUM(manusia_n), 0)::int AS n FROM percakapan WHERE number_id = ${numberId}`;
  return r.n;
};

/** Pelajari ulang gaya admin satu nomor bila bahannya sudah bertambah. `paksa`: abaikan jeda. Mengembalikan gaya barunya. */
export async function belajarGaya(numberId: number, paksa = false): Promise<GayaAdmin | null> {
  const nomor = await nomorById(numberId);
  if (!nomor?.belajar || !fiturBoleh("belajar") || !(await gayaNyala(numberId))) return null;
  const [lama, n] = await Promise.all([gayaNomor(numberId), total(numberId)]);
  if (!paksa) {
    // Histori yang dihapus otomatis membuat jumlahnya turun: dihitung dari nol lagi.
    const baru = lama && n >= lama.total ? n - lama.total : n;
    if (baru < MIN_BAHAN) return null;
    if (lama && sekarang() - lama.pada < (lama.contoh.length < 12 ? JEDA_AWAL_DTK : JEDA_DTK)) return null;
  }
  const sql = await db();
  // Cara memilah berubah (VERSI_GAYA): di chatgercep.com cap internal yang lama dinilai ulang dari awal.
  if (!lama && !mesinToko()) await sql`UPDATE percakapan SET pihak = NULL WHERE number_id = ${numberId} AND pihak = 2`;
  const baris = await sql<Baris[]>`
    SELECT p.id, p.nama, p.telepon, p.kunci, p.pihak, m.id AS mid, m.peran, m.teks
      FROM (SELECT id, nama, telepon, kunci, pihak FROM percakapan WHERE number_id = ${numberId} AND manusia_n > 0 ORDER BY terakhir_pada DESC, id DESC LIMIT ${MAKS_CHAT}) p
      CROSS JOIN LATERAL (SELECT id, peran, teks FROM pesan_chat WHERE percakapan_id = p.id ORDER BY id DESC LIMIT ${BARIS_PER_CHAT}) m
     ORDER BY p.id, m.id`;
  const chat = new Map<number, Baris[]>();
  for (const b of baris) chat.set(b.id, [...(chat.get(b.id) ?? []), b]);
  // Kontak yang tidak dibalas AI (rekan kerja, keluarga) tidak perlu dinilai: pasti bukan bahan.
  for (const [id, b] of chat) if (await kontakDiabaikan(numberId, b[0].telepon, `${b[0].telepon ?? ""}@s.whatsapp.net`, nomor.abaikan_kontak)) chat.delete(id);
  const kosong: GayaAdmin = { versi: VERSI_GAYA, pada: sekarang(), total: n, bahan: lama?.bahan ?? 0, arahan: lama?.arahan ?? [], kata: lama?.kata ?? [], angka: lama?.angka ?? null, contoh: lama?.contoh ?? [] };
  if (!chat.size) return simpan(numberId, kosong);

  const ai = await aiUntukAkun(nomor.user_id);
  const internal = new Set([...chat].filter(([, b]) => b[0].pihak === 2).map(([id]) => id));
  const bahan: ChatBahan[] = [...chat].map(([id, b]) => ({ id, nama: b[0].nama, baris: b.map((m) => ({ id: m.mid, peran: m.peran, teks: m.teks })) }));
  let ke = 0;
  const h = await belajarDari(bahan, internal, async (sistem, pesan) => {
    const j = await tanyaAi({ sessionId: `gaya-${numberId}-${Date.now()}-${++ke}`, sistem, pesan, paksa: { penyedia: ai.penyedia }, cadanganHermes: ai.cadanganHermes, maksToken: 2_500, tanpaSoul: true, timeoutMs: 90_000 });
    return j.teks;
  }, mesinToko() ? "toko" : (await (await import("./followup")).nomorCsChatGercep()).has(numberId) ? "aplikasi" : "usaha");
  if (h.pihak.size)
    await sql`UPDATE percakapan p SET pihak = t.p FROM unnest(${[...h.pihak.keys()]}::int[], ${[...h.pihak.values()]}::smallint[]) AS t(id, p) WHERE p.id = t.id AND p.pihak IS DISTINCT FROM t.p`;
  if (!h.contoh.length) return simpan(numberId, kosong);
  const { contoh } = h;
  const hasil = await simpan(numberId, { versi: VERSI_GAYA, pada: sekarang(), total: n, bahan: h.bahan, arahan: h.arahan, kata: h.kata, angka: h.angka, contoh });
  void embedBanyak(contoh.map(kunciContoh), "query").catch(() => {}); // balasan pertama tidak menunggu
  console.info(`[gaya] nomor ${numberId}: ${contoh.length} contoh dari ${chat.size} chat (${[...h.pihak.values()].filter((p) => p === 1).length} pelanggan, ${[...h.pihak.values()].filter((p) => p === 2).length} internal baru)`);
  return hasil;
}

async function simpan(numberId: number, gaya: GayaAdmin): Promise<GayaAdmin> {
  const sql = await db();
  await sql`UPDATE numbers SET gaya_admin = ${sql.json(gaya as never)} WHERE id = ${numberId}`;
  st.memo.set(numberId, Promise.resolve(gaya));
  return gaya;
}

/** Bergiliran antar-nomor; kegagalan dicatat dan dicoba lagi saat ada balasan admin berikutnya. */
export function antreBelajar(numberId: number): Promise<unknown> {
  return (st.antre = st.antre.then(() => belajarGaya(numberId)).catch((e) => console.warn(`[gaya] nomor ${numberId} gagal belajar:`, e instanceof Error ? e.message : e)));
}
/** Admin baru saja membalas: belajar sebentar lagi, setelah rentetan balasannya selesai. */
export function kabariBalasanAdmin(nomor: Pick<Nomor, "id" | "belajar">): void {
  if (!nomor.belajar || st.timer.has(nomor.id)) return;
  const t = setTimeout(() => {
    st.timer.delete(nomor.id);
    void antreBelajar(nomor.id);
  }, skala(TUNDA_MS));
  t.unref?.();
  st.timer.set(nomor.id, t);
}
/** Saat server mulai: nomor yang bahannya sudah ada tetapi belum pernah (atau sudah lama tidak) dipelajari. */
export function mulaiGaya(): void {
  setTimeout(() => {
    void semuaNomor()
      .then(async (d) => { for (const n of d) if (n.belajar && (await gayaNyala(n.id))) void antreBelajar(n.id); })
      .catch((e) => console.warn("[gaya] gagal memeriksa nomor:", e instanceof Error ? e.message : e));
  }, skala(20_000)).unref?.();
}
