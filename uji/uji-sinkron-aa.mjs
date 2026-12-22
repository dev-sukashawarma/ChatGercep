// Uji sinkron data toko akbaralatas.com: susun kartu, saklar per nomor, ETag (304 = tanpa tulis ulang), harga berubah,
// sinyal bertanda tangan lewat route /api/sinkron-aa, galat sumber, dan otak produk (otak-produk.ts): peta semua produk,
// produk yang dibahas, hanya data publik website yang dibaca AI, tanpa pencarian di database.
// Yang asli: src/lib (sinkron-aa.ts, sinkron.ts, knowledge.ts, numbers.ts, db.ts), route handler, dan PostgreSQL 15 sementara.
// Yang tiruan: server akbaralatas.com yang menyajikan uji/data-sinkron-aa-contoh.json (/pengetahuan.json asli, 7 Des 2026).
// Pakai (dari akar proyek): node --import ./uji/loader.mjs uji/uji-sinkron-aa.mjs
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { mulaiPg } from "./pg-lokal.mjs";

const akar = process.cwd();
const tmp = path.join(os.tmpdir(), "wa-uji-sinkron-aa");
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const pg = await mulaiPg({ dir: path.join(tmp, "pg"), sementara: true });
process.env.DATABASE_URL = pg.url;
process.env.DATA_DIR = path.join(tmp, "data-kosong");
const lib = (f) => import(pathToFileURL(path.join(akar, f)).href);
process.env.WA_SKALA_WAKTU ??= "0.2";
const SKALA = Number(process.env.WA_SKALA_WAKTU) > 0 && Number(process.env.WA_SKALA_WAKTU) < 1 ? Number(process.env.WA_SKALA_WAKTU) : 1;
const tidur = (ms) => new Promise((r) => setTimeout(r, Math.max(1, Math.round(ms * SKALA))));

