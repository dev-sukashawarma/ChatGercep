import "server-only";
import { db } from "./db";
import { type KeadaanTopik, keadaanTopik } from "./topik-usaha";

/**
 * Keadaan topik Informasi Usaha satu nomor (lib/topik-usaha.ts). Isi dokumen hanya dibaca ulang bila dokumennya berubah:
 * hasilnya dipegang di memori dengan sidik (jumlah, id terbesar, total karakter), jadi kunjungan biasa cukup satu agregasi
 * kecil lewat documents_number_idx. Dokumen sinkron (khusus staf) ikut dinilai karena AI memang membacanya, tetapi judulnya
 * tidak ditampilkan.
 */
const BATAS_POTONGAN = 400;
const g = globalThis as unknown as { __waTopik?: Map<number, { sidik: string; nilai: TopikNomor }> };

export interface TopikNomor {
  topik: KeadaanTopik[];
  /** Ada dokumen berisi: AI sudah punya bahan untuk menjawab. */
  terisi: boolean;
}

export async function topikNomor(numberId: number): Promise<TopikNomor> {
  const sql = await db();
  const [r] = await sql<{ sidik: string; produk: number }[]>`
    SELECT (SELECT COUNT(*) || ':' || COALESCE(MAX(id), 0) || ':' || COALESCE(SUM(jumlah_karakter), 0) FROM documents WHERE number_id = ${numberId}) AS sidik,
           (SELECT COUNT(*) FROM produk WHERE number_id = ${numberId})::int AS produk`;
  const sidik = `${r.sidik}:${r.produk}`;
  const memo = (g.__waTopik ??= new Map());
  const ada = memo.get(numberId);
  if (ada?.sidik === sidik) return ada.nilai;
  const baris = await sql<{ id: number; judul: string; isi: string }[]>`
    SELECT d.id, CASE WHEN d.nama_berkas LIKE 'sinkron:%' THEN '' ELSE d.judul END AS judul, c.isi
      FROM chunks c JOIN documents d ON d.id = c.document_id
     WHERE c.number_id = ${numberId}
     ORDER BY c.document_id DESC, c.urutan
     LIMIT ${BATAS_POTONGAN}`;
  const dok = new Map<number, { id: number; judul: string; isi: string }>();
  for (const b of baris) {
    const d = dok.get(b.id);
    if (d) d.isi += `\n${b.isi}`;
    else dok.set(b.id, { ...b });
  }
  const nilai: TopikNomor = { topik: keadaanTopik([...dok.values()], r.produk), terisi: baris.some((b) => b.isi.trim() !== "") };
  if (memo.size > 1000) memo.clear();
  memo.set(numberId, { sidik, nilai });
  return nilai;
}

/** Nomor mana saja yang sudah punya Informasi Usaha berisi (syarat AI menyala), satu query lewat documents_number_idx. */
export async function nomorBerisi(ids: number[]): Promise<Set<number>> {
  if (!ids.length) return new Set();
  const sql = await db();
  const r = await sql<{ id: number }[]>`SELECT n.id FROM unnest(${ids}::int[]) AS n(id) WHERE EXISTS (SELECT 1 FROM documents d WHERE d.number_id = n.id AND d.jumlah_karakter > 0)`;
  return new Set(r.map((x) => x.id));
}
