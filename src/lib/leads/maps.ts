import "server-only";
import kecamatanMentah from "./kecamatan-id.json" with { type: "json" };
import kotaMentah from "./kota-id.json" with { type: "json" };
import { KOTA_SEMUA, nomorHp } from "./def";

/**
 * Pencari usaha di Google Maps (Places API New, Text Search), disalin dari Leads Maps AI: sapuan per kota dengan paging,
 * coba ulang saat Google sibuk, saringan kecamatan, dan usaha yang sudah tutup dibuang. GOOGLE_MAPS_API_URL menimpa
 * alamatnya untuk uji lokal. Kolom yang diminta sengaja sedikit karena harga Google mengikuti kolom termahal.
 */
export interface Kota {
  nama: string;
  lat: number;
  lng: number;
  penduduk: number;
}
export const KOTA: readonly Kota[] = (kotaMentah as [string, number, number, number][]).map(([nama, lat, lng, penduduk]) => ({ nama, lat, lng, penduduk }));
const KECAMATAN = kecamatanMentah as Record<string, string[]>;
export const cariKota = (nama: string): Kota | undefined => KOTA.find((k) => k.nama === nama);
export const daftarKecamatan = (kota: string): string[] => (Object.hasOwn(KECAMATAN, kota) ? KECAMATAN[kota] : []);
export const kunciMaps = (): string => (process.env.GOOGLE_PLACES_API_KEY ?? "").trim();

const KOLOM = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.addressComponents",
  "places.primaryTypeDisplayName",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "places.rating",
  "places.userRatingCount",
  "places.businessStatus",
  "nextPageToken",
].join(",");
const JEDA_ULANG_MS = [1_000, 4_000];
const MAKS_HALAMAN = 3;

interface Tempat {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  addressComponents?: { longText?: string; types?: string[] }[];
  primaryTypeDisplayName?: { text?: string };
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
}

export class GalatMaps extends Error {}

/** Galat Google menjadi kalimat yang bisa ditindaklanjuti; isi aslinya hanya di log. */
function jelaskan(status: number, isi: string): string {
  if (status === 429 && /per day/i.test(isi)) return "Kuota harian Google habis. Coba lagi besok siang, atau naikkan kuotanya di Google Cloud Console.";
  if (status === 429) return "Google sedang membatasi permintaan. Tunggu semenit, lalu cari lagi.";
  if (/API key not valid/i.test(isi)) return "API key Google tidak valid. Periksa GOOGLE_PLACES_API_KEY di server.";
  if (status === 401 || status === 403) return "API key Google ditolak. Pastikan Places API (New) dan billing aktif di Google Cloud.";
  if (status >= 500) return "Layanan Google sedang bermasalah. Coba lagi beberapa menit lagi.";
  return "Pencarian ditolak Google. Periksa kata kunci dan lokasinya.";
}

async function minta(badan: object): Promise<{ places?: Tempat[]; nextPageToken?: string }> {
  const dasar = (process.env.GOOGLE_MAPS_API_URL || "https://places.googleapis.com").replace(/\/+$/, "");
  for (let coba = 0; ; coba++) {
    let status = 0;
    let isi = "";
    try {
      const r = await fetch(`${dasar}/v1/places:searchText`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": kunciMaps(), "X-Goog-FieldMask": KOLOM },
        body: JSON.stringify(badan),
        signal: AbortSignal.timeout(15_000),
      });
      if (r.ok) return await r.json();
      status = r.status;
      isi = await r.text();
    } catch (e) {
      isi = e instanceof Error ? e.message : String(e);
    }
    const bolehUlang = status === 0 || status === 429 || status >= 500;
    if (!bolehUlang || coba >= JEDA_ULANG_MS.length) {
      console.error(`[leads] Google Maps ${status || "tidak terjangkau"}: ${isi.slice(0, 300)}`);
      throw new GalatMaps(status ? jelaskan(status, isi) : "Google tidak bisa dihubungi dari server. Coba lagi sebentar.");
    }
    await new Promise((s) => setTimeout(s, JEDA_ULANG_MS[coba]));
  }
}

export interface UsahaMaps {
  placeId: string;
  nama: string;
  kategori: string | null;
  alamat: string | null;
  kota: string;
  kecamatan: string | null;
  telepon: string;
  website: string | null;
  rating: number | null;
  ulasan: number | null;
}

