// Uji pesan penutup yang tidak dibalas: src/lib/penutup.ts. Kasusnya dari chat Clorismen 2026-12-30.
// Pakai (dari akar proyek): node --no-warnings --import ./uji/loader.mjs uji/uji-penutup.mjs
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
const { tidakPerluDibalas: diam, obrolanSelesai } = await import(pathToFileURL(path.join(process.cwd(), "src/lib/penutup.ts")).href);
const NANTI = "okeeyy kakk ditunggu yaa, kabari aja kalau mau order nanti 😊";
const BASA = "haloo kakkk, ada lagi yang mau ditanyakan? 😁";
const KIRIM = "Paketnya Rp199.000 kak. Mau aku kirim linknya?";
let n = 0;
const cek = (harap, balasan, daftar) => { for (const t of daftar) { assert.equal(diam(t, balasan), harap, `${JSON.stringify(t)} setelah ${JSON.stringify(balasan)}`); n++; } };

cek(true, NANTI, ["Baik", "Ok", "oke dir", "makasih dir", "siap kak dira", "okee", "Okeyy kak", "oke kak makasih ya", "makasihh", "Siap kak", "ok sip", "ok kak siap", "okok kak makasih sbelumnyaa", "iyaa kak", "iya", "👍", "🙏🙏", "[Stiker]", "Makasih\n[Stiker]", "baiklah", "Alhamdulillah makasih kak", "terima kasih banyak infonya min", "wkwkwk", "Baik ka, nnti saya info lagi ya", "oke nanti saya kabari lagi kak", "ok sip  terima kasih", '↩ "ditunggu ya kak"\nBaik']);
cek(true, "haha santai aja kakk, yang penting udah dibersihkan yaa biar makin segar mukanya😊", ["Ok"]);
cek(true, "yang ini aku belum bisa jawab pasti, Kak. Nanti tim kami yang jelasin langsung di sini ya 🙏", ["Baik"]);
cek(true, BASA, ["nggak kak", "engga makasih", "ok makasih", "Baik", "tidak ada".replace(" ada", ""), "udah cukup kak"]);
// Menanggapi pesan otomatis yang dikirim di luar chat ini.
cek(true, null, ["Ok", "Baik kak", "makasih kak"]);
cek(false, null, ["Iyaa", "Iy", "halo", "[Stiker]", "nggak"]);
// Jawaban atas pertanyaan kita bukan penutup.
cek(false, KIRIM, ["iya", "ok", "oke kak", "ok makasih", "👍", "iya makasih", "boleh", "nggak", "[Stiker]"]);
cek(true, KIRIM, ["makasih kak", "nggak makasih kak"]);
cek(true, "yuk diorder, mau langsung diorder kakk?", ["ok makasih kak"]);
cek(false, "mau langsung diorder kakk?", ["ok", "iya kak"]);
cek(false, BASA, ["iya", "ada kak"]);
cek(false, "Ketik *YA* untuk lanjut", ["ya", "ok"]);
cek(false, "kalau mau aku kirimin linknya yaa", ["ok", "iya kak"]);
// Masih ada yang perlu dijawab.
cek(false, NANTI, ["belum kak", "ga bisa kak", "oke, berapa ongkirnya?", "ok saya pesan 2", "makasih, linknya mana", "Nnti kalo mau order saya info ko ka", "udah bener itu kok", "oke lanjut", "ok gas", "siap bayar", "baik kak barangnya bocor", "[Foto]", "oke tapi kok lama ya", "wait", "halo kak", "Kak dira aku mau order ya", "dir", "ok nanti dikirim kapan", "iya kak tapi belum sampai", ""]);

const o = (...x) => obrolanSelesai(x.reverse().map(([peran, teks]) => ({ peran, teks })));
assert.equal(o([1, NANTI], [0, "Baik"]), true);
assert.equal(o([1, NANTI], [0, "Baik"], [0, "Baik"]), true, "penutup beruntun");
assert.equal(o([1, NANTI], [0, "ongkirnya berapa"], [0, "makasih"]), false, "pertanyaan yang belum dijawab tidak tertutup oleh makasih");
assert.equal(o([2, "mau yang mana kak?"], [2, "[Lampiran media]"], [0, "ok"]), false, "pertanyaan admin sebelum fotonya tetap dihitung");
assert.equal(o([0, "Baik"], [1, NANTI]), false, "yang terakhir balasan kita");
assert.equal(o([0, "Ok"]), true);
assert.equal(obrolanSelesai([]), false);
console.log(`LOLOS ${n + 7} uji pesan penutup`);
