// Pembuat gambar panduan bercoretan merah (halaman /panduan + katalog GercepBot, sumber daftarnya src/lib/panduan-def.ts).
// Jalankan ulang setiap tampilan dashboard berubah. Build standalone lokal, PostgreSQL sementara, akun contoh fiktif; status
// WhatsApp, kode QR, jawaban AI, dan hasil "Rapikan" dipalsukan di browser. Tidak menyentuh produksi.
// Pakai (akar proyek, sesudah `next build`): node --import ./uji/loader.mjs docs/serah-terima-skrip/gambar-panduan.mjs <folder PNG> [pola nama]
// Lalu: python docs/serah-terima-skrip/gambar-panduan.py <folder PNG>  -> public/panduan (webp + jpg WhatsApp) & og.jpg
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { encode } from "uqr";

const akar = process.cwd();
const KE = path.resolve(process.argv[2] ?? "gambar-panduan");
const POLA = new RegExp(process.argv[3] ?? ".");
mkdirSync(KE, { recursive: true });
const tmp = path.join(os.tmpdir(), `wa-gambar-panduan-${process.pid}`);
const app = path.join(tmp, "app");
mkdirSync(tmp, { recursive: true });
cpSync(".next/standalone", app, { recursive: true });
cpSync(".next/static", path.join(app, ".next/static"), { recursive: true });
cpSync("public", path.join(app, "public"), { recursive: true });
for (const f of [".env", ".env.local", ".env.production"]) rmSync(path.join(app, f), { force: true });
const lib = (f) => import(pathToFileURL(path.join(akar, f)).href);
const { mulaiPg, portBebas } = await lib("uji/pg-lokal.mjs");
const pg = await mulaiPg({ dir: path.join(tmp, "pg"), sementara: true });
Object.assign(process.env, { DATABASE_URL: pg.url, DATA_DIR: path.join(tmp, "data"), AUTH_SECRET: "s".repeat(48) });
const { db, sekarang, setSetting } = await lib("src/lib/db.ts");
const P = await lib("src/lib/pengguna.ts");
const L = await lib("src/lib/langganan.ts");
const { tambahDokumen } = await lib("src/lib/knowledge.ts");
const { kemasQr } = await lib("src/lib/qr.ts");
const sql = await db();
const kini = sekarang();
const PASS = "Rahasia-uji-2026";
const WA = "6281234567890";

