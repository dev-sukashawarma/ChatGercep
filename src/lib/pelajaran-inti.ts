import "server-only";
import { db, sekarang } from "./db";
import type { GayaAdmin } from "./gaya-admin-def";
import { embed, embedBanyak } from "./ml/embed";
import { calonPelajaran } from "./pelajaran";
import { type AlasanTolak, alasanSaring, bolehMentah, cocok, kataPenting } from "./rangkum-def";

/**
 * Acuan balasan admin untuk nomor "belajar pintar" (belajar-pintar.ts), dipakai susunSistem menggantikan konteksPelajaran:
 *   1. tanya-jawab hasil rangkuman yang sudah diperiksa (pelajaran_inti), dipegang di memori;
 *   2. ditambah balasan mentah yang lolos saringan dan benar-benar membahas hal yang sama.
 * Kecocokan dinilai ML lokal (embedding, tanpa biaya) bersama kata pentingnya. Tidak ada yang cocok = tidak ada yang
 * disertakan, supaya AI tidak terbawa jawaban untuk pertanyaan lain.
 */
export const STATUS_INTI = { aktif: 1, ditolak: 2, dimatikan: 3 } as const;
const MAKS_INTI = 3;
const MAKS_MENTAH = 2;
const CALON_MENTAH = 12;
const ANGGARAN = 2_400;
/** Pesan sependek ini ("bisa kak?") dinilai bersama pesan sebelumnya. */
const PESAN_PENDEK = 14;

interface Inti {
  id: number;
  tanya: string;
  jawab: string;
  sumber: number[];
}
const g = globalThis as unknown as { __waInti?: Map<number, Promise<Inti[]>> };
const memo = (g.__waInti ??= new Map());
export const segarkanInti = (numberId: number): void => void memo.delete(numberId);

function intiNomor(numberId: number): Promise<Inti[]> {
  let janji = memo.get(numberId);
  if (!janji) {
    janji = db().then(async (sql) => [...(await sql<Inti[]>`SELECT id, tanya, jawab, sumber FROM pelajaran_inti WHERE number_id = ${numberId} AND status = ${STATUS_INTI.aktif} ORDER BY id`)]);
    janji.catch(() => memo.delete(numberId));
    memo.set(numberId, janji);
  }
  return janji;
}

const titik = (a: Float32Array, b: Float32Array | null): number => {
  if (!b) return -1;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/** Yang membahas hal yang sama dengan pesan, paling mirip dulu. Model ML tidak tersedia = hanya yang kata pentingnya sama. */
export async function palingCocok<T>(pesan: string, daftar: T[], tanya: (x: T) => string, maks: number): Promise<T[]> {
  if (!daftar.length) return [];
  const penting = kataPenting(pesan);
  const [v, semua] = await Promise.all([embed(pesan), embedBanyak(daftar.map(tanya), "query")]);
  const nilai = daftar.map((x, i) => {
    const sama = [...kataPenting(tanya(x))].filter((k) => penting.has(k)).length;
    const arti = v ? titik(v, semua[i]) : -1;
    return { x, arti: v ? arti : sama, lolos: v ? cocok(arti, penting, tanya(x)) : sama >= 2 };
  });
  return nilai.filter((n) => n.lolos).sort((a, b) => b.arti - a.arti).slice(0, maks).map((n) => n.x);
}

export async function konteksPintar(d: { numberId: number; nomorChat: number; kueri: string; pesan: string; cari: string | null; dokumenToko: string }): Promise<{ teks: string; n: number; inti: number[] }> {
  const pesan = d.pesan.trim().length >= PESAN_PENDEK ? d.pesan : d.kueri;
  const ids = [...new Set([d.nomorChat, d.numberId])];
  const [inti, mentah] = await Promise.all([
    Promise.all(ids.map(intiNomor)).then((x) => palingCocok(pesan, x.flat(), (i) => i.tanya, MAKS_INTI)),
    calonPelajaran(d.numberId, d.cari, d.dokumenToko, d.nomorChat, CALON_MENTAH),
  ]);
  const ketat = mentah.length > 0 && (await import("./followup").then((m) => m.nomorCsChatGercep()).then((cs) => cs.has(d.nomorChat), () => true));
  const sudah = new Set(inti.flatMap((i) => i.sumber));
  const pilih = await palingCocok(pesan, mentah.filter((p) => !sudah.has(p.id) && bolehMentah(p, ketat)), (p) => p.pertanyaan, MAKS_MENTAH);
  const isi: string[] = [];
  const dipakai: number[] = [];
  let panjang = 0;
  const muat = (t: string): boolean => {
    if (panjang + t.length > ANGGARAN && isi.length) return false;
    isi.push(t);
    panjang += t.length;
    return true;
  };
  for (const i of inti) if (muat(`Tanya: ${i.tanya}\nJawab: ${i.jawab}`)) dipakai.push(i.id);
  for (const p of pilih) muat(`Pelanggan: ${p.pertanyaan}\nAdmin: ${p.jawaban}`);
  return { teks: isi.join("\n\n"), n: isi.length, inti: dipakai };
}

/** Rangkuman ini menjadi acuan sebuah balasan yang benar-benar dikirim ke pelanggan. */
export async function catatDipakai(ids: number[]): Promise<void> {
  if (!ids.length) return;
  const sql = await db();
  await sql`UPDATE pelajaran_inti SET dipakai_n = dipakai_n + 1, dipakai_pada = ${sekarang()} WHERE id = ANY(${ids})`;
}

/** Pemilik tidak mau rangkuman ini dipakai: disimpan sebagai "dimatikan" supaya tidak dibuat lagi malam berikutnya. */
export async function matikanInti(numberId: number, id: number): Promise<boolean> {
  const sql = await db();
  const r = await sql`UPDATE pelajaran_inti SET status = ${STATUS_INTI.dimatikan}, diperbarui = ${sekarang()} WHERE id = ${id} AND number_id = ${numberId} AND status = ${STATUS_INTI.aktif}`;
  segarkanInti(numberId);
  return r.count > 0;
}

export const MAKS_JAWAB = 800;
/** Pemilik menulis ulang jawabannya (mis. sudah usang). Teks yang tersimpan, atau null bila tidak ada / terlalu pendek. */
export async function ubahInti(numberId: number, id: number, teks: string): Promise<string | null> {
  const jawab = teks.replace(/[\u0000<>]/g, " ").replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAKS_JAWAB);
  if (jawab.length < 3) return null;
  const sql = await db();
  const r = await sql`UPDATE pelajaran_inti SET jawab = ${jawab}, diubah = true, diperbarui = ${sekarang()} WHERE id = ${id} AND number_id = ${numberId} AND status = ${STATUS_INTI.aktif}`;
  segarkanInti(numberId);
  return r.count ? jawab : null;
}

