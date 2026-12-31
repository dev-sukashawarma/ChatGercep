// Uji Cari Leads (src/lib/leads): Google Maps -> antrean -> template pembuka lewat nomor CS di WhatsApp resmi (SendWia) ->
// balasan "mau" dijawab AI dengan konteks tawarannya. Yang asli: src/lib & PostgreSQL 15 sementara. Yang tiruan: Google
// Maps, SendWia, Hermes. Pakai (dari akar proyek): node --import ./uji/loader.mjs uji/uji-leads.mjs
import assert from "node:assert/strict";
import { mkdirSync, rmSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { mulaiPg } from "./pg-lokal.mjs";
import { eventSendwia, mulaiSendwia } from "./sendwia-tiruan.mjs";

const akar = process.cwd();
const tmp = path.join(os.tmpdir(), `wa-uji-leads-${process.pid}`);
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const pg = await mulaiPg({ dir: path.join(tmp, "pg"), sementara: true });
Object.assign(process.env, { DATABASE_URL: pg.url, DATA_DIR: path.join(tmp, "kosong"), AUTH_SECRET: "u".repeat(48), WA_SKALA_WAKTU: "0.1", GOOGLE_PLACES_API_KEY: "kunci-uji", ML_PELUANG_AUDIT: "0", APP_URL: "https://uji.test" });
const lib = (f) => import(pathToFileURL(path.join(akar, f)).href);
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
async function tunggu(fn, apa, ms = 8000) {
  for (const t = Date.now(); Date.now() - t < ms; await tidur(20)) {
    const v = await fn();
    if (v) return v;
  }
  throw new Error(`habis waktu menunggu ${apa}`);
}

// ---------- Google Maps & Hermes tiruan ----------
const maps = { permintaan: [], galat: null, jawab: () => ({ places: [] }) };
const hermes = [];
const server = http.createServer(async (req, res) => {
  let b = "";
  for await (const c of req) b += c;
  res.setHeader("content-type", "application/json");
  if (req.url === "/v1/places:searchText") {
    const j = JSON.parse(b);
    maps.permintaan.push({ ...j, kunci: req.headers["x-goog-api-key"] });
    if (maps.galat) return (res.statusCode = maps.galat[0]), res.end(maps.galat[1]);
    return res.end(JSON.stringify(maps.jawab(j)));
  }
  if (req.url.endsWith("/models")) return res.end("{}");
  const j = JSON.parse(b);
  hermes.push({ sistem: j.messages[0].content, pesan: j.messages.at(-1).content });
  res.end(JSON.stringify({ choices: [{ message: { content: "Siap, aku tunjukkan contohnya ya." } }] }));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const alamat = `http://127.0.0.1:${server.address().port}`;
const { st: sw, url: urlSw, tutup } = await mulaiSendwia();
Object.assign(process.env, { GOOGLE_MAPS_API_URL: alamat, HERMES_API_URL: alamat, HERMES_API_KEY: "uji", SENDWIA_API_URL: urlSw });

const { db, setSetting, sekarang } = await lib("src/lib/db.ts");
await lib("src/lib/bridge.ts");
const L = await lib("src/lib/leads/leads.ts");
const D = await lib("src/lib/leads/def.ts");
const R = await lib("src/lib/wa-resmi.ts");
const { tambahDokumen } = await lib("src/lib/knowledge.ts");
const P = await lib("src/lib/pengguna.ts");
const { periksaIsiTemplat } = await lib("src/lib/wa-resmi-def.ts");
const { nomorById } = await lib("src/lib/numbers.ts");
const sql = await db();
const admin = await P.buatAkun({ email: "admin@uji.test", nama: "Admin", password: "Rahasia-uji-2026" });
const WA_CS = "6281100001234";
const [cs] = await sql`INSERT INTO numbers(sesi, label, created_at, wa_id, tunggu_detik) VALUES ('cs-uji', 'GercepBot', ${sekarang()}, ${WA_CS}, 0) RETURNING id`;
await tambahDokumen({ numberId: cs.id, judul: "ChatGerCep", sumber: "teks", teks: "Paket Starter Rp79.000 untuk 30 hari. Daftar di https://chatgercep.com/daftar" });
await setSetting("followup", JSON.stringify({ nomorId: cs.id }));

let lolos = 0;
const gagal = [];
async function cek(nama, fn) {
  const t = performance.now();
  try {
    await fn();
    lolos++;
    console.log(`  ok    ${nama} (${Math.round(performance.now() - t)} ms)`);
  } catch (e) {
    gagal.push(nama);
    console.log(`  GAGAL ${nama}\n        ${String(e?.stack ?? e).split("\n").slice(0, 7).join("\n        ")}`);
  }
}
const lead = async (telepon) => (await sql`SELECT * FROM leads WHERE telepon = ${telepon}`)[0];
const tempat = (id, telepon, lain = {}) => ({ id, displayName: { text: `Usaha ${id}` }, internationalPhoneNumber: telepon, businessStatus: "OPERATIONAL", formattedAddress: "Jl. A, Kec. Coblong, Bandung", primaryTypeDisplayName: { text: "Klinik" }, rating: 4.7, userRatingCount: 120, ...lain });
const cariSelesai = (id) => tunggu(async () => (await sql`SELECT * FROM lead_cari WHERE id = ${id} AND status NOT IN ('antre', 'jalan')`)[0], "pencarian selesai");
const TANPA = { status: "", cari: "", cariId: null };
const masuk = (dari, text, id) => {
  const w = sw.webhook.filter((x) => !x.dihapus).at(-1);
  const { body, tanda } = eventSendwia(w.rahasia, "message.received", { account_id: "acc_resmi", from: dari, message_id: id, type: "text", text, received_at: new Date().toISOString(), contact_name: "Pemilik" });
  return R.terimaWebhookSendwia(w.url.split("/").at(-1), body, tanda);
};

console.log("\n== Aturan murni ==");
await cek("nomor HP: hanya seluler Indonesia", () => {
  assert.equal(D.nomorHp("+62 812-3456-7890"), "6281234567890");
  assert.equal(D.nomorHp("0812-3456-7890"), "6281234567890");
  for (const x of ["(022) 1234567", "+62 22 1234567", "+65 8123 4567", "", null]) assert.equal(D.nomorHp(x), null);
});
await cek("nama sapaan membuang ekor promosi & tanda kurung kurawal", () => {
  assert.equal(D.namaSapaan("Klinik Cantika | Klinik Kecantikan Terbaik Bandung"), "Klinik Cantika");
  assert.equal(D.namaSapaan("Rental Mobil Jaya - Murah 24 Jam"), "Rental Mobil Jaya");
  assert.ok(D.namaSapaan("A".repeat(20) + " " + "B".repeat(20) + " " + "C".repeat(20)).length <= 45);
  assert.ok(!/[{}]/.test(D.namaSapaan("Toko {{harga}}")));
});
await cek("template memenuhi aturan Meta dan jujur", () => {
  for (const k of D.KODE_LEADS) {
    const t = D.TEMPLAT_LEADS[k];
    assert.equal(periksaIsiTemplat(t.isi, true), null);
    const contoh = D.contohTemplat(t);
    assert.ok(Object.values(contoh).every((v) => v && v.length <= 200 && !/[\n{}]/.test(v)), k);
    const variabel = [...t.isi.matchAll(/\{\{(\w+)\}\}/g)].map((x) => x[1]);
    assert.equal(new Set(variabel).size, variabel.length, `${k}: variabel dobel`);
    // Dengan isian terpanjang dari semua jenis usaha pun tetap di bawah batas isi pesan WhatsApp.
    for (const j of [...D.JENIS_USAHA, { kode: null }]) {
      const n = D.nilaiLeads({ nama: "U".repeat(60), jenis: j.kode, kota: "Bandar Lampung", rating: 4.9, ulasan: 12345 }, "Rp79.000 untuk 30 hari");
      const isi = D.isiTemplatLeads(t, n);
      assert.ok(isi.length < 1024 && !/\{\{|undefined|NaN/.test(isi), `${k}/${j.kode}`);
    }
    assert.ok(t.tombol.teks.length <= 25 && D.FOOTER_LEADS.length <= 60);
    assert.ok(!/terbatas|hari ini saja|sisa \d|diskon|\d+ ?%/i.test(t.isi));
  }
});

await cek("pembuka dipilih dari data usaha, hanya yang disetujui Meta, dan dibagi rata", () => {
  const ramai = { nama: "A", jenis: "gigi", kota: "Bandung", rating: 4.8, ulasan: 210 };
  const sepi = { ...ramai, rating: 4.9, ulasan: 3 };
  const pilih = (l, siap) => new Set([0, 1, 2, 3, 4, 5].map((id) => D.pilihPembuka({ ...l, id }, siap)));
  assert.deepEqual([...pilih(ramai, D.KODE_LEADS)].sort(), ["biaya", "contoh", "ramai"]);
  assert.deepEqual([...pilih(sepi, D.KODE_LEADS)].sort(), ["biaya", "contoh"]);
  assert.deepEqual([...pilih(sepi, ["ramai", "pengingat"])], [null]);
  const n = D.nilaiLeads(ramai, "Rp1");
  assert.equal(n.reputasi, "rating 4,8 dari 210 ulasan");
  assert.match(n.tanya, /scaling/);
  assert.equal(D.nilaiLeads({ ...ramai, jenis: null }, "Rp1").peluang, "calon pembeli yang tanya harga");
});

console.log("\n== Pencarian ==");
await cek("dua halaman: telepon kantor, usaha tutup, dan nomor dobel tidak disimpan", async () => {
  maps.jawab = (j) =>
    j.pageToken
      ? { places: [tempat("c", "+62 813-0000-0003"), tempat("d", "+62 812-0000-0001")] }
      : { places: [tempat("a", "+62 812-0000-0001"), tempat("b", "+62 22 123456"), tempat("x", "+62 812-0000-0009", { businessStatus: "CLOSED_PERMANENTLY" })], nextPageToken: "p2" };
  const c = await cariSelesai(await L.buatPencarian(admin.id, { jenis: "kecantikan", kata: "", kota: "Bandung", kecamatan: "", maks: 20 }));
  assert.equal(c.status, "selesai");
  assert.deepEqual([c.baru, c.dilihat, c.permintaan], [2, 5, 2]);
  assert.equal(maps.permintaan[0].textQuery, "klinik kecantikan di Bandung");
  assert.equal(maps.permintaan[0].kunci, "kunci-uji");
  assert.equal((await lead("6281200000001")).jenis, "kecantikan");
});
await cek("dicari ulang: usaha yang sama tidak masuk dua kali", async () => {
  const c = await cariSelesai(await L.buatPencarian(admin.id, { jenis: "kecantikan", kata: "", kota: "Bandung", kecamatan: "", maks: 20 }));
  assert.equal(c.baru, 0);
  assert.equal((await sql`SELECT COUNT(*)::int AS n FROM leads`)[0].n, 2);
});
await cek("berhenti tepat di jumlah yang diminta", async () => {
  maps.jawab = () => ({ places: Array.from({ length: 20 }, (_, i) => tempat(`m${maps.permintaan.length}-${i}`, `+62 857-${String(maps.permintaan.length).padStart(4, "0")}-${String(i).padStart(4, "0")}`)), nextPageToken: "x" });
  const c = await cariSelesai(await L.buatPencarian(admin.id, { jenis: "", kata: "toko bangunan", kota: "", kecamatan: "", maks: 60 }));
  assert.deepEqual([c.baru, c.permintaan], [60, 3]);
});
await cek("galat Google jadi kalimat jelas; kecamatan & kota asing ditolak", async () => {
  maps.galat = [403, "PERMISSION_DENIED"];
  const c = await cariSelesai(await L.buatPencarian(admin.id, { jenis: "gigi", kata: "", kota: "Bandung", kecamatan: "", maks: 20 }));
  maps.galat = null;
  assert.equal(c.status, "gagal");
  assert.match(c.galat, /Places API/);
  await assert.rejects(L.buatPencarian(admin.id, { jenis: "gigi", kata: "", kota: "Atlantis", kecamatan: "", maks: 20 }), /Kota tidak dikenal/);
  await assert.rejects(L.buatPencarian(admin.id, { jenis: "gigi", kata: "", kota: "Bandung", kecamatan: "Beji", maks: 20 }), /Kecamatan/);
});
await cek("batas permintaan Google per bulan menahan pencarian baru", async () => {
  const [x] = await sql`INSERT INTO lead_cari (kata, maks, status, permintaan, dibuat) VALUES ('penuh', 20, 'selesai', 1000, ${sekarang()}) RETURNING id`;
  await assert.rejects(L.buatPencarian(admin.id, { jenis: "gigi", kata: "", kota: "Bandung", kecamatan: "", maks: 20 }), /Batas 1\.000/);
  await sql`DELETE FROM lead_cari WHERE id = ${x.id}`;
});

console.log("\n== Sambungan & template ==");
const NYALA = { aktif: true, batasHari: 20, jamMulai: 9, jamAkhir: 17, pengingat: false };
await cek("tidak bisa dinyalakan sebelum nomor resmi tersambung", () => assert.rejects(L.simpanSetelanLeads(NYALA), /belum tersambung/));
const lagi = () => ((globalThis.__leads.sambungPada = 0), L.sambungDariServer());
await cek("tanpa kunci di server: tidak melakukan apa pun, alasannya jelas", async () => {
  await lagi();
  assert.equal(sw.permintaan.length, 0);
  assert.match((await L.kesiapanLeads()).galatSambung, /belum dipasang di server/);
});
await cek("kunci milik nomor lain ditolak; kunci yang benar menyambungkan nomor CS dan mengajukan template", async () => {
  process.env.SENDWIA_LEADS_API_KEY = "swk_live_benar_123";
  sw.akun[0].phone_number = "+62 811-9999-9999";
  await lagi();
  assert.match((await L.kesiapanLeads()).galatSambung, /bukan nomor GercepBot/);
  assert.equal((await nomorById(cs.id)).jalur, "baileys");
  sw.akun[0].phone_number = "+62 811-0000-1234";
  await lagi();
  assert.equal((await nomorById(cs.id)).jalur, "resmi");
  assert.equal((await L.kesiapanLeads()).galatSambung, null);
  assert.equal(sw.templat.length, 17); // 4 leads + 5 follow-up nomor CS + 8 sapaan CRM
});
await cek("server mulai ulang: webhook & template tidak dipasang dua kali; kunci baru = dipasang ulang", async () => {
  await lagi();
  assert.deepEqual([sw.webhook.length, sw.templat.length], [1, 17]);
  process.env.SENDWIA_LEADS_API_KEY = "swk_live_benar_456";
  await lagi();
  assert.equal(sw.webhook.filter((w) => !w.dihapus).length, 1);
  assert.equal(sw.webhook.length, 2);
});
await cek("kunci tidak pernah ikut ke data halaman", async () => {
  const semua = JSON.stringify([await L.kesiapanLeads(), await L.statusKirim(), await L.ringkasanLeads()]);
  assert.ok(!semua.includes("swk_"));
});
await cek("template diajukan dengan contoh, tombol & footer; baru bisa dipakai setelah disetujui", async () => {
  assert.deepEqual(await L.ajukanTemplatLeads(), []);
  assert.equal(sw.templat.length, 17); // 4 leads + 5 follow-up nomor CS + 8 sapaan CRM
  assert.equal(sw.templat[0].aju.category, "MARKETING");
  assert.match(sw.templat[0].aju.body, /^Halo tim \{\{var1\}\}/);
  assert.equal(sw.templat[0].aju.footer, "Balas STOP untuk berhenti");
  await assert.rejects(L.simpanSetelanLeads(NYALA), /Belum ada pesan pembuka yang disetujui/);
  for (const t of sw.templat) t.statusMeta = "APPROVED";
  await L.segarkanTemplatLeads();
  assert.equal((await L.kesiapanLeads()).templat.contoh.status, "APPROVED");
  assert.equal((await L.simpanSetelanLeads(NYALA)).aktif, true);
});

console.log("\n== Pengiriman & balasan ==");
const boleh = () => (globalThis.__leads.kirimPada = 0);
/** Hanya template: jawaban AI atas chat dari uji sebelumnya bisa menyusul kapan saja. */
const pembuka = () => sw.kiriman.filter((k) => k.type !== "text");
await cek("di luar jam kirim dan antrean kosong: tidak ada yang terkirim", async () => {
  boleh();
  assert.equal(await L.putaranKirim(20), false);
  boleh();
  assert.equal(await L.putaranKirim(10), false);
  assert.equal(sw.kiriman.length, 0);
});
await cek("pembuka terkirim dengan nama usaha, peluang, dan harga dari database", async () => {
  const a = await lead("6281200000001");
  assert.equal(await L.ubahLeads("antre", [a.id], TANPA), 1);
  boleh();
  assert.equal(await L.putaranKirim(10), true);
  const k = pembuka().at(-1);
  assert.equal(k.to, "6281200000001");
  const b = await lead("6281200000001");
  assert.equal(b.templat, D.pilihPembuka({ ...b, id: b.id }, D.KODE_LEADS));
  assert.equal(k.template_id, sw.templat.find((x) => x.meta_name === D.TEMPLAT_LEADS[b.templat].nama).id);
  const harga = k.components[0].parameters.map((p) => p.text).find((x) => /^Rp[\d.]+ untuk \d+ hari$/.test(x));
  const n = D.nilaiLeads(b, harga);
  assert.deepEqual(k.components[0].parameters.map((p) => p.text), [...D.TEMPLAT_LEADS[b.templat].isi.matchAll(/\{\{(\w+)\}\}/g)].map((x) => n[x[1]]));
  assert.equal(n.bisnis, "Usaha a");
  assert.deepEqual([b.status, b.kirim_n, b.ack], ["terkirim", 1, 2]);
});
await cek("putaran berikutnya menunggu jeda acak", async () => assert.equal(await L.putaranKirim(10), false));
await cek("\"mau\" dijawab AI di chat yang sama dengan konteks tawarannya", async () => {
  const n = hermes.length;
  assert.equal(await masuk("6281200000001", "mau", "wamid.in1"), 200);
  const h = await tunggu(() => hermes[n], "AI dipanggil");
  assert.match(h.sistem, /<tawaran_pembuka>/);
  assert.match(h.sistem, /Usaha a/);
  assert.match(h.sistem, /calon pelanggan ChatGerCep/);
  await tunggu(() => sw.kiriman.some((k) => k.type === "text" && k.to === "6281200000001"), "jawaban terkirim");
  const l = await tunggu(async () => ((x) => x.status === "dibalas" && x)(await lead("6281200000001")), "status dibalas");
  assert.equal(l.balasan, "mau");
  assert.deepEqual((await L.hasilTemplat())[l.templat], { kirim: 1, balas: 1 });
});
await cek("chat lead: teks persis yang terkirim sekali saja, balasannya, lalu jawaban AI", async () => {
  const { chatLead } = await lib("src/lib/leads/chat.ts");
  const l = await lead("6281200000001");
  const c = await tunggu(async () => ((x) => x.pesan.length >= 3 && x)(await chatLead(l.id)), "chat tercatat");
  assert.deepEqual(c.pesan.map((p) => p.peran), ["pembuka", 0, 1]);
  const v = sw.kiriman.find((k) => k.to === l.telepon).components[0].parameters.map((p) => p.text);
  let i = 0;
  const isi = D.TEMPLAT_LEADS[l.templat].isi.replace(/\{\{\w+\}\}/g, () => v[i++]);
  assert.equal(c.pesan[0].teks, `${isi}\n\n[Lihat cara kerjanya]\n\n${D.FOOTER_LEADS}`);
  assert.deepEqual([c.pesan[0].ack, c.pesan[1].teks, c.pesan[2].teks], [2, "mau", "Siap, aku tunjukkan contohnya ya."]);
  // Chat orang yang sama di nomor pengguna lain tidak ikut terbaca.
  const [lain] = await sql`INSERT INTO numbers(sesi, label, created_at) VALUES ('orang-lain', 'Nomor pengguna', ${sekarang()}) RETURNING id`;
  const [p] = await sql`INSERT INTO percakapan(number_id, kunci, telepon, terakhir_pada) VALUES (${lain.id}, 'privat', ${l.telepon}, ${sekarang()}) RETURNING id`;
  await sql`INSERT INTO pesan_chat(percakapan_id, peran, teks, waktu) VALUES (${p.id}, 0, 'rahasia pengguna lain', ${sekarang()})`;
  assert.ok(!JSON.stringify(await chatLead(l.id)).includes("rahasia"));
  await sql`DELETE FROM numbers WHERE id = ${lain.id}`;
  assert.equal(await chatLead(999_999), null);
});
await cek("tautan pribadi: kunjungan, form daftar, akun, dan bayar tercatat ke lead yang benar", async () => {
  const [K, T, A] = await Promise.all([lib("src/lib/leads/kunjungan.ts"), lib("src/lib/leads/tautan.ts"), lib("src/lib/analitik.ts")]);
  const l = await lead("6281200000001");
  assert.ok(T.kodeLeadSah(l.kode));
  const kirim = sw.kiriman.find((x) => x.to === l.telepon);
  const isi = kirim.components.find((c) => c.type === "button").parameters[0].text;
  assert.equal(isi, `${l.templat}-${l.kode}`);
  assert.deepEqual(T.uraiTautanLead(`/l/${isi}`), { kode: l.kode, tujuan: `/?utm_source=whatsapp&utm_medium=leads&utm_campaign=${l.templat}` });
  assert.deepEqual([T.uraiTautanLead("/l/ngawur"), T.uraiTautanLead("/laundry"), T.uraiTautanLead(`/l/jahat-${l.kode}`)], [{ kode: null, tujuan: "/" }, null, { kode: null, tujuan: "/" }]);
  const kini = Math.floor(Date.now() / 1000);
  const kiriman = (e, x = {}) => A.terimaKiriman({ teks: JSON.stringify({ e }), userId: null, ip: "10.0.0.9", lead: l.kode, kini, ...x });
  assert.equal(kiriman([[0, "/"], [1, "/", "Harga"], [1, "/", "Harga"]]).status, 204);
  const baca = async () => (await sql`SELECT * FROM leads WHERE id = ${l.id}`)[0];
  await tunggu(async () => (await baca()).kunjung_n === 1, "kunjungan pertama");
  const orang = async (t) => (await K.pengunjungLeads(7, t)).filter((x) => x.id === l.id);
  let c = (await K.corongLeads(7)).total;
  assert.deepEqual([c.buka, c.lihat, c.form, c.akun, c.bayar], [1, 1, 0, 0, 0]);
  assert.equal((await orang("lihat"))[0].jejak.find((j) => j.label === "Harga").n, 2);
  // Kembali sejam kemudian = kunjungan kedua; yang sudah login & kode ngawur tidak dicatat ke lead.
  kiriman([[0, "/daftar"]], { kini: kini + 3600 });
  await tunggu(async () => (await baca()).kunjung_n === 2, "kunjungan kedua");
  kiriman([[0, "/"]], { userId: admin.id, kini: kini + 9000 });
  await K.catatKunjunganLead("AAAAAAAAAA", [{ jenis: 0, halaman: "/", label: "" }]);
  await tidur(150);
  assert.equal((await baca()).kunjung_n, 2);
  const { buatAkun } = await lib("src/lib/pengguna.ts");
  const u = await buatAkun({ email: "lead@contoh.test", nama: "Lead", password: "Rahasia-uji-2026" });
  await K.hubungkanLead(u.id, "ngawur");
  await K.hubungkanLead(u.id, l.kode);
  c = (await K.corongLeads(7)).total;
  assert.deepEqual([c.buka, c.lihat, c.form, c.akun, c.bayar, c.uang], [1, 0, 1, 1, 0, 0]);
  await sql`INSERT INTO transaksi(order_id, user_id, nama_paket, jumlah, status, dibuat, dibayar) VALUES ('T1', ${u.id}, 'Starter', 79000, 'lunas', ${kini}, ${kini}), ('T2', ${u.id}, 'Bisnis', 99000, 'menunggu', ${kini}, NULL)`;
  const h = await K.corongLeads(7);
  assert.deepEqual([h.total.bayar, h.total.uang, h.templat.find((x) => x.kode === l.templat).uang], [1, 79000, 79000]);
  assert.deepEqual((await orang("bayar")).map((x) => [x.userId, x.uang, x.paket]), [[u.id, 79000, "Starter"]]);
  assert.equal((await orang("lihat")).length, 0);
  assert.equal((await L.daftarLeads({ ...TANPA, cari: l.telepon })).daftar[0].bayar, true);
});
await cek("STOP: permanen, tidak bisa diantrekan lagi", async () => {
  const c = await lead("6281300000003");
  await L.ubahLeads("antre", [c.id], TANPA);
  boleh();
  assert.equal(await L.putaranKirim(10), true);
  await masuk("6281300000003", "STOP", "wamid.in2");
  await tunggu(async () => (await lead("6281300000003")).status === "stop", "status stop");
  await masuk("6281300000003", "eh maaf salah", "wamid.in3");
  await tidur(200);
  assert.equal((await lead("6281300000003")).status, "stop");
  assert.equal(await L.ubahLeads("antre", [c.id], TANPA), 0);
});
await cek("pengguna ChatGerCep & orang yang pernah chat dilewati", async () => {
  const [p, q, r] = await sql`SELECT id, telepon FROM leads WHERE status = 'baru' ORDER BY id LIMIT 3`;
  await sql`UPDATE users SET telepon = ${p.telepon} WHERE id = ${admin.id}`;
  await sql`INSERT INTO percakapan(number_id, kunci, telepon, terakhir_pada) VALUES (${cs.id}, 'lama', ${q.telepon}, 1)`;
  for (const x of [p, q, r]) await L.ubahLeads("antre", [x.id], TANPA);
  boleh();
  assert.equal(await L.putaranKirim(10), true);
  assert.equal(pembuka().at(-1).to, r.telepon);
  assert.match((await lead(p.telepon)).galat, /Sudah pengguna/);
  assert.match((await lead(q.telepon)).galat, /Pernah chat/);
});
await cek("estimasi biaya: total, per hari, lama, pengingat, dan saldo kurang", async () => {
  const { estimasiBiaya, PERKIRAAN_BIAYA: H } = await lib("src/lib/leads/def.ts");
  assert.deepEqual(estimasiBiaya(19, 20, 50_000), { pesan: 19, total: 19 * H, perHari: 19 * H, hari: 1, pengingat: 0, sisa: 50_000 - 19 * H, cukup: 19 });
  const b = estimasiBiaya(100, 20, 50_000, true);
  assert.deepEqual([b.hari, b.perHari, b.pengingat, b.sisa, b.cukup], [5, 20 * H, 100 * H, 50_000 - 200 * H, Math.floor(50_000 / H)]);
  const n = estimasiBiaya(5, 0, null);
  assert.deepEqual([n.sisa, n.cukup, n.hari], [null, null, 5]);
  assert.deepEqual([estimasiBiaya(0, 20, 0).total, estimasiBiaya(0, 20, 0).hari, estimasiBiaya(3, 20, 0).cukup], [0, 0, 0]);
});
await cek("saldo: gangguan sesaat dicoba lagi, tidak tersimpan semenit; saldo terakhir tetap tampil", async () => {
  const { saldoSw } = await lib("src/lib/wa-resmi-sendwia.ts");
  const k = "swk_live_benar_saldo";
  const asli = Date.now;
  let maju = 0;
  Date.now = () => asli() + maju;
  try {
    sw.saldoRusak = true;
    assert.equal(await saldoSw(k), null);
    sw.saldoRusak = false;
    maju += 4_000;
    assert.equal(await saldoSw(k), sw.saldo);
    sw.saldoRusak = true;
    maju += 61_000;
    assert.equal(await saldoSw(k), sw.saldo);
    maju += 11 * 60_000;
    assert.equal(await saldoSw(k), null);
  } finally {
    Date.now = asli;
    sw.saldoRusak = false;
  }
});
await cek("saldo habis: lead kembali ke antrean dan pengiriman menunggu", async () => {
  const [x] = await sql`SELECT id, telepon FROM leads WHERE status = 'baru' ORDER BY id LIMIT 1`;
  await L.ubahLeads("antre", [x.id], TANPA);
  sw.galatKirim = { status: 402, code: "insufficient_balance", message: "x" };
  boleh();
  assert.equal(await L.putaranKirim(10), false);
  sw.galatKirim = null;
  const l = await lead(x.telepon);
  assert.deepEqual([l.status, l.kirim_pada, l.kirim_n], ["antre", null, 0]);
  assert.match((await L.statusKirim()).tahan, /Saldo/);
  assert.equal(await L.putaranKirim(10), false);
});
await cek("hasil tidak pasti tidak pernah dikirim ulang", async () => {
  const [x] = await sql`SELECT id, telepon FROM leads WHERE status = 'antre' LIMIT 1`;
  sw.galatKirim = "putus";
  boleh();
  assert.equal(await L.putaranKirim(10), false);
  sw.galatKirim = null;
  assert.equal((await lead(x.telepon)).status, "gagal");
  assert.equal(await L.ubahLeads("antre", [x.id], TANPA), 0);
});
await cek("centang: tidak mundur; gagal dari WhatsApp mengubah status", async () => {
  const [x] = await sql`SELECT * FROM leads WHERE status = 'terkirim' LIMIT 1`;
  await L.catatAck(x.wa_id, 4);
  await L.catatAck(x.wa_id, 3);
  assert.equal((await lead(x.telepon)).ack, 4);
  await L.catatAck(x.wa_id, 0);
  assert.equal((await lead(x.telepon)).status, "terkirim");
  await sql`UPDATE leads SET ack = 2 WHERE id = ${x.id}`;
  await L.catatAck(x.wa_id, 0);
  assert.equal((await lead(x.telepon)).status, "gagal");
});
await cek("pengingat: sekali saja, hanya ke yang sudah menerima dan belum membalas", async () => {
  const [x] = await sql`SELECT id, telepon FROM leads WHERE status = 'baru' ORDER BY id LIMIT 1`;
  await sql`UPDATE leads SET status = 'terkirim', ack = 3, kirim_n = 1, wa_id = 'wamid.lama', kirim_pada = ${sekarang() - 4 * 86400} WHERE id = ${x.id}`;
  boleh();
  assert.equal(await L.putaranKirim(10), false);
  await L.simpanSetelanLeads({ ...NYALA, pengingat: true });
  assert.equal(await L.putaranKirim(10), true);
  assert.equal(pembuka().at(-1).template_id, sw.templat.find((x) => x.meta_name.includes("pengingat")).id);
  await sql`UPDATE leads SET kirim_pada = ${sekarang() - 4 * 86400}, ack = 4 WHERE id = ${x.id}`;
  boleh();
  assert.equal(await L.putaranKirim(10), false);
});
await cek("batas harian dan rem otomatis", async () => {
  await L.simpanSetelanLeads({ ...NYALA, batasHari: 1 });
  await L.ubahLeads("antre", null, { ...TANPA, status: "baru" });
  const n = pembuka().length;
  boleh();
  assert.equal(await L.putaranKirim(10), false);
  assert.match((await L.statusKirim()).tahan, /Batas 1 pesan/);
  await L.simpanSetelanLeads({ ...NYALA, batasHari: 200 });
  await sql`UPDATE leads SET status = 'gagal', kirim_pada = ${sekarang()} WHERE id IN (SELECT id FROM leads WHERE status = 'antre' LIMIT 12)`;
  boleh();
  assert.equal(await L.putaranKirim(10), false);
  const s = await L.statusKirim();
  assert.equal(s.setelan.aktif, false);
  assert.match(s.rem, /gagal dalam 24 jam/);
  assert.equal(pembuka().length, n);
  await L.simpanSetelanLeads(NYALA);
  assert.equal(await L.remLeads(), null);
});

console.log("\n== Cari & tawarkan otomatis ==");
const O = await lib("src/lib/leads/otomatis.ts");
const { KOTA } = await lib("src/lib/leads/maps.ts");
const { awalHariWib } = await lib("src/lib/crm-def.ts");
const HP = (n) => `+62 819-${String(Math.floor(n / 10000)).padStart(4, "0")}-${String(n % 10000).padStart(4, "0")}`;
const cariOto = (acak) => (O.segeraOtomatis(), O.putaranOtomatis(10, acak));
const oto = () => sql`SELECT l.* FROM leads l JOIN lead_cari c ON c.id = l.cari_id WHERE c.otomatis ORDER BY l.id`;
await cek("skor: ramai & tanpa website paling cocok; sepi, rating jelek, dan jaringan nasional tidak ditawari", () => {
  const u = { nama: "Klinik Cantika", kategori: "Klinik", website: null, rating: 4.7, ulasan: 210 };
  const s = (x) => D.skorCocok({ ...u, ...x });
  assert.ok(s({}) > s({ website: "https://klinikcantika.co.id" }) && s({}) > s({ ulasan: 20 }) && s({}) > s({ ulasan: 9000 }) && s({}) > s({ rating: 4 }));
  assert.equal(s({ website: "https://www.instagram.com/cantika" }), s({}));
  assert.equal(s({ website: "https://wa.me/62812" }), s({}));
  assert.ok(!D.tanpaWebsite("https://swa.me.co.id/") && !D.tanpaWebsite("https://optiks.id/"));
  for (const x of [{ ulasan: 3 }, { rating: 3.2 }, { rating: null }, { nama: "Puskesmas Coblong" }, { nama: "Alfamart Dago" }, { nama: "SDN 1 Bandung" }]) assert.equal(s(x), null, JSON.stringify(x));
  assert.equal(new Set(D.JENIS_USAHA.map((j) => j.kode)).size, D.JENIS_USAHA.length);
});
await cek("sasaran setahun: semua jenis usaha & semua daerah kebagian, tiga daerah berbeda per hari, kota tidak berulang", () => {
  let x = 7;
  const acak = () => (x = (x * 48271) % 2147483647) / 2147483647;
  const awal0 = awalHariWib(sekarang());
  let riwayat = [];
  const daerah = {}, jenis = {}, kota = new Set();
  let ulang = 0;
  for (let h = 0; h < 365; h++) {
    const awal = awal0 + h * 86400;
    riwayat = riwayat.filter((r) => r.dibuat >= awal - 30 * 86400);
    const hari = [];
    for (let i = 0; i < 3; i++) {
      const s = O.pilihSasaran(riwayat, awal, acak);
      if (riwayat.some((r) => r.kota === s.kota.nama) && s.daerah !== "Maluku & Papua") ulang++;
      riwayat.push({ jenis: s.jenis.kode, kota: s.kota.nama, dibuat: awal + 3600 });
      hari.push(s.daerah);
      daerah[s.daerah] = (daerah[s.daerah] ?? 0) + 1;
      jenis[s.jenis.kode] = (jenis[s.jenis.kode] ?? 0) + 1;
      kota.add(s.kota.nama);
    }
    assert.equal(new Set(hari).size, 3);
  }
  console.log(`        ${JSON.stringify(daerah)}; ${kota.size} dari ${KOTA.length} kota; jenis ${Math.min(...Object.values(jenis))}-${Math.max(...Object.values(jenis))}x; kota berulang <30 hari: ${ulang}`);
  assert.equal(Object.keys(daerah).length, 6);
  assert.equal(Object.keys(jenis).length, D.JENIS_USAHA.length);
  assert.ok(ulang < 365 * 3 * 0.1, `${ulang}`);
  const d = (n) => O.daerahKota(KOTA.find((k) => k.nama === n));
  for (const [n, y] of [["Jakarta", "Jawa"], ["Serang", "Jawa"], ["Cilegon", "Jawa"], ["Banyuwangi", "Jawa"], ["Sumenep", "Jawa"], ["Bandar Lampung", "Sumatra"], ["Pangkalpinang", "Sumatra"], ["Tanjung Pandan", "Sumatra"], ["Pontianak", "Kalimantan"], ["Balikpapan", "Kalimantan"], ["Makassar", "Sulawesi"], ["Manado", "Sulawesi"], ["Denpasar", "Bali & Nusa Tenggara"], ["Kupang", "Bali & Nusa Tenggara"], ["Ambon", "Maluku & Papua"], ["Jayapura", "Maluku & Papua"]]) assert.equal(d(n), y, n);
});
let nomorUrut = 0;
/** Google tiruan: usaha sepi di urutan pertama, yang paling cocok di tengah, dan satu yang alamatnya di kota lain. */
const jawabCocok = (j) => {
  const kota = j.textQuery.split(" di ").at(-1);
  const k = ++nomorUrut;
  const alamat = `Jl. A, Kota ${kota}, Indonesia`;
  return { places: [
    tempat(`sepi${k}`, HP(k * 10 + 1), { formattedAddress: alamat, userRatingCount: 2 }),
    tempat(`web${k}`, HP(k * 10 + 2), { formattedAddress: alamat, websiteUri: "https://usaha.co.id" }),
    tempat(`cocok${k}`, HP(k * 10 + 3), { formattedAddress: alamat }),
    tempat(`jauh${k}`, HP(k * 10 + 4), { formattedAddress: "Jl. B, Negeri Antah", userRatingCount: 300, rating: 5 }),
  ] };
};
await cek("tepat 3 usaha paling cocok per hari dari 3 kota; antrean manual tidak ikut terkirim", async () => {
  await sql`UPDATE leads SET kirim_pada = kirim_pada - 10 * 86400 WHERE kirim_pada IS NOT NULL`;
  await L.simpanSetelanLeads({ aktif: false, otomatis: true, jumlahOtomatis: 3 });
  const [manual] = await sql`SELECT COUNT(*)::int AS n FROM leads WHERE status = 'antre'`;
  assert.ok(manual.n > 0);
  maps.jawab = jawabCocok;
  O.segeraOtomatis();
  assert.equal(await O.putaranOtomatis(8), 0, "sebelum jam kirim");
  const p = maps.permintaan.length;
  assert.equal(await cariOto(), 3);
  assert.equal(maps.permintaan.length - p, 3);
  const b = await oto();
  assert.ok(b.every((l) => l.place_id.startsWith("cocok") && l.status === "antre"));
  assert.deepEqual([new Set(b.map((l) => l.kota)).size, new Set(b.map((l) => l.jenis)).size], [3, 3]);
  assert.equal(await cariOto(), 0, "putaran berikutnya di hari yang sama");
  const n = pembuka().length;
  for (let i = 0; i < 6; i++) boleh(), await L.putaranKirim(10);
  assert.deepEqual(pembuka().slice(n).map((k) => k.to).sort(), b.map((l) => l.telepon).sort());
  assert.equal((await sql`SELECT COUNT(*)::int AS n FROM leads WHERE status = 'antre'`)[0].n, manual.n);
  assert.equal(await cariOto(), 0, "setelah semuanya terkirim");
  assert.equal((await L.pencarianTerakhir()).some((x) => x.maks === 1), false);
  const o = await O.statusOtomatis();
  assert.deepEqual([o.hariIni.length, o.disapa], [3, 3]);
});
await cek("yang gagal diganti usaha lain, paling banyak sebanyak target", async () => {
  await sql`UPDATE leads SET status = 'gagal' WHERE id = ${(await oto())[0].id}`;
  assert.equal(await cariOto(), 1);
  assert.equal((await O.statusOtomatis()).hariIni.length, 3);
  await sql`UPDATE leads l SET status = 'gagal', kirim_pada = ${sekarang()} FROM lead_cari c WHERE c.id = l.cari_id AND c.otomatis`;
  assert.equal(await cariOto(), 2, "4 gagal: tinggal 2 dari batas 6");
  await sql`UPDATE leads l SET status = 'gagal', kirim_pada = ${sekarang()} FROM lead_cari c WHERE c.id = l.cari_id AND c.otomatis`;
  assert.equal(await cariOto(), 0);
});
await cek("besoknya: sisa antrean kemarin ikut dihitung, yang sudah berhubungan tidak dipilih", async () => {
  await sql`UPDATE leads l SET kirim_pada = kirim_pada - 86400, disapa_pada = disapa_pada - 86400 FROM lead_cari c WHERE c.id = l.cari_id AND c.otomatis`;
  await sql`UPDATE lead_cari SET dibuat = dibuat - 86400 WHERE otomatis`;
  await sql`UPDATE leads SET status = 'antre', kirim_n = 0, disapa_pada = NULL, kirim_pada = NULL WHERE id = ${(await oto()).at(-1).id}`;
  const k = nomorUrut + 1;
  await sql`UPDATE users SET telepon = ${D.nomorHp(HP(k * 10 + 3))} WHERE id = ${admin.id}`;
  assert.equal(await cariOto(), 2);
  const b = (await oto()).slice(-2);
  assert.equal(b[0].place_id, `web${k}`, "pilihan kedua dipakai karena yang pertama sudah pengguna");
});
await cek("tidak ada yang cocok: berhenti di jatah harian; Google galat: tidak diulang-ulang", async () => {
  await sql`DELETE FROM leads WHERE status = 'antre' AND cari_id IN (SELECT id FROM lead_cari WHERE otomatis)`;
  maps.jawab = () => ({ places: [] });
  assert.equal(await cariOto(), 0);
  assert.equal((await sql`SELECT SUM(permintaan)::int AS n FROM lead_cari WHERE otomatis AND dibuat >= ${awalHariWib(sekarang())}`)[0].n, 15);
  const p = maps.permintaan.length;
  await cariOto();
  assert.equal(maps.permintaan.length, p);
  await sql`UPDATE lead_cari SET dibuat = dibuat - 86400 WHERE otomatis`;
  maps.galat = [403, "PERMISSION_DENIED"];
  assert.equal(await cariOto(), 0);
  assert.equal(await O.putaranOtomatis(10), 0);
  assert.equal(maps.permintaan.length, p + 1);
  maps.galat = null;
});
await cek("form pengiriman dan sakelar otomatis tidak saling menimpa; mati = tidak mencari", async () => {
  await L.simpanSetelanLeads({ otomatis: false, jumlahOtomatis: 5 });
  await L.simpanSetelanLeads({ aktif: false, batasHari: 9, jamMulai: 9, jamAkhir: 17, pengingat: false });
  const s = await L.setelanLeads();
  assert.deepEqual([s.otomatis, s.jumlahOtomatis, s.batasHari], [false, 5, 9]);
  const p = maps.permintaan.length;
  assert.equal(await cariOto(), 0);
  assert.equal(maps.permintaan.length, p);
  assert.deepEqual([D.uraiSetelan({}).otomatis, D.uraiSetelan({}).jumlahOtomatis, D.uraiSetelan({}).aktif, D.uraiSetelan({ jumlahOtomatis: 99 }).jumlahOtomatis], [true, 3, false, 3]);
});
await cek("rem: banyak yang menolak dalam 7 hari mematikan otomatis walau per harinya sedikit", async () => {
  await L.simpanSetelanLeads({ otomatis: true, jumlahOtomatis: 3 });
  await sql`DELETE FROM settings WHERE kunci = 'leads_rem'`;
  await setSetting("leads_rem", "");
  const [c] = await sql`SELECT id FROM lead_cari WHERE otomatis LIMIT 1`;
  await sql`INSERT INTO leads (place_id, cari_id, nama, telepon, status, kirim_n, kirim_pada, disapa_pada, dibuat)
    SELECT 'rem' || i, ${c.id}, 'R' || i, '62898' || lpad(i::text, 8, '0'), CASE WHEN i <= 12 THEN 'stop' ELSE 'terkirim' END, 1, ${sekarang()} - 86400 - i * 20000, ${sekarang()} - 86400 - i * 20000, 1 FROM generate_series(1, 20) i`;
  boleh();
  assert.equal(await L.putaranKirim(10), false);
  const s = await L.statusKirim();
  assert.equal(s.setelan.otomatis, false);
  assert.match(s.rem, /7 hari/);
  await sql`DELETE FROM leads WHERE place_id LIKE 'rem%'`;
  await L.simpanSetelanLeads({ otomatis: true });
  assert.equal(await L.remLeads(), null);
});

console.log("\n== Kecepatan (30.000 leads) ==");
await cek("daftar, saringan, dan calon berikutnya memakai indeks", async () => {
  await sql`INSERT INTO leads (place_id, nama, kota, telepon, status, antre_pada, kirim_pada, dibuat)
    SELECT 'z' || i, 'Usaha ' || i, 'Kota ' || (i % 50), '62899' || lpad(i::text, 8, '0'), (ARRAY['baru','antre','terkirim','dibalas'])[1 + i % 4], CASE WHEN i % 4 = 1 THEN i END, CASE WHEN i % 4 > 1 THEN 1700000000 + i END, 1700000000 FROM generate_series(1, 30000) i`;
  await sql`ANALYZE leads`;
  const ukur = async (nama, fn, maks) => {
    await fn();
    const w = [];
    for (let i = 0; i < 7; i++) {
      const t = performance.now();
      await fn();
      w.push(performance.now() - t);
    }
    const ms = w.sort((a, b) => a - b)[3];
    console.log(`        ${nama}: ${ms.toFixed(1)} ms`);
    assert.ok(ms < maks, `${nama} ${ms.toFixed(1)} ms`);
  };
  await ukur("halaman pertama", () => L.daftarLeads(TANPA), 25);
  await ukur("saring dibalas", () => L.daftarLeads({ ...TANPA, status: "dibalas" }), 25);
  await ukur("cari teks tanpa hasil (terburuk)", () => L.daftarLeads({ ...TANPA, cari: "tidakada" }), 150);
  await ukur("ringkasan", () => L.ringkasanLeads(), 60);
  const { chatLead } = await lib("src/lib/leads/chat.ts");
  const [{ id: idChat }] = await sql`SELECT id FROM leads WHERE telepon = '6281200000001'`;
  await ukur("buka chat lead", () => chatLead(idChat), 25);
  await ukur("status otomatis", () => O.statusOtomatis(), 25);
  await L.simpanSetelanLeads({ aktif: false, otomatis: true });
  await ukur("putaran kirim tanpa lead otomatis (antrean manual 7.500)", () => (boleh(), L.putaranKirim(10)), 40);
  const rencana = JSON.stringify(await sql`EXPLAIN SELECT id FROM leads l WHERE l.status = 'antre' ORDER BY l.antre_pada, l.id LIMIT 1 FOR UPDATE OF l SKIP LOCKED`);
  assert.match(rencana, /leads_antre_idx/);
});
await cek("perjalanan leads: 15.000 disapa, 5.000 pengunjung, 500 akun", async () => {
  const K = await lib("src/lib/leads/kunjungan.ts");
  const kini = Math.floor(Date.now() / 1000);
  await sql`UPDATE leads SET disapa_pada = ${kini - 86400}, templat = (ARRAY['contoh','ramai','biaya'])[1 + id % 3], ack = 3,
                   kunjung_pada = CASE WHEN id % 6 < 2 THEN ${kini - 5000} + id % 4000 END, kunjung_terakhir = CASE WHEN id % 6 < 2 THEN ${kini - 5000} + id % 4000 END, kunjung_n = 1
             WHERE place_id LIKE 'z%' AND status IN ('terkirim', 'dibalas')`;
  await sql`INSERT INTO leads_jejak SELECT id, 0, h, '', 1, 1, 1 FROM leads, unnest(ARRAY['/', '/daftar', '/panduan']) h WHERE place_id LIKE 'z%' AND kunjung_pada IS NOT NULL ON CONFLICT DO NOTHING`;
  const { buatAkun } = await lib("src/lib/pengguna.ts");
  const [contoh] = await sql`SELECT to_jsonb(u) AS u FROM users u WHERE id = ${(await buatAkun({ email: "pola@contoh.test", nama: "Pola", password: "Rahasia-uji-2026" })).id}`;
  await sql`INSERT INTO users SELECT (jsonb_populate_record(NULL::users, ${sql.json(contoh.u)}::jsonb || jsonb_build_object('id', 100000 + i, 'email', 'z' || i || '@contoh.test'))).* FROM generate_series(1, 500) i`;
  await sql`UPDATE leads l SET user_id = 100000 + x.i FROM (SELECT id, row_number() OVER (ORDER BY id) AS i FROM leads WHERE place_id LIKE 'z%' AND kunjung_pada IS NOT NULL) x WHERE x.id = l.id AND x.i <= 500`;
  await sql`INSERT INTO transaksi(order_id, user_id, nama_paket, jumlah, status, dibuat, dibayar) SELECT 'Z' || i, 100000 + i, 'Starter', 79000, 'lunas', ${kini}, ${kini} FROM generate_series(1, 200) i`;
  await sql`ANALYZE leads, leads_jejak, users, transaksi`;
  const c = (await K.corongLeads(30)).total;
  assert.ok(c.disapa >= 14_000 && c.buka >= 4_000 && c.akun >= 500 && c.bayar >= 200, JSON.stringify(c));
  assert.equal(c.lihat, c.buka - 500 - (c.akun - 500));
  for (const [nama, fn, maks] of [["corong", () => K.corongLeads(30), 400], ["orang: semua", () => K.pengunjungLeads(30, "semua"), 400], ["orang: sudah bayar", () => K.pengunjungLeads(30, "bayar"), 400], ["catat satu kunjungan", () => K.catatKunjunganLead("BBBBBBBBBB", [{ jenis: 0, halaman: "/", label: "" }]), 20]]) {
    await fn();
    const w = [];
    for (let i = 0; i < 5; i++) {
      const t = performance.now();
      await fn();
      w.push(performance.now() - t);
    }
    const ms = w.sort((x, y) => x - y)[2];
    console.log(`        ${nama}: ${ms.toFixed(1)} ms`);
    assert.ok(ms < maks, `${nama} ${ms.toFixed(1)} ms`);
  }
});

console.log(`\n${lolos} lolos, ${gagal.length} gagal${gagal.length ? `: ${gagal.join("; ")}` : ""}`);
await sql.end({ timeout: 2 }).catch(() => {});
server.close();
tutup();
await pg.berhenti().catch(() => {});
process.exit(gagal.length ? 1 : 0);