// ---------- Data contoh: tiga akun "Ani Lestari" di tiga tahap (belum ada nomor, baru punya nomor, sudah berjalan) ----------
const akun = async (email, telepon) => {
  const u = await P.buatAkun({ email, nama: "Ani Lestari", password: PASS });
  for (const x of ["dashboard", "nomor", "langganan", "tampilan", "belajar", "periode", "kontak"]) await P.tandaiTurSelesai(u.id, x);
  if (telepon) await sql`UPDATE users SET telepon = ${telepon} WHERE id = ${u.id}`.catch(() => {});
  return u;
};
const nomor = async (user, sesi, wa) => (await sql`INSERT INTO numbers(sesi, label, created_at, wa_id, user_id, bot_aktif) VALUES (${sesi}, 'CS Toko Kue', ${kini - 9 * 86400}, ${wa}, ${user.id}, ${!!wa}) RETURNING id`)[0].id;
await akun("baru@contoh.test");
const pasang = await akun("pasang@contoh.test");
const tagih = await akun("tagih@contoh.test");
const jalan = await akun("jalan@contoh.test", WA);
const nPasang = await nomor(pasang, "p1", null);
const nJalan = await nomor(jalan, "p2", WA);
// Harga & kuota yang tampil di halaman harga saat ini (2026-12-30); samakan dulu bila paket berubah.
for (const [kode, harga, kn, kb] of [["starter", 79_000, 1, 1_000], ["bisnis", 246_000, 3, 4_000], ["pro", 602_000, 5, 10_000]]) await sql`UPDATE paket SET harga = ${harga}, kuota_nomor = ${kn}, kuota_balasan = ${kb} WHERE kode = ${kode}`;
const paket = (await L.daftarPaket()).filter((p) => p.harga > 0);
const starter = paket.find((p) => p.kode === "starter") ?? paket[0];
await L.berikanPaket(jalan.id, starter.id);
await L.berikanPaket(pasang.id, starter.id);
const INFO = `Nama usaha: Toko Kue Bu Ani
Produk dan harga:
- Brownies kukus cokelat Rp45.000 per loyang
- Bolu pandan Rp40.000 per loyang
- Kue ulang tahun mulai Rp150.000 (pesan 2 hari sebelumnya)
Jam buka: Senin-Sabtu pukul 08.00-17.00 WIB, Minggu libur.
Alamat: Jl. Melati No. 10, Bandung.
Cara pesan: kirim nama, jenis kue, jumlah, dan tanggal ambil lewat WhatsApp.
Pembayaran: transfer bank atau GoPay, DP 50% untuk kue ulang tahun.
Ongkir luar kota: dikirim dengan ekspedisi, ongkir dihitung dari berat.
Komplain: kirim foto kue paling lambat di hari yang sama, akan diganti baru.`;
await tambahDokumen({ numberId: nJalan, judul: "Info Toko Kue Bu Ani", sumber: "teks", teks: INFO });
const ORANG = [["Dewi", 2, 1, "Brownies 2 loyang ya kak, saya ambil Sabtu"], ["Rina", 2, 1, "Kue ulang tahunnya bisa tulis nama?"], ["Budi", 1, 1, "Kalau bolu pandan tahan berapa hari?"], ["Sari", 1, 1, "Oke saya tanya suami dulu ya"], ["Agus", 0, 1, "Jam bukanya sampai jam berapa?"], ["Maya", 0, 1, "Alamatnya di mana kak?"], ["Tono", 1, 0, "Kak, bisa kirim ke Garut hari Jumat?"], ["Lina", 2, 0, "Saya mau pesan 5 loyang, ada potongan?"]];
for (const [i, [nama, minat, siapa, teks]] of ORANG.entries()) {
  const w = kini - 900 - i * 700;
  const [c] = await sql`INSERT INTO percakapan(number_id, kunci, telepon, nama, cuplikan, pengirim_akhir, masuk_n, bot_n, terakhir_pada, prospek, minat, minat_pada)
    VALUES (${nJalan}, ${`c${i}`}, ${`62812000010${i}0`}, ${nama}, ${siapa ? "Siap kak, kami tunggu ya" : teks}, ${siapa}, 1, ${siapa}, ${w}, 1, ${minat}, ${w}) RETURNING id`;
  await sql`INSERT INTO pesan_chat(percakapan_id, peran, teks, waktu) VALUES (${c.id}, 0, ${teks}, ${w - 20})`;
  if (siapa) await sql`INSERT INTO pesan_chat(percakapan_id, peran, teks, waktu) VALUES (${c.id}, 1, 'Siap kak, kami tunggu ya', ${w})`;
}
for (let h = 1; h < 7; h++)
  for (let i = 0; i < [0, 5, 7, 4, 6, 3, 5][h]; i++) {
    const w = kini - h * 86400 - i * 600;
    const [c] = await sql`INSERT INTO percakapan(number_id, kunci, telepon, nama, cuplikan, pengirim_akhir, masuk_n, bot_n, terakhir_pada) VALUES (${nJalan}, ${`l${h}-${i}`}, ${`6281300${h}${i}000`}, 'Pelanggan', 'Baik kak', 1, 1, 1, ${w}) RETURNING id`;
    await sql`INSERT INTO pesan_chat(percakapan_id, peran, teks, waktu) VALUES (${c.id}, 0, 'Harganya berapa kak?', ${w - 20}), (${c.id}, 1, 'Baik kak', ${w})`;
  }
