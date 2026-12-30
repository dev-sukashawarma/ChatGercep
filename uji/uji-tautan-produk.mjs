// Uji link produk & produk yang sedang dibahas: src/lib/tautan-produk.ts, blokKatalog (kode link), dan tanyaAiTerjaga
// (kode -> link asli, jawaban yang meleset ditulis ulang, beranda -> link produk). AI = server tiruan, tanpa jaringan.
// Pakai (dari akar proyek): node --no-warnings --import ./uji/loader.mjs uji/uji-tautan-produk.mjs
import assert from "node:assert/strict";
import { mkdirSync, rmSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { mulaiPg } from "./pg-lokal.mjs";

const lib = (f) => import(pathToFileURL(path.join(process.cwd(), f)).href);
const tmp = path.join(os.tmpdir(), "wa-uji-tautan-produk");
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const pg = await mulaiPg({ dir: path.join(tmp, "pg"), sementara: true });
const draf = [];
const diminta = [];
const srv = http.createServer(async (req, res) => {
  let b = "";
  for await (const x of req) b += x;
  diminta.push(JSON.parse(b));
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ choices: [{ message: { content: draf.shift() ?? "(habis)" } }] }));
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
Object.assign(process.env, { AI_PENYEDIA: "openai", AI_API_KEY: "uji", AI_MODEL: "tiruan", AI_API_URL: `http://127.0.0.1:${srv.address().port}`, DATABASE_URL: pg.url, DATA_DIR: path.join(tmp, "kosong") });
const t = await lib("src/lib/tautan-produk.ts");
const { blokKatalog, pilihUntukKirim } = await lib("src/lib/katalog-def.ts");

const web = "https://toko.test";
const p = (id, nama, harga, slug, tersedia = true) => ({ id, nama, harga, tersedia, adaFoto: false, urutan: id, diubah: 0, deskripsi: slug ? `Link beli: ${web}/produk/${slug}\nPerawatan pria.` : "Tanpa link." });
const K = [
  p(1, "Kinclong Clean Skin Series + E-Book + Konsultasi Ahli Kulit", 199000, "paket-komplit"),
  p(2, "Kinclong Paket Clean Skin Series – Clean Skin Series A", 332000, "clean-a"),
  p(3, "Kinclong Paket Clean Skin Series – Clean Skin Series B", 332000, "clean-b"),
  p(4, "Kinclong Brightening Serum – 1 PCS", 79000, "serum-1"),
  p(5, "Kinclong Brightening Serum – 2 PCS", 149000, "serum-2"),
  p(6, "Kinclong Fast Cleansing Foam", 76000, "foam"),
  p(7, "Kinclong Charcoal Soap", 75000, null),
  p(8, "Kinclong Guns Parfume – 1 Pcs", 50000, "guns-1", false),
];
const tawaran = "Untuk wajah berminyak, Kakak bisa pakai Fast Cleansing Foam dengan Brightening Serum tiap pagi.\n\nBiar praktis, ada *Kinclong Clean Skin Series + E-Book + Konsultasi Ahli Kulit* seharga Rp 199.000. Mau coba paket yang itu? 😊";
const id = (l) => l.map((x) => x.id);
let lolos = 0;
const cek = async (nama, fn) => { await fn(); lolos++; console.log(`  ok  ${nama}`); };

await cek("link dibaca dari keterangan; blok katalog memakai kode, bukan alamat", () => {
  assert.equal(t.tautanProduk(K[0]), `${web}/produk/paket-komplit`);
  assert.equal(t.tautanProduk({ deskripsi: "Bagus. Link: https://a.test/x." }), "https://a.test/x");
  assert.equal(t.tautanProduk(K[6]), null);
  assert.equal(t.tautanProduk({ deskripsi: "Beli di website: https://a.test" }), null);
  assert.equal(t.tautanProduk({ deskripsi: "Link: https://..." }), null);
  const blok = blokKatalog(K, { kodeLink: true });
  assert.match(blok, /\[P1\] .*199\.000 — Perawatan pria\. — link: \{\{LINK_P1\}\}/);
  assert.ok(!blok.includes("https://"), "alamat asli tidak ditulis");
  assert.ok(!blok.includes("LINK_P8"), "produk habis tidak diberi link");
  assert.ok(blokKatalog(K).includes(`${web}/produk/paket-komplit`) && !blokKatalog(K).includes("LINK_P"), "pemanggil lain: tetap seperti dulu");
  assert.ok(!blokKatalog([K[6]], { kodeLink: true }).includes("LINK PRODUK"), "tanpa link: aturan link tidak dipasang");
});

await cek("katalog besar (> 40 produk) tidak pernah dikirim sekaligus, walau AI menulis tag semua", () => {
  const banyak = Array.from({ length: 41 }, (_, i) => ({ ...p(100 + i, `Barang ${i}`, 1000 + i, null), adaFoto: true }));
  assert.match(blokKatalog(K), /<kirim_produk>semua<\/kirim_produk>/);
  assert.ok(!blokKatalog(banyak).includes("<kirim_produk>semua"));
  assert.match(blokKatalog(banyak), /TIDAK dikirim sekaligus/);
  const semua = { semua: true, produk: [], materi: [] };
  assert.deepEqual(pilihUntukKirim(banyak, semua), { daftarTeks: false, foto: [], materi: [] });
  assert.equal(pilihUntukKirim(banyak.slice(0, 40), semua).daftarTeks, true);
});

