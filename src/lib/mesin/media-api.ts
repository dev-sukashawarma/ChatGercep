import type { ItemMedia } from "../media-chat-def";

/** Bentuk media di API v1 & webhook. `url` relatif terhadap alamat mesin dan butuh API key yang sama. */
export const mediaApi = (m: ItemMedia, numberId: number) => ({
  id: String(m.id),
  jenis: m.jenis,
  mime: m.mime,
  nama: m.nama,
  ukuran: m.ukuran,
  detik: m.detik,
  lebar: m.lebar,
  tinggi: m.tinggi,
  tersedia: m.ada,
  url: `/api/v1/nomor/${numberId}/media/${m.id}`,
  url_pratinjau: m.mini ? `/api/v1/nomor/${numberId}/media/${m.id}?pratinjau=1` : null,
});