await sql`INSERT INTO stats(number_id, tanggal, masuk, dibalas) SELECT ${nJalan}, (now() AT TIME ZONE 'Asia/Jakarta')::date - h, 6 + h, 6 + h FROM generate_series(0, 6) h`;
const tagihan = async (i, kanal, bayar, status, batas) => {
  const id = `WA-${tagih.id}-${kini + i}-c0${i}a1e`;
  await sql`INSERT INTO transaksi(order_id, user_id, paket_id, nama_paket, jumlah, status, kanal, metode, bayar, kedaluwarsa, dibuat, dibayar, gateway)
    VALUES (${id}, ${tagih.id}, ${starter.id}, ${starter.nama}, ${starter.harga}, ${status}, ${kanal}, ${kanal}, ${sql.json(bayar)}, ${kini + batas}, ${kini - 60}, ${status === "lunas" ? kini : null}, 'midtrans')`;
  return id;
};
const PANDUAN = "https://chatgercep.com/panduan"; // isi semua kode QR contoh: aman bila ada yang memindainya
const tGopay = await tagihan(1, "gopay", { qr: PANDUAN, deeplink: PANDUAN }, "menunggu", 900);
const tVa = await tagihan(2, "bni", { va: "8808123456789012" }, "menunggu", 86000);
const tLunas = await tagihan(3, "gopay", { qr: PANDUAN }, "lunas", 900);
await setSetting("kanal_mati", JSON.stringify({ shopeepay: { oleh: "admin", waktu: kini }, bca: { oleh: "admin", waktu: kini } }));
await sql.end({ timeout: 2 });

