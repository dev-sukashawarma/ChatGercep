// Uji: AI belajar gaya bahasa admin (gaya-admin.ts) dan kendali balas/diam per kontak (kontak.ts), termasuk nomor resmi
// yang memakai pengetahuan nomor lain (otak_dari). AI & WhatsApp tiruan, PostgreSQL sungguhan, embedding sungguhan bila ada.
// Pakai (dari akar proyek): node --import ./uji/loader.mjs uji/uji-gaya-kontak.mjs
import assert from "node:assert/strict";
import { mkdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { mulaiPg } from "./pg-lokal.mjs";

const tmp = path.join(os.tmpdir(), "wa-uji-gaya");
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const pg = await mulaiPg({ dir: path.join(tmp, "pg"), sementara: true });
Object.assign(process.env, { DATABASE_URL: pg.url, DATA_DIR: path.join(tmp, "kosong"), AUTH_SECRET: "r".repeat(48), AI_PENYEDIA: "openai", AI_API_KEY: "uji", AI_MODEL: "model-uji", AI_API_URL: "http://ai.uji/v1", GAYA_ADMIN: "aktif" });
const lib = (f) => import(pathToFileURL(path.join(process.cwd(), f)).href);
const { db, sekarang } = await lib("src/lib/db.ts");
const D = await lib("src/lib/gaya-admin-def.ts");
const G = await lib("src/lib/gaya-admin.ts");
const N = await lib("src/lib/numbers.ts");
const K = await lib("src/lib/knowledge.ts");
const KT = await lib("src/lib/kontak.ts");
const PL = await lib("src/lib/pelajaran.ts");
const { catatPesan } = await lib("src/lib/percakapan.ts");
const { balasanLalu, buangBasaBasiUlang } = await lib("src/lib/gaya.ts");
const sql = await db();
let lolos = 0;
const cek = async (nama, fn) => (await fn(), (lolos += 1), console.log(`  ok  ${nama}`));

const minta = [];
let jawabAi = () => "{}";
const asli = globalThis.fetch;
globalThis.fetch = async (url, o) => {
  if (!String(url).startsWith("http://ai.uji/")) return asli(url, o);
  const b = JSON.parse(o.body);
  minta.push(b);
  return new Response(JSON.stringify({ model: "model-uji", choices: [{ message: { content: jawabAi(b.messages.at(-1).content) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200, headers: { "content-type": "application/json" } });
};

await cek("balasan yang boleh ditiru: tanpa kata kasar, data pribadi, dan janji yang tidak bisa ditepati AI", () => {
  for (const t of ["hihi oceeee kak, ditunggu repeat ordernyaa😍", "iyaa kaka, aman kok😁", "boleh banget kakk"]) assert.ok(D.layakDitiru(t), t);
  for (const t of ["ini kakk udah sampe banyuasin paketnya", "estimasi tiba besok ya ka", "pesanan kamu perkiraan sampai besok yupsss", "testing", "nanti aku bantu push yaa kak", "samaa-samaaa kak, maaf yaa kak jadi nunggu lama"]) assert.ok(!D.layakDitiru(t), `kabar pesanan orang lain: ${t}`);
  for (const t of ["lu mau pake ga?", "iya anjai sialan ya", "rese ni ai bjir", "gua transfer nanti", "resinya JX0123456789 ya kak", "https://vt.tokopedia.com/t/ZS9", "harganya 129rb yaa", "totalnya Rp 150.000 kak", "[Lampiran media]", "ok", "aku cek dulu ya kak, tunggu sebentar"]) assert.ok(!D.layakDitiru(t), t);
  assert.ok(D.layakDitiru("lagi disiapin ya kak, tim selalu rapi"), "'lagi' dan 'selalu' bukan kata kasar");
});

await cek("nama pelanggan dibuang dari contoh, juga yang dipanjangkan; kata biasa tetap", () => {
  assert.equal(D.buangNama("hihi oceeee kak yusuppp, ditunggu repeat ordernyaa😍", "YUSUP NASRULLOH"), "hihi oceeee kak, ditunggu repeat ordernyaa😍");
  assert.equal(D.buangNama("okeey Kak Rudi makasii", "toko maju"), "okeey Kak makasii");
  assert.equal(D.buangNama("ini kakk den udah sampe", "Deny Syaputra"), "ini kakk udah sampe");
  assert.equal(D.buangNama("boleh kak langsung order aja", "Kakak"), "boleh kak langsung order aja");
});

await cek("kebiasaan mengetik diukur dari tulisan aslinya", () => {
  const a = D.ukurGaya(["iyaa kak", "siapp kakk 😁", "Boleh kak.", "okeey ditunggu yaa😁"]);
  assert.deepEqual([a.hurufKecil, a.titik, a.emoji, a.panjangkan, a.emojiKhas], [0.75, 0.25, 0.5, 0.75, ["😁"]]);
});

await cek("penutup basa-basi & emoji yang sama tidak diulang di obrolan yang sama", () => {
  const lalu = balasanLalu(["[29 Des 12.14] Pelanggan: udah sampai kak", "[29 Des 12.14] Kamu (AI): Syukur deh! Kalau butuh info lainnya, kabari saja ya Kak 😊"]);
  assert.equal(lalu.length, 1);
  assert.equal(buangBasaBasiUlang("Siapp Kak, ditunggu ya! Kalau nanti mau tanya-tanya lagi, kabari saja ya Kak 😊", lalu), "Siapp Kak, ditunggu ya!");
  assert.equal(buangBasaBasiUlang("Siapp Kak, ditunggu ya! 😊", lalu), "Siapp Kak, ditunggu ya!");
  assert.equal(buangBasaBasiUlang("Kalau mau tanya lagi kabari ya 😁", lalu), "Kalau mau tanya lagi kabari ya 😁", "satu-satunya kalimat tidak dibuang");
  for (const t of ["Pakai tipis dulu ya kak. Kalau masih gatal, hubungi dokter dulu ya", "Siap kak. Kalau mau ditukar, kabari sambil kirim foto produknya ya", "Bisa kak. Kalau udah transfer kabari lagi ya"]) assert.equal(buangBasaBasiUlang(t, lalu), t, `kalimat penting tetap: ${t}`);
  assert.equal(buangBasaBasiUlang("Halo! Ada yang bisa dibantu, Kak?", []), "Halo! Ada yang bisa dibantu, Kak?");
  const link = "Ini kak. Kalau mau order langsung chat atau buka https://clorismen.co.id/cari ya";
  assert.equal(buangBasaBasiUlang(link, lalu), link, "kalimat berisi link tidak pernah dibuang");
});

// ---------- Nomor CS (2) punya pengetahuan; nomor resmi (3) memakai otaknya ----------
const u = null; // tanpa pemilik: penyedia AI dari env
const cs = await N.tambahNomor("CS", u);
const resmi = await N.tambahNomor("Call Center", u);
await sql`UPDATE numbers SET jalur = 'resmi', otak_dari = ${cs.id} WHERE id = ${resmi.id}`;
globalThis.__waNomor.janji = null;
const chat = async (kunci, telepon, nama, isi) => {
  let t = sekarang() - 3600;
  for (const [peran, teks] of isi) {
    await catatPesan({ numberId: resmi.id, kunci, peran, teks, waktu: ++t, telepon, nama });
    if (peran === 2) await PL.pelajariBalasan({ numberId: resmi.id, kunci, jawaban: teks, waktu: t });
  }
};
await chat("beli", "6281200000001", "Yusup Nasrulloh", [
  [0, "udah sampai kak paketnya"], [2, "alhamdulillah, makasii udah order kak yusupp😍"],
  [0, "cara pakai sabunnya gimana ya kak"], [2, "dipake pagi sama malem yaa kak, busain dulu di tangan"],
  [0, "nanti saya order lagi"], [2, "hihi oceeee kak, ditunggu repeat ordernyaa😁"],
]);
await chat("beli2", "6281200000002", "Deny", [
  [0, "paket saya lama banget kak"], [2, "yahh kesel banget pasti yaa kak"],
  [0, "bisa buat kulit berminyak?"], [2, "bisaa banget kak, justru cocok buat yang berminyak"], [2, "aku cek dulu ya kak, tunggu sebentar"],
]);
await chat("kantor", "6281200000003", "Ninis Admin", [
  [0, "cuti gimana"], [2, "aku mau ajuin cuti sabun kantor besok yaa kak"], [2, "lu gimana sih anjai"], [2, "omset reward seller turun kaya kemaren kak"],
]);
const idPesan = Object.fromEntries((await sql`SELECT id, teks FROM pesan_chat WHERE peran = 2`).map((r) => [r.teks, r.id]));

await cek("belum dinilai: balasan dari nomor resmi belum dipakai sebagai sumber jawaban", async () => {
  assert.equal((await PL.konteksPelajaran(cs.id, "sabunnya:* | cuti:*", "", resmi.id)).n, 0);
});

await cek("basa-basi: hanya daftar kata tertutup, jadi tidak bisa membawa isi obrolan", () => {
  for (const t of ["okeeyy masama ka", "okeey kak terimakasii yaa", "owkiyyy kakk masamaa yaa", "siapp kakak 😁"]) assert.ok(D.basaBasi(t), t);
  for (const t of ["okeey bang rudolf terimakasii", "done yaa ka omsetnya", "ok", "iyaa kak, jadi csm nya 80pcs yaa", "yang tiktok 2 kak"]) assert.ok(!D.basaBasi(t), t);
});

/** Jawaban AI tiruan untuk pemilahan: `putusan(isiChat)` -> {jenis, bukti}. */
const pilah = (isi, putusan) => JSON.stringify({ chat: Object.fromEntries(isi.split("\n\n").map((b) => [/^\[(C\d+)\]/.exec(b)[1], putusan(b)])) });
const RANGKUM = { arahan: ["Memanggil pelanggan \"kak\".", "Harganya selalu Rp 50.000", "bilang lu gua"], kata: ["oceeee", "yaa", "karanganku", "anjai"], nama: ["yusupp"] };

await cek("pelanggan hanya bila buktinya benar-benar ditulis lawan bicara; tanda obrolan kerja menggugurkan", async () => {
  const b = (id, nama, ...isi) => ({ id, nama, baris: isi.map(([peran, teks], i) => ({ id: id * 100 + i, peran, teks })) });
  const chat = [
    b(1, "Budi", [0, "sabun ini buat kulit berminyak bisa kak?"], [2, "bisaa kak"]),
    b(2, "Karang", [0, "siap nanti dikabari"], [2, "okeey"]),
    b(3, "Ine", [0, "kamu input order seller di dashboard ya"], [2, "omset hari ini berapa kak"]),
    b(4, null, [2, "Ditungguin di depan ya"], [2, "tolong"]),
    b(5, "Tes", [0, "test"], [2, "testing"]),
  ];
  let tanyaan = "";
  const h = await D.pilahChat(chat, async (sistem, isi) => ((tanyaan += isi), pilah(isi, (x) => (x.includes("sabun") ? { jenis: "pelanggan", bukti: "sabun ini buat kulit berminyak bisa kak?" } : x.includes("test") ? { jenis: "pelanggan", bukti: "test" } : { jenis: "pelanggan", bukti: "saya mau beli sabunnya kak" }))));
  assert.deepEqual([...h].sort(), [[1, 1], [2, 2], [3, 2], [4, 2], [5, 2]]);
  assert.doesNotMatch(tanyaan, /omset|Ditungguin/, "yang jelas internal tidak dikirim ke AI");
  assert.match(tanyaan, /nama LAWAN: Budi/);
  assert.equal((await D.pilahChat(chat.slice(0, 1), async () => "rusak")).size, 0, "jawaban rusak = belum dinilai, bukan pelanggan");
});

await cek("chat dipilah, contoh hanya dari pelanggan dan basa-basi, nama dibuang", async () => {
  jawabAi = (isi) => (isi.startsWith("[C1]")
    ? pilah(isi, (b) => (b.includes("paketnya") ? { jenis: "pelanggan", bukti: "udah sampai kak paketnya" } : b.includes("berminyak") ? { jenis: "pelanggan", bukti: "bisa buat kulit berminyak?" } : { jenis: "pelanggan", bukti: "cuti gimana ya kak" }))
    : "```json\n" + JSON.stringify({ ...RANGKUM, contoh: [idPesan["hihi oceeee kak, ditunggu repeat ordernyaa😁"]] }) + "\n```");
  const g = await G.belajarGaya(resmi.id);
  assert.doesNotMatch(JSON.stringify(minta), /6281200000001/);
  const teks = g.contoh.map((c) => c.jawab);
  assert.equal(teks[0], "hihi oceeee kak, ditunggu repeat ordernyaa😁", "pilihan AI didahulukan");
  assert.ok(teks.includes("alhamdulillah, makasii udah order kak😍"), "nama pelanggan dibuang");
  assert.doesNotMatch(teks.join("|"), /cuti|anjai|omset|tunggu sebentar/);
  assert.deepEqual([g.arahan, g.kata], [["Memanggil pelanggan \"kak\"."], ["oceeee", "yaa"]]);
  assert.deepEqual((await sql`SELECT kunci, pihak FROM percakapan ORDER BY kunci`).map((r) => [r.kunci, r.pihak]), [["beli", 1], ["beli2", 1], ["kantor", 2]]);
});

await cek("cap internal tidak pernah dicabut otomatis; hasil versi lama tidak dipakai dan dipelajari ulang", async () => {
  await sql`UPDATE percakapan SET pihak = 2 WHERE kunci = 'beli2'`;
  await G.belajarGaya(resmi.id, true);
  assert.equal((await sql`SELECT pihak FROM percakapan WHERE kunci = 'beli2'`)[0].pihak, 2);
  await sql`UPDATE percakapan SET pihak = 1 WHERE kunci = 'beli2'`;
  await sql`UPDATE numbers SET gaya_admin = jsonb_set(gaya_admin, '{versi}', '1') WHERE id = ${resmi.id}`;
  globalThis.__waGaya.memo.clear();
  assert.equal(await G.gayaUntuk(resmi.id, cs.id), null);
  assert.ok((await G.belajarGaya(resmi.id)).contoh.length, "tanpa paksa pun dipelajari ulang");
});

await cek("tanpa balasan baru tidak memanggil AI lagi; bahan baru ditahan sampai jedanya lewat", async () => {
  assert.equal(await G.belajarGaya(resmi.id), null);
  await chat("beli", "6281200000001", "Yusup", Array.from({ length: 6 }, (_, i) => [2, `makasii banyak kak ${"i".repeat(i + 1)}`]));
  const n = minta.length;
  assert.equal(await G.belajarGaya(resmi.id), null, "belum lewat jeda");
  assert.equal(minta.length, n);
});

await cek("pesan sistem nomor resmi: gaya & balasan admin ikut lewat otak nomor CS; chat internal tidak", async () => {
  const nCs = await N.nomorById(cs.id);
  const o = { posisi: { balasan: 1, detikSejakBalasan: 60 }, nomorChat: await N.nomorById(resmi.id), obrolan: { pesan: "sabunnya dipakai gimana kak?" } };
  const { sistem, pelajaran } = await K.susunSistem(nCs, "sabunnya dipakai gimana kak? cuti", o);
  assert.match(sistem, /<gaya_admin>[\s\S]*Admin: hihi oceeee|<gaya_admin>[\s\S]*Admin: dipake pagi/);
  assert.equal(pelajaran, 1);
  assert.match(sistem, /Admin: dipake pagi sama malem yaa kak/);
  assert.doesNotMatch(sistem, /ajuin cuti|omset|anjai/);
  assert.ok(sistem.indexOf("<gaya_admin>") > sistem.indexOf("</gaya_ngobrol>") && sistem.indexOf("<gaya_admin>") < sistem.indexOf("<aturan_inti>"), "aturan inti tetap terakhir");
  // Nomor CS sendiri ikut memakai gaya admin yang sama; tugas tanpa posisi (follow-up) tidak.
  assert.match((await K.susunSistem(nCs, "halo", { posisi: o.posisi })).sistem, /<gaya_admin>/);
  assert.doesNotMatch((await K.susunSistem(nCs, "halo", {})).sistem, /<gaya_admin>/);
  await N.setBelajar(resmi.id, false);
  assert.doesNotMatch((await K.susunSistem(nCs, "halo", { ...o, nomorChat: await N.nomorById(resmi.id) })).sistem, /<gaya_admin>|Balasan admin sebelumnya/);
  await N.setBelajar(resmi.id, true);
});

await cek("mode percobaan, nomor di luar CS ChatGerCep (tanpa MODE=mesin / GAYA_ADMIN): tidak belajar dan tidak memakai gaya, tanpa memanggil AI", async () => {
  delete process.env.GAYA_ADMIN;
  process.env.BELAJAR_PINTAR = "percobaan";
  const n = minta.length;
  assert.equal(await G.belajarGaya(resmi.id, true), null);
  assert.equal(await G.gayaUntuk(resmi.id, cs.id), null);
  assert.equal(minta.length, n);
  delete process.env.BELAJAR_PINTAR;
  process.env.GAYA_ADMIN = "aktif";
});

await cek("jawaban AI yang rusak tidak menghapus gaya yang sudah dipelajari", async () => {
  jawabAi = () => "maaf saya tidak bisa";
  await sql`UPDATE percakapan SET pihak = NULL WHERE kunci LIKE 'beli%'`;
  await G.belajarGaya(resmi.id, true);
  assert.ok((await G.gayaUntuk(resmi.id, cs.id)).contoh.length >= 5);
});

// ---------- Kontak ----------
await cek("nomor dirapikan: 08, +62, 8xx, 620; yang bukan nomor ditolak", () => {
  for (const t of ["0812-0000-0009", "+62 812 0000 0009", "81200000009", "62081200000009"]) assert.equal(KT.rapikanTelepon(t), "6281200000009");
  for (const t of ["", "123", "abc", null]) assert.equal(KT.rapikanTelepon(t), null);
});
const diam = (t, umum) => KT.kontakDiabaikan(resmi.id, t, `${t}@s.whatsapp.net`, umum);
await cek("tiga aturan per kontak, juga di nomor resmi: umum ikut sakelar, balas selalu dibalas, diam tidak pernah", async () => {
  assert.equal(await KT.simpanKontak(resmi.id, [{ telepon: "6281200000003", nama: "Ninis", aturan: "diam" }, { telepon: "6281200000004", nama: "Andi" }, { telepon: "6281200000005", nama: "Budi", aturan: "balas" }]), 3);
  assert.deepEqual(await Promise.all(["6281200000003", "6281200000004", "6281200000005", "6281200000099"].map((t) => diam(t, false))), [true, false, false, false]);
  assert.deepEqual(await Promise.all(["6281200000003", "6281200000004", "6281200000005", "6281200000099"].map((t) => diam(t, true))), [true, true, false, false]);
  await KT.simpanKontak(resmi.id, [{ telepon: "6281200000003", nama: "Ninis Admin" }]);
  assert.equal(await diam("6281200000003", false), true, "impor ulang tanpa aturan tidak mengubah pilihan");
  await KT.simpanKontak(resmi.id, [{ telepon: "6281200000003", aturan: "balas" }]);
  assert.equal(await diam("6281200000003", true), false);
  const d = await KT.kontakUntukApi(resmi.id, { cari: "0812000000" });
  assert.deepEqual([d.data.map((k) => [k.nama, k.aturan]), d.jumlah], [[["Andi", "umum"], ["Budi", "balas"], ["Ninis Admin", "balas"]], { umum: 1, balas: 2, diam: 0 }]);
  assert.equal((await KT.kontakUntukApi(resmi.id, { batas: 2 })).adaLagi, true);
});
await cek("saran: lawan bicara yang dinilai internal dan belum tersimpan", async () => {
  assert.deepEqual(await KT.saranKontak(resmi.id), []);
  assert.equal(await KT.hapusKontak(resmi.id, ["6281200000003"]), 1);
  assert.deepEqual(await KT.saranKontak(resmi.id), [{ telepon: "6281200000003", nama: "Ninis Admin" }]);
});
await cek("kontak yang tidak dibalas AI tidak ikut dikirim untuk dipelajari", async () => {
  await KT.simpanKontak(resmi.id, [{ telepon: "6281200000003", aturan: "diam" }]);
  let isi = "";
  jawabAi = (x) => ((isi += x), "{}");
  await G.belajarGaya(resmi.id, true);
  assert.match(isi, /\[C2\]/);
  assert.doesNotMatch(isi, /cuti|\[C3\]/);
});
await cek("ukuran: 5.000 kontak tetap ringan (periksa per pesan, daftar, simpan) & pilih contoh gaya", async () => {
  const t0 = performance.now();
  for (let i = 0; i < 5000; i += 1000) await KT.simpanKontak(resmi.id, Array.from({ length: 1000 }, (_, j) => ({ telepon: `62813${String(10000000 + i + j)}`, nama: `Kontak ${i + j}` })));
  const t1 = performance.now();
  await diam("6281310000001", true);
  const t2 = performance.now();
  for (let i = 0; i < 1000; i++) await diam(`62813${10000000 + i}`, true);
  const t3 = performance.now();
  await KT.kontakUntukApi(resmi.id, { cari: "Kontak 49" });
  const t4 = performance.now();
  const g = await G.gayaUntuk(resmi.id, cs.id);
  await G.pilihContoh(g, "pemanasan");
  const t5 = performance.now();
  for (let i = 0; i < 20; i++) await G.pilihContoh(g, `sabun ini buat kulit apa kak ${i}`);
  const t6 = performance.now();
  console.log(`        (simpan 5.000: ${(t1 - t0).toFixed(0)} ms; muat pertama ${(t2 - t1).toFixed(1)} ms; per pesan ${((t3 - t2) / 1000).toFixed(4)} ms; cari ${(t4 - t3).toFixed(1)} ms; pilih contoh ${((t6 - t5) / 20).toFixed(1)} ms dari ${g.contoh.length})`);
  assert.ok((t3 - t2) / 1000 < 1 && t4 - t3 < 200);
});
console.log(`\n${lolos} uji lolos`);
await sql.end({ timeout: 1 });
await pg.berhentiSementara?.();
process.exit(0);