// ---------- akbaralatas.com tiruan ----------
const contoh = JSON.parse(readFileSync(path.join(akar, "uji", "data-sinkron-aa-contoh.json"), "utf8"));
const toko = { data: structuredClone(contoh), panggilan: 0, etagDikirim: [], status: 200 };
const etagData = () => `"${createHash("sha256").update(JSON.stringify({ ...toko.data, dibuat: "" })).digest("base64url").slice(0, 32)}"`;
const server = http.createServer((req, res) => {
  toko.panggilan++;
  toko.etagDikirim.push(req.headers["if-none-match"] ?? null);
  if (toko.status !== 200) {
    res.statusCode = toko.status;
    return res.end("galat");
  }
  const etag = etagData();
  res.setHeader("etag", etag);
  if (req.headers["if-none-match"] === etag) {
    res.statusCode = 304;
    return res.end();
  }
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(toko.data));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const RAHASIA = "rahasia-sinyal-aa-0123456789";
Object.assign(process.env, { SINKRON_AA_URL: `http://127.0.0.1:${server.address().port}/pengetahuan.json`, SINKRON_AA_RAHASIA: RAHASIA });

const { db } = await lib("src/lib/db.ts");
const { tambahNomor } = await lib("src/lib/numbers.ts");
const knowledge = await lib("src/lib/knowledge.ts");
const A = await lib("src/lib/sinkron-aa.ts");
const O = await lib("src/lib/otak-produk.ts");
const route = await lib("src/app/api/sinkron-aa/route.ts");
const sql = await db();

let lolos = 0;
async function uji(nama, fn) {
  const t = performance.now();
  await fn();
  lolos++;
  console.log(`OK  ${nama} (${(performance.now() - t).toFixed(0)} ms)`);
}
const PENANDA = "sinkron:akbaralatas";
const dokOtomatis = async (id) => (await sql`SELECT id, created_at, jumlah_karakter FROM documents WHERE number_id = ${id} AND nama_berkas = ${PENANDA}`)[0];
const isiNomor = async (id) => (await sql`SELECT string_agg(isi, E'\n\n' ORDER BY urutan) AS t FROM chunks WHERE number_id = ${id}`)[0].t ?? "";
const produk = (id) => toko.data.produk.find((p) => p.id === id);
const sinyal = (badan, { waktu = Math.floor(Date.now() / 1000), rahasia = RAHASIA } = {}) =>
  route.POST(
    new Request("http://lokal/api/sinkron-aa", {
      method: "POST",
      body: badan,
      headers: { "x-kb-waktu": String(waktu), "x-kb-tanda": createHmac("sha256", rahasia).update(`${waktu}.${badan}`).digest("hex") },
    }),
  );

try {
  await uji("susun teks: semua produk, harga, link di tiap kartu produk, ukuran kartu", async () => {
    const teks = A.susunTeksAa(contoh);
    for (const p of contoh.produk) {
      assert.match(teks, new RegExp(`^Produk: ${p.nama.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"), `kartu utama ${p.id}`);
      assert.ok(teks.includes(`Landing page (link beli): ${p.link}`), `link ${p.id}`);
    }
    const jc = contoh.produk.find((p) => p.id === "claude-mastery-basic");
    assert.ok(teks.includes(`- Harga Jago Claude: Rp${jc.harga.toLocaleString("id-ID")} (harga normal Rp${jc.hargaCoret.toLocaleString("id-ID")}), sekali bayar.`));
    assert.match(teks, /^Cara beli produk akbaralatas\.com dan link landing page$/m);
    assert.match(teks, /Pertanyaan paket semua produk, bundling, atau beli semua sekaligus: kirim link Paket Lengkap[^\n]*https:\/\/akbaralatas\.com\/produk-all-in/);
    assert.match(teks, /^Kebijakan refund \(akbaralatas\.com\)$/m);
    const kartu = teks.split("\n\n");
    for (const k of kartu) assert.ok(k.length <= 1200, `kartu ${k.length} karakter: ${k.slice(0, 60)}`);
    for (const k of kartu) assert.match(k, /\nKata kunci: /);
    // kartu FAQ / penjelasan / halaman produk tetap membawa link beli produknya
    for (const k of kartu.filter((x) => /^(Tanya jawab|Penjelasan|Isi halaman penjualan) /.test(x))) assert.match(k, /\nLink beli [^\n]+: https:\/\/akbaralatas\.com\//);
    // satu kartu = satu potongan pencarian (tidak terbelah)
    const pot = knowledge.potong(knowledge.rapikanTeks(teks));
    assert.ok(pot.every((p) => p.split("\n\n").every((bagian) => /\nKata kunci: /.test(bagian))));
  });

  await uji("tanpa nomor yang ikut: tidak ada permintaan ke akbaralatas", async () => {
    await A.jalankanAa();
    assert.equal(toko.panggilan, 0);
  });

  const cs = await tambahNomor("CS akbaralatas");
  const lain = await tambahNomor("Nomor lain");
  await knowledge.tambahDokumen({ numberId: lain.id, judul: "Catatan", sumber: "teks", teks: "Jadwal rapat Senin pukul 09.00 di kantor." });

  await uji("saklar nyala: hanya nomor CS yang mendapat data, AI bisa memberi link beli per produk", async () => {
    await A.setNomorSinkronAa(cs.id, true);
    assert.equal(toko.panggilan, 1);
    assert.equal(toko.etagDikirim[0], null, "tarikan pertama tanpa If-None-Match");
    assert.ok(await dokOtomatis(cs.id));
    assert.equal(await dokOtomatis(lain.id), undefined);
    const s = await A.statusSinkronAa();
    assert.equal(s.galat, null);
    assert.equal(s.produk, contoh.produk.length);
    let k = await knowledge.konteksPengetahuan(cs.id, "kak link beli jago claude dimana ya");
    assert.ok(k.teks.includes("https://akbaralatas.com/produk/claude-mastery-basic"), "link Jago Claude");
    assert.equal(k.prioritas, true);
    assert.equal(k.toko, true);
    assert.match(k.teks, /^## DAFTAR PRODUK \(lengkap, /);
    for (const p of contoh.produk) assert.ok(k.teks.includes(`- ${p.nama}`) && k.teks.includes(p.link), `peta memuat ${p.id}`);
    k = await knowledge.konteksPengetahuan(cs.id, "cara belinya gimana kak");
    assert.match(k.teks, /kirim link landing page produk itu persis/);
    k = await knowledge.konteksPengetahuan(cs.id, "ada paket all in bundling semua produk?");
    assert.ok(k.teks.includes("https://akbaralatas.com/produk-all-in"));
    k = await knowledge.konteksPengetahuan(cs.id, "kalau ga cocok bisa refund garansi?");
    assert.match(k.teks, /Kebijakan refund/);
    k = await knowledge.konteksPengetahuan(cs.id, "ugc marketing harganya berapa");
    assert.ok(k.teks.includes("https://akbaralatas.com/produk/ugc-marketing"));
    assert.doesNotMatch(await isiNomor(lain.id), /akbaralatas/);
  });

  await uji("data sama: dijawab 304 (If-None-Match), dokumen tidak ditulis ulang", async () => {
    const a = await dokOtomatis(cs.id);
    await A.jalankanAa();
    assert.equal(toko.panggilan, 2);
    assert.equal(toko.etagDikirim[1], etagData());
    assert.equal((await dokOtomatis(cs.id)).id, a.id);
  });

  await uji("proses baru (deploy): tarikan pertama tanpa ETag supaya format kartu baru terpakai; isi sama = tidak ditulis ulang", async () => {
    const a = await dokOtomatis(cs.id);
    globalThis.__waSinkronAa.penuh = true; // seperti server baru menyala
    const n = toko.etagDikirim.length;
    await A.jalankanAa();
    assert.equal(toko.etagDikirim[n], null, "badan lengkap diminta");
    assert.equal((await dokOtomatis(cs.id)).id, a.id, "susunan sama -> dokumen tetap");
    await A.jalankanAa();
    assert.equal(toko.etagDikirim[n + 1], etagData(), "tarikan berikutnya kembali memakai ETag");
  });

  await uji("harga berubah + 5 sinyal beruntun lewat route -> satu tarikan, harga baru dipakai AI", async () => {
    const p = produk("claude-mastery-basic");
    const lama = p.harga;
    p.harga = 59000;
    const sebelum = toko.panggilan;
    for (let i = 0; i < 5; i++) {
      const r = await sinyal(JSON.stringify({ sumber: "akbaralatas", hash: `h${i}` }));
      assert.equal(r.status, 202);
      await tidur(300);
    }
    await tidur(4500);
    assert.equal(toko.panggilan - sebelum, 1);
    const k = await knowledge.konteksPengetahuan(cs.id, "harga jago claude berapa kak");
    assert.match(k.teks, /Harga Jago Claude: Rp59\.000/);
    assert.ok(!k.teks.includes(`Harga Jago Claude: Rp${lama.toLocaleString("id-ID")}`));
  });

  await uji("sinyal palsu, kedaluwarsa, atau tanpa rahasia ditolak tanpa menarik data", async () => {
    const sebelum = toko.panggilan;
    const badan = '{"sumber":"akbaralatas","hash":"x"}';
    assert.equal((await sinyal(badan, { rahasia: "rahasia-salah-000000000" })).status, 401);
    assert.equal((await sinyal(badan, { waktu: Math.floor(Date.now() / 1000) - 600 })).status, 401);
    const r = RAHASIA;
    delete process.env.SINKRON_AA_RAHASIA;
    try {
      assert.equal((await sinyal(badan)).status, 503);
    } finally {
      process.env.SINKRON_AA_RAHASIA = r;
    }
    await tidur(4000);
    assert.equal(toko.panggilan, sebelum);
  });

  await uji("hanya data website yang dibaca AI: dokumen unggahan lama & catatan internal tidak pernah ikut", async () => {
    const isian = Array.from({ length: 60 }, (_, i) => `Bagian ${i + 1}: harga Jago Claude dulu Rp25.000, link beli lama akbaralatas.com/claude-mastery.html, cerita produk lainnya.`).join("\n\n");
    const lama = await knowledge.tambahDokumen({ numberId: cs.id, judul: "PDF product knowledge lama", sumber: "teks", teks: isian });
    const internal = await knowledge.tambahDokumen({ numberId: cs.id, judul: "TEKNIS", sumber: "teks", teks: "Dokumen internal. Callback pembayaran masuk ke server.js lalu disimpan di SQLite pesanan.db pada server Coolify." });
    try {
      for (const q of ["harga jago claude berapa link belinya", "websitenya pakai database apa, callback pembayaran masuk ke mana, servernya coolify ya?"]) {
        const { sistem, konteks } = await knowledge.susunSistem({ id: cs.id, instruksi: "", belajar: false }, q);
        assert.equal(konteks.toko, true);
        assert.doesNotMatch(sistem, /Rp25\.000|claude-mastery\.html|pesanan\.db|SQLite|Coolify/);
        assert.match(sistem, /Rp59\.000/);
        assert.match(sistem, /JANGAN membahas hal internal toko/);
        assert.match(sistem, /JANGAN bilang belum punya info tentang produk yang ada di DAFTAR PRODUK/);
      }
    } finally {
      await knowledge.hapusDokumen(lama.id, cs.id, true);
      await knowledge.hapusDokumen(internal.id, cs.id, true);
    }
  });

  await uji("sebutan pelanggan dikenali: nama tool, nama lama, salah ketik, dipisah spasi, walau pesan sebelumnya berisi kata umum", async () => {
    const otak = O.bangunOtak(toko.data);
    const kenal = (pesan, lalu = []) => O.cariOtak(otak, pesan, lalu).produk;
    // kasus nyata 22 Des 2026: dulu dijawab "belum punya info produk itu"
    const k = await knowledge.konteksPengetahuan(cs.id, "yang timelapse generator\nyang lain produk yang lain", {
      pesan: "yang timelapse generator",
      sebelumnya: "yang lain produk yang lain",
      lalu: async () => ["yang timelapse generator", "Oh, mau bahas produk lain ya Kak. Produk yang mana nih?", "yang lain produk yang lain"],
    });
    assert.match(k.teks, /## RINCIAN PRODUK YANG SEDANG DIBAHAS: Bikin Video Timelapse AI/);
    assert.match(k.teks, /Timelapse AI Prompt Generator/);
    assert.ok(k.teks.includes("https://akbaralatas.com/produk/ai-timelapse"));
    for (const [pesan, id] of [["time lapse generator", "ai-timelapse"], ["yg timelaps itu kak", "ai-timelapse"], ["mau tanya soal Master Claude Ads", "master-claude-ads"], ["yang robot review google", "panduan-pantaureview"], ["studioflow masih ada?", "studioflow-ai"], ["yang gemini", "prompt-engineering-gemini"]])
      assert.equal(kenal(pesan)[0], id, pesan);
    // kata sehari-hari tidak dikira nama produk
    for (const pesan of ["halo kak", "bisa chat adminnya?", "bayarnya pake apa aja", "kenapa belum dibalas", "ok makasih"]) assert.deepEqual(kenal(pesan), [], pesan);
  });

  await uji("pesan menggantung memakai produk yang terakhir dibahas; produk baru disebut = pindah topik", async () => {
    const otak = O.bangunOtak(toko.data);
    const lalu = ["Panduannya bisa dilihat di https://akbaralatas.com/produk/master-claude-ads ya Kak", "mau tanya iklan fb"];
    let h = O.cariOtak(otak, "saya gaptek, bisa ikut ga? ada videonya?", lalu);
    assert.deepEqual(h.produk, ["master-claude-ads"]);
    h = O.cariOtak(otak, "kalau yang shopee?", lalu);
    assert.equal(h.produk[0], "jago-jualan-shopee");
    // pindah topik dengan sebutan yang lemah: produk yang ditanyakan tetap ikut
    for (const [pesan, id] of [["kalau yang claude ads?", "master-claude-ads"], ["bedanya apa sama yang tiktok", "master-tiktok-ads"]])
      assert.ok(O.cariOtak(otak, pesan, ["Bikin Video Timelapse AI: https://akbaralatas.com/produk/ai-timelapse"]).produk.includes(id), pesan);
    // obrolan sehari-hari bukan nama produk ("up" di "AI Foto Level Up")
    for (const pesan of ["follow up dong kak", "kak up, belum dibales"]) assert.deepEqual(O.cariOtak(otak, pesan, []).produk, [], pesan);
    // AI baru mengirim daftar banyak produk: tidak menunjuk satu produk pun, juga bukan produk lama di luar daftar itu
    const daftar = toko.data.produk.slice(3, 12).map((p) => p.nama + " " + p.link).join("\n");
    assert.deepEqual(O.cariOtak(otak, "oke", [daftar]).produk, []);
    assert.deepEqual(O.cariOtak(otak, "yang pertama berapa", [daftar, "Paket Lengkap ada di https://akbaralatas.com/produk-all-in"]).produk, []);
  });

  await uji("balasan admin untuk satu pembeli (link akses, email, voucher, harga lama) tidak sampai ke pembeli lain di nomor toko", async () => {
    const isi = [
      ["link aksesnya mana", "Ini link aksesnya kak https://drive.google.com/drive/folders/ABC silakan dibuka"],
      ["akses belum masuk", "Aksesnya sudah kami kirim ke budi@contoh.test ya kak silakan dicek"],
      ["akses paketnya berapa", "Akses paket lengkap dulu Rp123.456 sekali bayar ya kak"],
      ["akses dari hp bisa", "Akses materinya bisa dibuka dari HP lewat browser biasa ya kak"],
    ];
    for (const id of [cs.id, lain.id]) for (const [i, [t, j]] of isi.entries()) await sql`INSERT INTO pelajaran(number_id, sidik, pertanyaan, jawaban, terakhir_pada) VALUES (${id}, ${"uji" + i}, ${t}, ${j}, 1)`;
    const { sistem } = await knowledge.susunSistem({ id: cs.id, instruksi: "", belajar: true }, "akses");
    assert.match(sistem, /Akses materinya bisa dibuka dari HP/);
    assert.doesNotMatch(sistem, /drive\.google|budi@contoh|123\.456/);
    // nomor lain tidak berubah
    const { sistem: s2 } = await knowledge.susunSistem({ id: lain.id, instruksi: "", belajar: true }, "akses");
    assert.match(s2, /drive\.google|budi@contoh|123\.456/);
    await sql`DELETE FROM pelajaran`;
  });

  await uji("data belum pernah ditarik versi ini: hanya dokumen otomatis yang dibaca, unggahan lama tetap tidak", async () => {
    const { nilai } = (await sql`SELECT nilai FROM settings WHERE kunci = ${knowledge.KUNCI_DATA_AA}`)[0];
    const memo = globalThis.__waPg.setelan;
    const lama = await knowledge.tambahDokumen({ numberId: cs.id, judul: "TEKNIS", sumber: "teks", teks: "Dokumen internal. Jago Claude harga ditanyakan ke pemilik, callback di server.js." });
    memo.set(knowledge.KUNCI_DATA_AA, null);
    try {
      const { sistem, konteks } = await knowledge.susunSistem({ id: cs.id, instruksi: "", belajar: false }, "harga jago claude callback");
      assert.equal(konteks.toko, undefined);
      assert.match(sistem, /Harga Jago Claude/);
      assert.doesNotMatch(sistem, /server\.js|ditanyakan ke pemilik/);
      assert.match(sistem, /JANGAN membahas hal internal toko/);
    } finally {
      memo.set(knowledge.KUNCI_DATA_AA, nilai);
      await knowledge.hapusDokumen(lama.id, cs.id, true);
    }
  });

  await uji("tanpa pencarian di database & indeks dibangun sekali per perubahan data; ringan per pesan", async () => {
    await knowledge.konteksPengetahuan(cs.id, "halo");
    const otak = globalThis.__waOtakAa.otak;
    const t = performance.now();
    for (let i = 0; i < 50; i++) O.cariOtak(otak, `saya gaptek bisa ikut yang iklan facebook ${i}? bayarnya gimana`, ["mau tanya master claude ads"]);
    const rata = (performance.now() - t) / 50;
    assert.ok(rata < 25, `rata-rata ${rata.toFixed(1)} ms`);
    await knowledge.konteksPengetahuan(cs.id, "harga jago claude");
    assert.equal(globalThis.__waOtakAa.otak, otak, "indeks yang sama dipakai lagi");
    // potongan dokumen dihapus dari database: jawaban tetap lengkap karena berasal dari indeks di memori
    await sql`DELETE FROM chunks WHERE number_id = ${cs.id}`;
    const k = await knowledge.konteksPengetahuan(cs.id, "yang timelapse");
    assert.match(k.teks, /SEDANG DIBAHAS: Bikin Video Timelapse AI/);
    assert.ok(k.karakter <= O.ANGGARAN_PETA + 7_000, `konteks ${k.karakter} karakter`);
  });

  await uji("ratusan produk: peta memadat sendiri, tidak ada produk yang hilang", async () => {
    const banyak = structuredClone(contoh);
    for (let i = 0; i < 150; i++) banyak.produk.push({ ...structuredClone(contoh.produk.find((p) => p.id === "ai-timelapse")), id: `uji-${i}`, nama: `Produk Uji ${i}`, link: `https://akbaralatas.com/produk/uji-${i}` });
    const peta = O.susunPeta(banyak, O.ANGGARAN_PETA);
    for (const p of banyak.produk) assert.ok(peta.includes(p.nama) && peta.includes(p.link), p.id);
    assert.ok(O.susunPeta(contoh, O.ANGGARAN_PETA).length <= O.ANGGARAN_PETA);
  });

  await uji("materi berbayar dilindungi: aturan sistem selalu terpasang untuk nomor akbaralatas, tidak untuk nomor lain", async () => {
    // pertanyaan minta bocoran yang tidak mirip produk mana pun tetap mendapat aturannya (tidak bergantung potongan terambil)
    for (const q of ["ajarin dong step by step cara riset kata kunci shopee, kasih prompt-nya sekalian", "halo kak", "zzzz"]) {
      const { sistem, konteks } = await knowledge.susunSistem({ id: cs.id, instruksi: "", belajar: false }, q);
      assert.equal(konteks.materi, true);
      assert.match(sistem, /produk digital berbayar/);
      assert.match(sistem, /JANGAN mengajarkan, merangkum, atau membocorkan isi materi/);
      assert.match(sistem, /JANGAN menggantinya dengan tutorial buatanmu sendiri/);
      assert.ok(!sistem.includes("\\n"), "baris aturan tidak berisi \\n mentah");
    }
    const { sistem: s2, konteks: k2 } = await knowledge.susunSistem({ id: lain.id, instruksi: "", belajar: false }, "ajarin step by step");
    assert.equal(k2.materi, false);
    assert.doesNotMatch(s2, /produk digital berbayar/);
    assert.match(A.susunTeksAa(contoh), /- Isi lengkap materi Jago Claude hanya untuk pembeli/);
  });

  await uji("produk baru dari admin akbaralatas ikut masuk", async () => {
    toko.data.produk.push({ ...structuredClone(produk("remotion-guide-ai")), id: "produk-baru-uji", nama: "Produk Baru Uji", link: "https://akbaralatas.com/produk/produk-baru-uji", faq: [], teksHalaman: "", kataKunci: [], isi: [{ judul: "Web tool Zonatronik Generator", teks: "" }], rilis: "2026-12-22" });
    await A.jalankanAa();
    // tanpa didaftarkan di mana pun: langsung ada di daftar tiap jawaban, sebutannya dari datanya sendiri
    let k = await knowledge.konteksPengetahuan(cs.id, "halo");
    assert.ok(k.teks.includes("- Produk Baru Uji") && k.teks.includes("https://akbaralatas.com/produk/produk-baru-uji"));
    k = await knowledge.konteksPengetahuan(cs.id, "yang zonatronik generator itu apa");
    assert.match(k.teks, /SEDANG DIBAHAS: Produk Baru Uji/);
    k = await knowledge.konteksPengetahuan(cs.id, "ada produk terbaru apa?");
    assert.match(k.teks, /Produk terbaru akbaralatas\.com[^\n]*\n- Produk Baru Uji, rilis 22 Desember 2026/);
    assert.equal((await A.statusSinkronAa()).produk, contoh.produk.length + 1);
  });

  await uji("produk di situs sendiri (VideoJualan): dikenal, diarahkan ke situsnya, bukan 'belum dijual'", async () => {
    const vj = { ...structuredClone(produk("remotion-guide-ai")), id: "videojualan", nama: "VideoJualan", luar: true, harga: null, hargaCoret: null, link: "https://videojualan.com/affiliasi", kataKunci: ["affiliate", "naskah"], subjudul: "", judul: "", deskripsi: "Tempel link produk, videonya dibuatkan AI.", isi: [], dapat: [], langkah: [], faq: [], teksHalaman: "" };
    const { teks, produk: kena } = O.cariOtak(O.bangunOtak({ ...toko.data, produk: [...toko.data.produk, vj] }), "video jualan itu apa kak");
    assert.equal(kena[0], "videojualan");
    assert.match(teks, /- VideoJualan[^\n]*\| paket lengkap lihat di situsnya \| https:\/\/videojualan\.com\/affiliasi/);
    // punya harga mulai: disebut sebagai paket termurah, bukan "sekali bayar"
    const mulai = O.cariOtak(O.bangunOtak({ ...toko.data, produk: [...toko.data.produk, { ...vj, harga: 25000 }] }), "video jualan harganya").teks;
    assert.match(mulai, /- Harga VideoJualan: mulai Rp25\.000 \(paket termurah\)/);
    assert.doesNotMatch(mulai, /Rp25\.000[^\n]*sekali bayar/);
    assert.doesNotMatch(teks.split("\n").filter((b) => b.includes("VideoJualan")).join("\n"), /belum dijual/);
  });

  await uji("sumber error / data kosong: galat dicatat, dokumen lama tetap", async () => {
    const a = await dokOtomatis(cs.id);
    toko.status = 502;
    await A.jalankanAa();
    assert.match((await A.statusSinkronAa()).galat ?? "", /HTTP 502/);
    assert.equal((await dokOtomatis(cs.id)).id, a.id);
    toko.status = 200;
    const simpan = toko.data.produk;
    toko.data.produk = [];
    await A.jalankanAa();
    assert.match((await A.statusSinkronAa()).galat ?? "", /data produk kosong/);
    assert.equal((await dokOtomatis(cs.id)).id, a.id);
    toko.data.produk = simpan;
    await A.jalankanAa();
    assert.equal((await A.statusSinkronAa()).galat, null);
  });

  await uji("nomor kedua dinyalakan: badan lengkap diminta (tanpa If-None-Match), keduanya dapat dokumen", async () => {
    const kedua = await tambahNomor("CS akbaralatas 2");
    const n = toko.etagDikirim.length;
    await A.setNomorSinkronAa(kedua.id, true);
    assert.equal(toko.etagDikirim[n], null);
    assert.ok(await dokOtomatis(kedua.id));
    await A.setNomorSinkronAa(kedua.id, false);
  });

  await uji("saklar dimatikan lalu dinyalakan lagi saat data toko sama: dokumen & otak produk kembali", async () => {
    await A.setNomorSinkronAa(cs.id, false);
    await A.setNomorSinkronAa(cs.id, true);
    assert.ok(await dokOtomatis(cs.id), "dokumen dibuat lagi");
    assert.equal((await knowledge.konteksPengetahuan(cs.id, "yang timelapse")).toko, true);
  });

  await uji("saklar mati: dokumen otomatis hilang, dokumen lain tidak tersentuh", async () => {
    await knowledge.tambahDokumen({ numberId: cs.id, judul: "Instruksi CS", sumber: "teks", teks: "Kamu adalah CS Akbar Alatas. Sapa dengan Kak." });
    await A.setNomorSinkronAa(cs.id, false);
    assert.equal(await dokOtomatis(cs.id), undefined);
    assert.match(await isiNomor(cs.id), /Sapa dengan Kak/);
    assert.deepEqual(await A.nomorSinkronAa(), []);
  });

  console.log(`\nLOLOS ${lolos} uji sinkron akbaralatas`);
} finally {
  await sql.end({ timeout: 2 }).catch(() => {});
  server.close();
  await pg.berhenti();
}
process.exit(0);