// ---------- Server & Chrome ----------
const port = await portBebas();
const dasar = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["server.js"], { cwd: app, env: { ...process.env, NODE_ENV: "production", PORT: String(port), HOSTNAME: "127.0.0.1", APP_URL: dasar, HERMES_API_URL: "http://127.0.0.1:9", HERMES_API_KEY: "x", MIDTRANS_SERVER_KEY: "Mid-server-CONTOH", MIDTRANS_MODE: "sandbox" }, stdio: ["ignore", "ignore", "pipe"] });
server.stderr.on("data", (b) => process.env.LOG && process.stderr.write(`[server] ${b}`));
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 200; i++) {
  if (await fetch(`${dasar}/api/health`).then((r) => r.ok, () => false)) break;
  await tidur(150);
}
const cdpPort = await portBebas();
const chrome = spawn(process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${path.join(tmp, "chrome")}`, "--no-first-run", "--hide-scrollbars", "about:blank"]);
let ws;
for (let i = 0; i < 100 && !ws; i++) {
  const h = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then((r) => r.json(), () => []);
  const hal = h.find((d) => d.type === "page");
  if (hal) ws = new WebSocket(hal.webSocketDebuggerUrl);
  else await tidur(150);
}
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let urut = 1;
const antre = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  const a = antre.get(m.id);
  if (!a) return;
  antre.delete(m.id);
  if (m.error) a[1](new Error(m.error.message));
  else a[0](m.result);
});
const c = (method, params = {}) => new Promise((ok, gagal) => (antre.set(urut, [ok, gagal]), ws.send(JSON.stringify({ id: urut++, method, params }))));
await c("Page.enable");
await c("Runtime.enable");
await c("Network.enable");
await c("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }, { name: "prefers-reduced-motion", value: "reduce" }] });
const js = async (e) => {
  const r = await c("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};

/** Dijalankan di halaman: pencari elemen, isian, coretan merah, dan jawaban API palsu. */
const ALAT = `(() => {
  const P = __PALSU__;
  const asli = window.fetch;
  window.fetch = async (u, o) => {
    const s = String(u?.url ?? u);
    const j = (x, tipe = "application/json") => new Response(typeof x === "string" ? x : JSON.stringify(x), { status: 200, headers: { "content-type": tipe } });
    if (s.includes("/api/wa/status")) {
      const r = await asli(u, o);
      if (!r.ok) return r;
      const d = await r.json();
      d.ai = true; d.galatAi = null;
      for (const id in d.nomor) d.nomor[id] = P.sesi;
      return j(d);
    }
    if (s.includes("/api/wa/qr")) return j({ status: P.sesi.status, qr: P.qr, hash: "contoh", kodePairing: P.kode });
    if (s.includes("/api/uji")) return j({ teks: P.jawab, ms: 2300, mode: "utuh" });
    if (s.includes("/api/knowledge/rapikan")) return j(JSON.stringify({ hasil: { asli: "", teks: P.rapi, kurang: [], peringatan: [] } }) + "\\n", "application/x-ndjson");
    return asli(u, o);
  };
  const tampak = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  window.cari = (teks, q = "button,a,label,summary,h1,h2,h3,p,span,li") => {
    const semua = [...document.querySelectorAll(q)].filter(tampak);
    const rapi = (e) => (e.innerText || "").replace(/\\s+/g, " ").trim();
    return semua.find((e) => rapi(e) === teks) ?? semua.filter((e) => rapi(e).includes(teks)).sort((a, b) => rapi(a).length - rapi(b).length)[0];
  };
  window.isi = (q, v) => { const e = typeof q === "string" ? document.querySelector(q) : q; const p = e.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(p.prototype, "value").set.call(e, v); e.dispatchEvent(new Event("input", { bubbles: true })); };
  window.coret = (daftar) => {
    document.getElementById("coretan")?.remove();
    const L = document.createElement("div");
    L.id = "coretan"; L.popover = "manual";
    L.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;color:#fff";
    (document.querySelector("dialog[open]") ?? document.body).append(L);
    L.showPopover();
    const W = innerWidth, H = innerHeight;
    let svg = "";
    const hilang = [];
    for (const [i, it] of daftar.entries()) {
      const el = eval(it.q);
      if (!el) { hilang.push(it.q); continue; }
      const els = Array.isArray(el) ? el : [el];
      const rs = els.map((x) => x.getBoundingClientRect());
      const pad = it.pad ?? 6;
      const r = { x: Math.max(3, Math.min(...rs.map((a) => a.left)) - pad), y: Math.max(3, Math.min(...rs.map((a) => a.top)) - pad) };
      r.r = Math.min(W - 3, Math.max(...rs.map((a) => a.right)) + pad); r.b = Math.min(H - 3, Math.max(...rs.map((a) => a.bottom)) + pad);
      const d = document.createElement("div");
      d.style.cssText = "position:absolute;box-sizing:border-box;width:max-content;max-width:" + (it.lebar ?? 260) + "px;background:#dc2626;border-radius:12px;padding:10px 14px;display:flex;gap:10px;align-items:flex-start;font:700 15px/1.35 var(--font-sans,system-ui),sans-serif;box-shadow:0 8px 24px rgb(0 0 0/.22);border:2px solid #fff";
      d.innerHTML = (daftar.length > 1 ? '<span style="flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#fff;color:#dc2626;font-size:13px">' + (it.no ?? i + 1) + "</span>" : "") + "<span>" + it.teks + "</span>";
      L.append(d);
      const w = d.offsetWidth, h = d.offsetHeight, j = it.jarak ?? 46, cx = (r.x + r.r) / 2, cy = (r.y + r.b) / 2;
      let [x, y] = { kanan: [r.r + j, cy - h / 2], kiri: [r.x - j - w, cy - h / 2], atas: [cx - w / 2, r.y - j - h], bawah: [cx - w / 2, r.b + j] }[it.sisi ?? "kanan"];
      x = Math.min(W - w - 8, Math.max(8, x + (it.dx ?? 0))); y = Math.min(H - h - 8, Math.max(8, y + (it.dy ?? 0)));
      d.style.left = x + "px"; d.style.top = y + "px";
      const jepit = (v, a, b) => Math.min(b, Math.max(a, v));
      const datar = (it.sisi ?? "kanan") === "kanan" || it.sisi === "kiri";
      const A = datar ? [it.sisi === "kiri" ? x + w : x, y + h / 2] : [x + w / 2, it.sisi === "bawah" ? y : y + h];
      const B = datar ? [it.sisi === "kiri" ? r.x : r.r, jepit(A[1], r.y + 10, r.b - 10)] : [jepit(A[0], r.x + 10, r.r - 10), it.sisi === "bawah" ? r.b : r.y];
      const p = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, u = [(B[0] - A[0]) / p, (B[1] - A[1]) / p], K = [B[0] - u[0] * 13, B[1] - u[1] * 13];
      svg += '<rect x="' + r.x + '" y="' + r.y + '" width="' + (r.r - r.x) + '" height="' + (r.b - r.y) + '" rx="12" fill="none" stroke="#dc2626" stroke-width="3.5"/>';
      svg += '<path d="M' + A + "L" + K + '" stroke="#dc2626" stroke-width="4" fill="none"/><path d="M' + B + "L" + [K[0] - u[1] * 8, K[1] + u[0] * 8] + "L" + [K[0] + u[1] * 8, K[1] - u[0] * 8] + 'Z" fill="#dc2626"/>';
    }
    L.insertAdjacentHTML("afterbegin", '<svg width="' + W + '" height="' + H + '" style="position:absolute;inset:0">' + svg + "</svg>");
    return hilang;
  };
})()`;
let skripId;
async function palsu(o) {
  if (skripId) await c("Page.removeScriptToEvaluateOnNewDocument", { identifier: skripId });
  const isi = { sesi: { status: "WORKING", waId: WA, nama: "Toko Kue Bu Ani", alasan: null }, qr: kemasQr(encode(PANDUAN, { ecc: "H", border: 2 }).data), kode: null, jawab: "Brownies kukus cokelat Rp45.000 per loyang, kak. Mau pesan untuk tanggal berapa? 😊", rapi: INFO, ...o };
  skripId = (await c("Page.addScriptToEvaluateOnNewDocument", { source: ALAT.replace("__PALSU__", () => JSON.stringify(isi)) })).identifier;
}
let n = 0;
async function buka(jalur, ms = 1300) {
  const [j, h] = jalur.split("#");
  await c("Page.navigate", { url: `${dasar}${j}?v=${++n}${h ? `#${h}` : ""}` });
  await tidur(150);
  for (let i = 0; i < 200 && (await js("document.readyState").catch(() => "")) !== "complete"; i++) await tidur(60);
  await tidur(ms);
}
const layar = (w, h, hp = false) => c("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: hp ? 3 : 2, mobile: hp });
const D = (h = 800) => layar(1366, h);
const H = () => layar(390, 844, true);
async function masuk(email) {
  await c("Network.clearBrowserCookies");
  await buka("/login", 400);
  await js(`isi("#email", ${JSON.stringify(email)}); isi("#password", ${JSON.stringify(PASS)}); document.querySelector("form").requestSubmit()`);
  for (let i = 0; i < 80 && (await js("location.pathname").catch(() => "/login")) === "/login"; i++) await tidur(120);
  await tidur(500);
}
const klik = async (e, ms = 500) => {
  if (!(await js(`(() => { const e = ${e}; e?.click(); return !!e; })()`))) console.log("  !! tidak ada:", e);
  await tidur(ms);
};
const teks = async (t) => {
  for (let i = 0; i < 70; i++) {
    if (await js(`document.body.innerText.includes(${JSON.stringify(t)})`)) return;
    await tidur(100);
  }
  console.log("  !! tidak muncul:", t);
};
async function foto(nama, coretan, fokus) {
  // Maskot mengapung menutupi tombol; gulir halus membuat posisi coretan meleset.
  await js(`(() => { const s = document.createElement("style"); s.textContent = "html{scroll-behavior:auto!important}"; document.head.append(s); document.activeElement?.blur?.(); for (const e of document.querySelectorAll("div.fixed")) if (e.className.includes("z-[35]")) e.style.display = "none"; })()`);
  if (fokus) await js(`(() => { const e = ${fokus}; e?.scrollIntoView({ block: "center", behavior: "instant" }); })()`);
  await tidur(350);
  const hilang = await js(`coret(${JSON.stringify(coretan)})`);
  if (hilang.length) console.log("  !!", nama, "tidak ketemu:", hilang.join(" | "));
  await tidur(120);
  const { data } = await c("Page.captureScreenshot", { format: "png" });
  writeFileSync(path.join(KE, `${nama}.png`), Buffer.from(data, "base64"));
  const lebih = await js("document.documentElement.scrollWidth - innerWidth");
  console.log("foto", nama, lebih > 0 ? `!! meluap ${lebih}` : "");
}
const mau = (...nama) => nama.some((x) => POLA.test(x));
const MENUNGGU = { sesi: { status: "SCAN_QR_CODE", waId: null, nama: null, alasan: null } };

try {
  await palsu({});
  if (mau("01-daftar-akun")) {
    await D();
    await buka("/daftar");
    await js(`isi("#nama", "Ani Lestari"); isi("#email", "ani@tokokue.com"); isi("#password", "KueEnak2026"); isi("#ulang", "KueEnak2026"); document.querySelector("[name=setuju]").click()`);
    await foto("01-daftar-akun", [
      { q: `[...document.querySelectorAll("#nama,#email,#password,#ulang")]`, teks: "Isi nama, email, dan password", sisi: "kiri" },
      { q: `document.querySelector("[name=setuju]").closest("label")`, teks: "Centang persetujuan", sisi: "kiri", dy: -14 },
      { q: `cari("Buat akun", "button")`, teks: "Klik Buat akun", sisi: "kiri", dy: 22 },
    ]);
  }
  if (mau("02-dashboard-tambah-nomor", "03-dialog-tambah-nomor", "17-pilih-paket", "18-pilih-metode-bayar", "19-tagihan-gopay", "20-tagihan-transfer-bank", "21-pembayaran-berhasil", "hp-01-dashboard-tambah-nomor", "hp-06-buka-gopay")) {
    await D();
    await masuk("baru@contoh.test");
    await buka("/dashboard");
    await foto("02-dashboard-tambah-nomor", [{ q: `cari("Tambah nomor", "main button")`, teks: "Klik Tambah nomor", sisi: "bawah" }]);
    await js(`document.getElementById("coretan").remove()`);
    await klik(`cari("Tambah nomor", "main button")`);
    await js(`isi("dialog input[name=label]", "CS Toko Kue"); document.querySelector("dialog input[type=checkbox]").click()`);
    await foto("03-dialog-tambah-nomor", [
      { q: `document.querySelector("dialog input[name=label]")`, teks: "Tulis nama bebas, misalnya CS Toko Kue", sisi: "kiri" },
      { q: `document.querySelector("dialog input[type=checkbox]").closest("label")`, teks: "Centang kotak ini", sisi: "kiri" },
      { q: `cari("Buat & tampilkan QR", "dialog button")`, teks: "Klik tombol hijau ini", sisi: "kanan" },
    ]);
    await buka("/langganan");
    await foto("17-pilih-paket", [
      { q: `cari("Langganan", "aside a, nav a")`, teks: "Klik menu Langganan", sisi: "kanan" },
      { q: `cari("Pilih paket", "main a, main button")`, teks: "Pilih paket yang sesuai, lalu klik tombolnya", sisi: "bawah" },
    ], `cari("Pilih paket", "main a, main button")`);
    await D(1000);
    await buka(`/langganan/bayar/${starter.id}`);
    await js(`(() => { const e = document.querySelector("input[type=tel], input[autocomplete=tel]"); if (e && !e.value) isi(e, "081234567890"); })()`);
    await klik(`document.querySelector("input[name=kanal][value=gopay]")`);
    await foto("18-pilih-metode-bayar", [
      { q: `document.querySelector("input[name=kanal][value=gopay]").closest("label")`, teks: "Pilih cara bayar yang Anda punya", sisi: "kanan" },
      { q: `[...document.querySelectorAll("main button")].filter((e) => /^Bayar/.test(e.innerText.trim())).at(-1)`, teks: "Klik tombol Bayar", sisi: "kanan" },
    ]);
    await D();
    await masuk("tagih@contoh.test");
    await buka(`/langganan/tagihan/${tGopay}`);
    await foto("19-tagihan-gopay", [
      { q: `document.querySelector("svg[aria-label*='QR']")`, teks: "Buka aplikasi GoPay, ketuk Bayar, lalu scan kode ini", sisi: "kanan" },
      { q: `cari("Bayar dalam").parentElement`, teks: "Bayar sebelum waktunya habis", sisi: "kanan", lebar: 210 },
    ]);
    await buka(`/langganan/tagihan/${tVa}`);
    await foto("20-tagihan-transfer-bank", [
      { q: `cari("8808", "p,span,b,div,code")`, teks: "Salin nomor virtual account ini", sisi: "kanan" },
      { q: `cari("${starter.harga.toLocaleString("id-ID")}", "p,span,b,strong")`, teks: "Transfer dengan jumlah yang sama persis", sisi: "kiri" },
    ]);
    await buka(`/langganan/tagihan/${tLunas}`);
    await foto("21-pembayaran-berhasil", [{ q: `cari("Pembayaran berhasil", "h1,h2,p")`, teks: "Paket langsung aktif", sisi: "kanan" }]);
    await H();
    await buka(`/langganan/tagihan/${tGopay}`);
    await foto("hp-06-buka-gopay", [{ q: `cari("Buka GoPay", "a,button")`, teks: "Ketuk Buka GoPay, lalu masukkan PIN", sisi: "atas" }], `cari("Buka GoPay", "a,button")`);
    await masuk("baru@contoh.test");
    await buka("/dashboard");
    await foto("hp-01-dashboard-tambah-nomor", [{ q: `cari("Tambah nomor", "main button")`, teks: "Ketuk Tambah nomor", sisi: "bawah" }], `cari("Tambah nomor", "main button")`);
  }
  if (mau("04-scan-qr", "hp-02-pilih-nomor-hp", "hp-03-isi-nomor", "hp-04-kode", "08-terhubung", "09-buka-knowledge", "10-tulis-info-usaha", "11-periksa-lalu-simpan", "12-tersimpan", "14-unggah-berkas")) {
    await palsu(MENUNGGU);
    await D(900);
    await masuk("pasang@contoh.test");
    const hal = `/nomor/${nPasang}`;
    await buka(`${hal}#koneksi`);
    await teks("Kode QR");
    const QR = `[...document.querySelectorAll("main svg")].sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0]`;
    await foto("04-scan-qr", [{ q: QR, teks: "Scan kode ini dari WhatsApp di HP Anda", sisi: "bawah", jarak: 34 }], QR);
    await H();
    await buka(`${hal}#koneksi`);
    await foto("hp-02-pilih-nomor-hp", [{ q: `cari("Nomor HP", "[role=tab]")`, teks: "Hanya punya 1 HP? Ketuk Nomor HP", sisi: "bawah" }], `cari("Nomor HP", "[role=tab]")`);
    await js(`document.getElementById("coretan").remove()`);
    await klik(`cari("Nomor HP", "[role=tab]")`);
    await js(`isi("main input[type=tel]", "081234567890")`);
    await foto("hp-03-isi-nomor", [
      { q: `document.querySelector("main input[type=tel]")`, teks: "Tulis nomor WhatsApp Anda", sisi: "atas" },
      { q: `cari("Dapatkan kode", "main button")`, teks: "Ketuk ini", sisi: "kanan", jarak: 26 },
    ], `document.querySelector("main input[type=tel]")`);
    await palsu({ ...MENUNGGU, kode: "R7KD2MXA" });
    await buka(`${hal}#koneksi`);
    await klik(`cari("Nomor HP", "[role=tab]")`);
    await foto("hp-04-kode", [{ q: `cari("Salin kode", "main button")`, teks: "Ketuk Salin kode, lalu buka WhatsApp", sisi: "atas" }], `cari("Salin kode", "main button")`);
    await palsu({});
    await D(800);
    await buka(`${hal}#koneksi`);
    await foto("08-terhubung", [{ q: `cari("Terhubung", "main h2 span")`, teks: "Berhasil! Tulisannya hijau: Terhubung", sisi: "kanan" }]);
    await buka(`${hal}#knowledge`);
    await foto("09-buka-knowledge", [
      { q: `cari("Ajari AI", "aside a, aside button, nav a, nav button")`, teks: "Klik Ajari AI", sisi: "kanan" },
      { q: `[...document.querySelectorAll("main button")].find((e) => e.innerText.trim() === "Isi")`, teks: "Klik Isi untuk mengisi satu per satu", sisi: "kiri" },
      { q: `cari("Unggah berkas", "main button")`, teks: "Atau tulis semuanya sekaligus di sini", sisi: "kiri", lebar: 300 },
    ]);
    await js(`document.getElementById("coretan").remove()`);
    await klik(`cari("Unggah berkas", "main button")`);
    await klik(`cari("Tulis", "dialog [role=tab]")`);
    await js(`isi("dialog textarea", "Toko Kue Bu Ani. Brownies kukus 45rb, bolu pandan 40rb, kue ultah mulai 150rb pesan 2 hari sebelumnya. Buka senin sampai sabtu jam 8 pagi sampai 5 sore, minggu libur. Alamat Jl Melati no 10 Bandung. Pesan lewat WA, bayar transfer atau gopay.")`);
    await foto("10-tulis-info-usaha", [
      { q: `document.querySelector("dialog textarea")`, teks: "Tulis seperti chat biasa, tidak perlu rapi", sisi: "kanan", lebar: 210 },
      { q: `cari("Rapikan dengan AI", "dialog button")`, teks: "Klik Rapikan dengan AI", sisi: "kiri" },
    ], `document.querySelector("dialog textarea")`);
    await js(`document.getElementById("coretan").remove()`);
    await klik(`cari("Rapikan dengan AI", "dialog button")`, 900);
    await foto("11-periksa-lalu-simpan", [
      { q: `document.querySelector("dialog textarea")`, teks: "Periksa harga dan jam buka, boleh diubah", sisi: "kanan", lebar: 210 },
      { q: `cari("Simpan ke Informasi Usaha", "dialog button")`, teks: "Sudah benar? Klik Simpan", sisi: "kiri" },
    ], `cari("Simpan ke Informasi Usaha", "dialog button")`);
    await js(`document.getElementById("coretan").remove()`);
    await klik(`cari("Simpan ke Informasi Usaha", "dialog button")`, 1500);
    await teks("Tersimpan ke Informasi Usaha");
    await foto("12-tersimpan", [{ q: `cari("Tersimpan ke Informasi Usaha", "dialog p, dialog span, dialog h3")`, teks: "Tersimpan. AI menjawab dari catatan ini", sisi: "kanan", lebar: 220 }]);
    await js(`document.getElementById("coretan").remove()`);
    await klik(`cari("Unggah", "dialog [role=tab]")`);
    await foto("14-unggah-berkas", [
      { q: `cari("Unggah", "dialog [role=tab]")`, teks: "Klik Unggah berkas", sisi: "kiri" },
      { q: `document.querySelector("dialog input[type=file]").closest("label, div")`, teks: "Pilih file PDF atau teks (maks. 10 MB)", sisi: "kanan", lebar: 210 },
    ]);
  }
  if (mau("15-uji-bot", "16-saklar-balasan-otomatis", "22-dashboard-siap")) {
    await palsu({});
    await D(800);
    await masuk("jalan@contoh.test");
    await buka("/dashboard");
    await foto("16-saklar-balasan-otomatis", [
      { q: `[...document.querySelectorAll("[data-tur~=nav-nomor]")].find((e) => e.getClientRects().length)`, teks: "Pilih nomornya di sini", sisi: "kanan" },
      { q: `document.querySelector("main [role=switch]")`, teks: "Harus hijau: AI membalas pelanggan", sisi: "bawah", lebar: 230 },
    ]);
    await foto("22-dashboard-siap", [
      { q: `document.querySelector("[data-tur~=ringkasan]")`, teks: "Chat masuk, yang sudah dijawab, dan siapa yang siap beli", sisi: "atas", jarak: 28, dx: 60, lebar: 330, pad: 8 },
      { q: `document.querySelector("[data-tur~=menunggu]")`, teks: "Chat yang menunggu jawaban Anda", sisi: "bawah", jarak: 34, pad: 8 },
    ]);
    await buka(`/nomor/${nJalan}#uji-bot`);
    const KOTAK = `[...document.querySelectorAll("main form input:not([type=file]), main form textarea")].find((e) => e.getClientRects().length && /Tulis pesan/.test(e.placeholder))`;
    await js(`isi(${KOTAK}, "Brownies berapa kak?")`);
    await tidur(200);
    await js(`${KOTAK}.closest("form").requestSubmit()`);
    await teks("Mau pesan untuk tanggal");
    await tidur(500);
    await js(`isi(${KOTAK}, "Buka jam berapa?")`);
    await foto("15-uji-bot", [
      { q: KOTAK, teks: "Tulis pertanyaan seperti pelanggan, lalu kirim", sisi: "atas" },
      { q: `[...document.querySelectorAll("main [aria-live] .items-end > div")].filter((e) => e.getClientRects().length).at(-1)`, teks: "AI menjawab dari Informasi Usaha Anda", sisi: "kiri" },
    ]);
  }
} catch (e) {
  console.log("GALAT", e);
}
ws.close();
chrome.kill();
server.kill();
await pg.berhenti().catch(() => {});
await tidur(400);
try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
process.exit(0);