const samakan = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const kecamatanDari = (alamat: string | undefined): string | null => /\bKec(?:amatan|\.)\s+([^,]+)/i.exec(alamat ?? "")?.[1].trim() ?? null;
const radius = (penduduk: number): number => (penduduk < 100_000 ? 10_000 : penduduk < 1_000_000 ? 25_000 : 50_000);

/** Usaha dari satu halaman Google yang bisa dihubungi: masih buka dan punya nomor HP. */
function bacaTempat(tempat: Tempat[], kota: Kota, kecamatan: string | null): UsahaMaps[] {
  const hasil: UsahaMaps[] = [];
  for (const p of tempat) {
    const telepon = nomorHp(p.internationalPhoneNumber ?? p.nationalPhoneNumber);
    const nama = p.displayName?.text?.trim();
    if (!telepon || !nama || !p.id || (p.businessStatus && p.businessStatus !== "OPERATIONAL")) continue;
    const kec = kecamatanDari(p.formattedAddress);
    if (kecamatan && kec && samakan(kec) !== samakan(kecamatan)) continue;
    hasil.push({
      placeId: p.id,
      nama: nama.slice(0, 200),
      kategori: p.primaryTypeDisplayName?.text?.slice(0, 80) ?? null,
      alamat: p.formattedAddress?.slice(0, 300) ?? null,
      kota: kota.nama,
      kecamatan: kec?.slice(0, 80) ?? kecamatan,
      telepon,
      website: p.websiteUri?.slice(0, 500) ?? null,
      rating: p.rating ?? null,
      ulasan: p.userRatingCount ?? null,
    });
  }
  return hasil;
}

const halaman = (kata: string, kota: Kota, kecamatan: string | null, pageToken?: string) =>
  minta({
    textQuery: kecamatan ? `${kata} di Kecamatan ${kecamatan}, ${kota.nama}` : `${kata} di ${kota.nama}`,
    regionCode: "ID",
    languageCode: "id",
    pageSize: 20,
    ...(pageToken ? { pageToken } : {}),
    locationBias: { circle: { center: { latitude: kota.lat, longitude: kota.lng }, radius: radius(kota.penduduk) } },
  });

/**
 * Satu permintaan untuk satu kota (pencarian otomatis). Google hanya condong ke kota itu, jadi yang alamatnya di kota
 * lain dibuang: nama kotanya ikut tertulis di pesan pembuka.
 */
export async function cariSekali(kata: string, kota: Kota): Promise<{ usaha: UsahaMaps[]; dilihat: number }> {
  const tempat = (await halaman(kata, kota, null)).places ?? [];
  const diKota = new RegExp(`\\b${[...samakan(kota.nama)].join("[\\s-]*")}\\b`, "i");
  return { usaha: bacaTempat(tempat, kota, null).filter((u) => diKota.test(u.alamat ?? "")), dilihat: tempat.length };
}

export interface Sapuan {
  kata: string;
  kota: string | null;
  kecamatan: string | null;
  /** Indeks kota berikutnya (lanjutan setelah server mulai ulang). */
  kursor: number;
}
/**
 * Sapu kota demi kota. `simpan` menerima usaha yang punya nomor HP dan mengembalikan false bila sudah cukup;
 * `sebelum` dipanggil sebelum tiap permintaan (batas bulanan, pembatalan) dan mengembalikan false untuk berhenti.
 */
export async function sapuMaps(s: Sapuan, k: { sebelum: () => Promise<boolean>; simpan: (u: UsahaMaps[], dilihat: number) => Promise<boolean>; kotaSelesai: (kursor: number) => Promise<void> }): Promise<void> {
  const satu = s.kota ? cariKota(s.kota) : undefined;
  if (s.kota && !satu) throw new GalatMaps(`Kota "${s.kota}" tidak dikenal.`);
  const target = satu ? [satu] : KOTA.slice(0, KOTA_SEMUA);
  for (let i = s.kursor; i < target.length; i++) {
    const kota = target[i];
    let pageToken: string | undefined;
    for (let h = 0; h < MAKS_HALAMAN; h++) {
      if (!(await k.sebelum())) return;
      const r = await halaman(s.kata, kota, s.kecamatan, pageToken);
      const tempat = r.places ?? [];
      if (!(await k.simpan(bacaTempat(tempat, kota, s.kecamatan), tempat.length))) return;
      if (!r.nextPageToken) break;
      pageToken = r.nextPageToken;
    }
    await k.kotaSelesai(i + 1);
  }
}