// ---------- Bukti belajar untuk pemilik ----------

export interface ItemInti {
  id: number;
  tanya: string;
  jawab: string;
  sumber: number;
  dipakai_n: number;
  dipakai_pada: number | null;
  /** Jawabannya sudah ditulis ulang pemilik. */
  diubah: boolean;
}
export interface BuktiBelajar {
  aktif: ItemInti[];
  ditolak: { id: number; tanya: string; jawab: string; alasan: AlasanTolak }[];
  /** Berapa kali rangkuman menjadi acuan balasan, termasuk yang kini dimatikan. */
  dipakai: number;
  /** Balasan admin yang boleh menjadi acuan, dari seluruh yang tersimpan. */
  layak: number;
  semua: number;
  terakhir: number | null;
  gaya: { arahan: string[]; kata: string[]; contoh: number } | null;
}
const TAMPIL_DITOLAK = 20;

export async function buktiBelajar(numberId: number): Promise<BuktiBelajar> {
  const sql = await db();
  const [aktif, ditolak, pelajaran, [r], [n], [pakai]] = await Promise.all([
    sql<ItemInti[]>`SELECT id, tanya, jawab, cardinality(sumber) AS sumber, dipakai_n, dipakai_pada, diubah FROM pelajaran_inti WHERE number_id = ${numberId} AND status = ${STATUS_INTI.aktif} ORDER BY dipakai_n DESC, id DESC`,
    sql<BuktiBelajar["ditolak"]>`SELECT id, tanya, jawab, alasan FROM pelajaran_inti WHERE number_id = ${numberId} AND status = ${STATUS_INTI.ditolak} ORDER BY id DESC LIMIT ${TAMPIL_DITOLAK}`,
    sql<{ pertanyaan: string; jawaban: string }[]>`SELECT pertanyaan, jawaban FROM pelajaran WHERE number_id = ${numberId}`,
    sql<{ pada: number }[]>`SELECT pada FROM pelajaran_rangkum WHERE number_id = ${numberId}`,
    sql<{ g: GayaAdmin | null }[]>`SELECT gaya_admin AS g FROM numbers WHERE id = ${numberId}`,
    sql<{ n: number }[]>`SELECT COALESCE(SUM(dipakai_n), 0)::int AS n FROM pelajaran_inti WHERE number_id = ${numberId}`,
  ]);
  return {
    aktif: [...aktif],
    ditolak: [...ditolak],
    dipakai: pakai.n,
    layak: pelajaran.filter((p) => !alasanSaring(p)).length,
    semua: pelajaran.length,
    terakhir: r?.pada ?? null,
    gaya: n?.g?.contoh.length ? { arahan: n.g.arahan, kata: n.g.kata, contoh: n.g.contoh.length } : null,
  };
}
