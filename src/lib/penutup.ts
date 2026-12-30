/**
 * Pesan yang menutup obrolan ("ok", "baik kak", "makasih ya", 👍, stiker) tidak dibalas lagi, supaya pelanggan tidak merasa
 * dikejar bot yang selalu ingin kata terakhir. Diputuskan di kode, bukan diserahkan ke AI: model ringan tetap menjawab
 * walau diminta diam. Kebalikannya juga dijaga: "ok" atau "iya" yang MENJAWAB pertanyaan kita bukan penutup.
 * Murni fungsi teks (tanpa I/O); isi chatnya dibaca percakapan.ts.
 */

const himpun = (t: string): Set<string> => new Set(t.split(" "));
/** Setuju atau paham: penutup, kecuali kita baru saja bertanya. */
const PAHAM = himpun(
  "ok oke okey okay oce okeh oki okei oks okok okelah kay sip siap siyap baik baiklah noted done beres mantap mantab mantul yaudah yasudah ywdh ywd udah sudah cukup aman silahkan silakan amin aamiin alhamdulillah wkwk wkwkwk wk haha hahaha hehe hehehe hihi hihihi xixi"
);
const TERIMA_KASIH = himpun("makasih makasi mkasih mksh mksih mksi maksih makaseh maaci macih trims trimakasih terimakasih terimakasi trimksh terima kasih thanks thank thankyou thanx thx tks you tq ty tengkyu tenkyu nuhun hatur matur suwun");
const IYA = himpun("iya iyah iyo iy ya yah y yup yoi nggih nggeh inggih");
const TIDAK = himpun("tidak ngga nggak enggak engga gak ga gk g tdk nda ndak belum blm nanti dulu aja itu");
/** Pemanis: tidak menentukan apa-apa. "Dir"/"Dira" = nama CS Clorismen yang dipakai pelanggan menyapa. */
const PEMANIS = himpun("kak ka kk kakak min mimin admin mas mba mbak mbk pak bu ibu bapak bang gan sis bro dek dir dira ya deh dong kok lah nih sih banyak bnyk semangat sukses selalu sama sebelumnya sebelomnya sblmnya sbelumnya infonya info responnya bantuannya atas untuk buat juga lagi pun banget bgt sekali");

/** Huruf kecil tanpa tanda baca dan emoji, huruf berulang dirapatkan: "Okeeyy kakkk!" -> "okey kak". */
const kata = (t: string): string[] =>
  t
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/(\p{L})\1+/gu, "$1")
    .split(/\s+/)
    .filter(Boolean);
/** Daftar kata dirapatkan dengan cara yang sama ("nggak" -> "ngak"), supaya keduanya bertemu. */
const rapat = (s: Set<string>): Set<string> => new Set([...s].flatMap(kata));
const [P, T, I, N, M] = [PAHAM, TERIMA_KASIH, IYA, TIDAK, PEMANIS].map(rapat);

interface Isi {
  paham: boolean;
  makasih: boolean;
  iya: boolean;
  tidak: boolean;
  /** Hanya stiker atau emoji. */
  reaksi: boolean;
}

/** Hanya reaksi, tanpa kata: emoji atau label stiker dari histori. */
const REAKSI = /^(?:\[stiker\]|[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f\s])+$/iu;

/** Isi pesan bila seluruhnya ucapan penutup; null = ada hal lain di dalamnya, jadi harus dijawab. */
function urai(teks: string): Isi | null {
  // Balasan yang mengutip pesan: yang dinilai hanya ketikannya.
  const t = teks.replace(/^↩ "[\s\S]*?"\s/, "").trim();
  if (!t || t.length > 80 || /[?\d]/.test(t)) return null;
  if (REAKSI.test(t)) return { paham: false, makasih: false, iya: false, tidak: false, reaksi: true };
  const k = kata(t.replace(/\[stiker\]/gi, " "));
  if (!k.length || k.length > 9) return null;
  const isi: Isi = { paham: false, makasih: false, iya: false, tidak: false, reaksi: false };
  for (const x of k) {
    if (P.has(x)) isi.paham = true;
    else if (T.has(x)) isi.makasih = true;
    else if (M.has(x)) continue;
    else if (I.has(x)) isi.iya = true;
    else if (N.has(x)) isi.tidak = true;
    else return null;
  }
  // "ya" adalah pemanis ("makasih ya"), tapi berdiri sendiri ia jawaban.
  if (!isi.paham && !isi.makasih && !isi.iya && !isi.tidak) {
    if (!k.includes("ya")) return null;
    isi.iya = true;
  }
  return isi;
}

/** Mengundur dengan sopan sesudah kata penutup: "baik ka, nnti saya info lagi ya". */
const MENGUNDUR =
  /^\W*(?:o+k+e*y*|baik(?:lah)?|si+a*p+|sip|iya+h?|ya+|makasih|terima ?kasih)\b[^?\d]{0,60}\b(?:nanti|nnti|nti|ntar|besok|lain kali|kapan[- ]kapan)\b[^?\d]{0,40}\b(?:info\w*|kabar\w*|hubung\w*|chat|wa|kontak|lanjut\w*)\b[^?\d]{0,25}$/i;