await cek("kode -> alamat asli, juga bila ditulis tidak rapi; kode asing dibuang", () => {
  assert.equal(t.gantiKodeTautan("Ini ya Kak: {{LINK_P1}} 😊", K), `Ini ya Kak: ${web}/produk/paket-komplit 😊`);
  assert.equal(t.gantiKodeTautan("{LINK_P4}, {{ link p5 }}", K), `${web}/produk/serum-1, ${web}/produk/serum-2`);
  assert.equal(t.gantiKodeTautan("[beli di sini]({{LINK_P1}})", K), `beli di sini: ${web}/produk/paket-komplit`);
  assert.equal(t.gantiKodeTautan("Cek {{LINK_P99}}.", K), "Cek.");
  assert.equal(t.gantiKodeTautan("Ini {{LINK_P4, P5}}", K), `Ini ${web}/produk/serum-1 dan ${web}/produk/serum-2`);
  for (const rusak of ["[LINK_P1]", "{{LINK_P}}", "{{LINK_PRODUK_1}}", "{LINK P1}"]) assert.ok(!/LINK/.test(t.gantiKodeTautan(`Cek ${rusak} ya`, K)), rusak);
});

await cek("kejadian asli 2026-12-30: kode link dibungkus aneh tetap jadi link, kode produk tidak sampai ke pelanggan", () => {
  assert.equal(t.gantiKodeTautan("*Paket Komplit* Rp 199.000 ({%LINK_P1%}) yaa kak 😍", K), `*Paket Komplit* Rp 199.000 (${web}/produk/paket-komplit) yaa kak 😍`);
  for (const bentuk of ["{% LINK_P1 %}", "LINK_P1", "<LINK_P1>", "%LINK_P1%", "`LINK_P1`", "{{{LINK_P1}}}"]) assert.equal(t.gantiKodeTautan(`Ini ${bentuk} ya`, K), `Ini ${web}/produk/paket-komplit ya`, bentuk);
  assert.equal(t.gantiKodeTautan("Mau aku kirim link P3K-nya? Blinking LED", K), "Mau aku kirim link P3K-nya? Blinking LED");
  const P = [...K, p(125, "Kinclong Moisturizer", 79000, "moist"), p(12, "Kursi P12 Lipat", 90000, "kursi")];
  const b = (x) => t.buangKodeInternal(x, P);
  assert.equal(b("baru pakai moisturizernya yaa *P125*"), "baru pakai moisturizernya yaa");
  assert.equal(b("harganya Rp89.000 https://toko.test/a-1-pcs {{}}"), "harganya Rp89.000 https://toko.test/a-1-pcs");
  assert.equal(b("Moisturizer [P125] (P125) dan P125, ya"), "Moisturizer dan, ya");
  assert.equal(b("Serum [P4] cocok"), "Serum cocok"); assert.equal(b("*Serum [P4]* cocok"), "*Serum* cocok");
  for (const utuh of ["Kursi P12 ready kak", "Kotak P3K", "ukuran P1 ya", "https://toko.test/P125", "SKU-P125", "resi JP125", "P999 bukan kode kita", "beli 2.\n\nMakasih (ya)"]) assert.equal(b(utuh), utuh, utuh);
});

await cek("produk yang dibahas: tawaran terakhir, varian lewat harga, link, dan pesan pelanggan sendiri", () => {
  assert.deepEqual(id(t.produkDibahas(K, "mana link produk nya mau saya beli", [tawaran, "berminyak"])), [1]);
  assert.deepEqual(id(t.produkDibahas(K, "oke", [`[22 Des 15.19] Kamu (AI): ${tawaran.replace(/\n+/g, " / ")}`])), [1]);
  assert.deepEqual(id(t.produkDibahas(K, "mau", ["Ada Brightening Serum 2 pcs Rp149.000 Kak"])), [5]);
  assert.deepEqual(id(t.produkDibahas(K, "beli", [`Cek ${web}/produk/clean-b ya`])), [3]);
  assert.deepEqual(id(t.produkDibahas(K, "kalau fast cleansing foam ada?", [tawaran])), [6], "pelanggan pindah produk");
  assert.deepEqual(id(t.produkDibahas(K, "mana linknya", ["Halo Kak, ada yang bisa dibantu?"])), []);
  assert.deepEqual(t.produkDibahas([], "mana linknya", [tawaran]), []);
  for (const pindah of ["mau yang serum aja", "mau yang 149rb aja", "ok, ada yang lebih murah?", "yang lain ada?"]) assert.deepEqual(id(t.produkDibahas(K, pindah, [tawaran])), [], pindah);
  assert.deepEqual(id(t.produkDibahas(K, "mau yang 2 aja", ["Brightening Serum 1 PCS Rp79.000 Kak"])), [], "pindah varian");
  for (const tetap of ["mau 2 ya", "yang 199rb itu", "oke gas", "berapa ongkirnya"]) assert.deepEqual(id(t.produkDibahas(K, tetap, [tawaran])), [1], tetap);
  assert.equal(t.fokusBelanja([K[6]], "mana linknya", ["Charcoal Soap Rp75.000"]), undefined, "tanpa link sama sekali: perilaku lama");
  assert.match(t.blokDibahas([K[0]]), /\[P1\].*Rp199\.000, link: \{\{LINK_P1\}\}/);
});