/** Pertanyaan basa-basi: "ada yang bisa dibantu?", "ada pertanyaan soal pesanannya?". */
const BASA_BASI = /\bada\b[^.!?\n]{0,60}\b(?:dibantu|bantu|ditanya\w*|tanya\w*|pertanyaan|ditanyain)\b|\bada (?:lagi|pertanyaan)\b/i;
/** Kita meminta jawaban walau tanpa tanda tanya. */
const MINTA_JAWABAN = /\b(?:ketik|balas)\s+["'*]*(?:ya|ok|setuju|iya)\b|(?<!\b(?:kalau|kalo|klo|kl|jika|bila)\s(?:kakak?\s|kak\s)?)\bmau\s+(?:yang|di\w+|aku|pilih|coba|langsung|order|pesan)\b[^.!\n]*$|\b(?:kalau|kalo|klo)\s+(?:kakak?\s+|kak\s+)?mau\b[^.!\n]*\b(?:aku|kami|kita)\s+(?:bantu|kirim\w*|kasih)/i;
/** Yang ditanyakan adalah tawaran untuk mengirim atau mengerjakan sesuatu: "ok makasih" berarti "ya, tolong". */
const TAWARAN = /\b(?:kirim\w*|dikirim\w*|kasih|bantu\w*|cek\w*|pilih|yang mana|jadi)\b/i;

type Tanya = "tidak" | "basa-basi" | "sungguhan";
function bertanya(balasan: string): { jenis: Tanya; tawaran: boolean } {
  const kalimat = balasan.replace(/https?:\/\/\S+/g, " ").match(/[^.!?\n]+[.!?]*/g) ?? [];
  const tanya = kalimat.filter((k) => k.includes("?") || MINTA_JAWABAN.test(k));
  if (!tanya.length) return { jenis: "tidak", tawaran: false };
  const sungguhan = tanya.filter((k) => !BASA_BASI.test(k));
  return sungguhan.length ? { jenis: "sungguhan", tawaran: sungguhan.some((k) => TAWARAN.test(k)) } : { jenis: "basa-basi", tawaran: false };
}

/** Pesan ini mungkin penutup (belum melihat balasan kita). Murah: dipakai sebelum membaca histori. */
export const mungkinPenutup = (teks: string): boolean => urai(teks) !== null || MENGUNDUR.test(teks.trim());

/**
 * Pesan pelanggan ini menutup obrolan dan tidak perlu dibalas? `balasan` = yang terakhir kita tulis sebelum pesan itu (AI,
 * admin, atau pesan otomatis); null = tidak ada di histori, artinya ia menanggapi pesan yang dikirim di luar chat ini.
 */
export function tidakPerluDibalas(teks: string, balasan: string | null): boolean {
  const isi = urai(teks);
  if (!isi) return MENGUNDUR.test(teks.trim()) && (balasan === null || bertanya(balasan).jenis !== "sungguhan");
  const hanyaIya = isi.iya && !isi.paham && !isi.makasih;
  if (balasan === null) return (isi.paham || isi.makasih) && !isi.tidak;
  const { jenis, tawaran } = bertanya(balasan);
  // "Belum kak", "nggak": ada yang belum beres, kecuali menjawab "ada lagi yang bisa dibantu?".
  if (isi.tidak && !isi.makasih) return jenis === "basa-basi" && !isi.paham;
  if (jenis === "tidak") return true;
  // "Ada yang bisa dibantu?" -> "iya" berarti ada; "nggak kak" atau "ok makasih" berarti selesai.
  if (jenis === "basa-basi") return !hanyaIya;
  if (isi.reaksi || isi.iya) return false;
  return isi.makasih && (isi.tidak || !isi.paham || !tawaran);
}

/**
 * Pesan pelanggan terakhir di chat ini tidak perlu dibalas? `pesan` terbaru dulu, mulai dari pesan itu sendiri. Penutup
 * beruntun ("baik", "baik") dinilai terhadap balasan kita yang sama; pertanyaan yang belum dijawab membatalkannya.
 */
export function obrolanSelesai(pesan: { peran: number; teks: string }[]): boolean {
  if (!pesan.length || pesan[0].peran !== 0) return false;
  let i = 0;
  while (i < pesan.length && pesan[i].peran === 0) {
    if (!mungkinPenutup(pesan[i].teks)) return false;
    i++;
  }
  const kita: string[] = [];
  for (; i < pesan.length && pesan[i].peran !== 0 && kita.length < 3; i++) kita.unshift(pesan[i].teks);
  return tidakPerluDibalas(pesan[0].teks, kita.length ? kita.join("\n") : null);
}