const { tanyaAiTerjaga } = await lib("src/lib/ai.ts");
const tanya = (pesan, fokus) => {
  diminta.length = 0;
  return tanyaAiTerjaga({ sessionId: "u", sistem: `${web} ${blokKatalog(K, { kodeLink: true })}`, pesan, tanpaSoul: true, maksToken: 500 }, `${web} ${web}/member ${blokKatalog(K)} ${pesan}`, { katalog: true, gaya: true, belanja: { produk: K, fokus, pesan } });
};

await cek("kejadian asli 2026-12-22: harga pindah ke paket lain -> ditulis ulang dengan produk & link yang benar", async () => {
  draf.push(`Boleh Kak! Untuk pemesanan Clean Skin Series seharga Rp 332.000, klik ${web} ✨`, "Siap Kak, ini link Clean Skin Series + E-Book Rp199.000: {{LINK_P1}}");
  const j = await tanya("mana link produk nya mau saya beli", [K[0]]);
  assert.equal(diminta.length, 2);
  assert.match(diminta[1].messages[0].content, /tidak nyambung dengan produk yang sedang dibahas.*Rp199\.000.*\{\{LINK_P1\}\}/s);
  assert.equal(j.teks, `Siap Kak, ini link Clean Skin Series + E-Book Rp199.000: ${web}/produk/paket-komplit`);
});

await cek("lewat AI: kode bocor dibersihkan, tag kirim foto dengan kode yang sama tetap terbaca", async () => {
  draf.push("Pagi sama malam Kak, lanjut serumnya {%LINK_P4%} *[P4]* {{}}\n<kirim_produk>P4</kirim_produk>");
  const j = await tanya("sabunnya dipakai kapan", []);
  assert.equal(diminta.length, 1);
  assert.equal(j.teks, `Pagi sama malam Kak, lanjut serumnya ${web}/produk/serum-1`);
  assert.deepEqual(j.kirimProduk?.produk, [4]);
});

await cek("hanya beranda -> diganti link produk tanpa memanggil AI lagi", async () => {
  draf.push(`Bisa langsung pesan paket Rp199.000 di ${web} ya Kak 😊`);
  const j = await tanya("mau beli dong yang itu", [K[0]]);
  assert.equal(diminta.length, 1);
  assert.equal(j.teks, `Bisa langsung pesan paket Rp199.000 di ${web}/produk/paket-komplit ya Kak 😊`);
});

await cek("diminta link tapi tidak diberi -> ditulis ulang; tetap bandel -> tulisan ulang tetap dikirim, bukan jawaban aman", async () => {
  draf.push("Boleh Kak, langsung cek di website kami ya.", "Langsung cek website kami ya Kak.");
  const j = await tanya("link nya mana", [K[0]]);
  assert.equal(diminta.length, 2);
  assert.equal(j.aman, false);
  assert.equal(j.teks, "Langsung cek website kami ya Kak.");
});

await cek("tidak mengganggu: tanya biasa, produk belum jelas, member area, produk tanpa link", async () => {
  for (const [pesan, fokus, jawab] of [
    ["ini aman buat kulit sensitif?", [K[0]], "Aman Kak, terdaftar BPOM."],
    ["gimana cocok ga buat kulit sensitif", [K[0]], "Cocok Kak, formulanya lembut."],
    ["gimana pesanan saya, belum sampai", [K[0]], "Maaf ya Kak, boleh info nama penerimanya?"],
    ["mau beli", [], `Boleh Kak, mau yang serum atau paket? Lengkapnya di ${web}`],
    ["cara order gimana", [K[6]], `Pesannya lewat ${web} ya Kak`],
    ["link member area mana", [], `Masuk di ${web}/member ya Kak`],
    ["mana link nya", [K[0]], "Siap, aku kirimkan link paket Rp199.000 ya Kak: {{LINK_P1}}"],
    ["mana link nya", [K[3], K[4]], "Yang 1 pcs {{LINK_P4}} atau 2 pcs {{LINK_P5}} Kak?"],
  ]) {
    draf.push(jawab);
    const j = await tanya(pesan, fokus);
    assert.equal(diminta.length, 1, pesan);
    assert.equal(j.teks, t.gantiKodeTautan(jawab, K), pesan);
  }
  assert.equal(t.rapikanBeranda(`Masuk di ${web}/member ya`, { produk: K, fokus: [K[0]], pesan: "mau beli" }), `Masuk di ${web}/member ya`);
});

srv.close();
await (await (await lib("src/lib/db.ts")).db()).end({ timeout: 1 });
await pg.berhenti?.();
console.log(`\nTautan produk: ${lolos} uji lolos`);
process.exit(0);
