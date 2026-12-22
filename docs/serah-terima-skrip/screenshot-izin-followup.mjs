// Screenshot izin follow-up per akun (saklar khusus developer + kartu minta aktivasi): build standalone lokal +
// PostgreSQL sementara + akun & chat contoh (bukan produksi, tanpa kredensial asli).
// Pakai dari akar proyek (setelah `next build`): node --import ./uji/loader.mjs <skrip ini> <folder keluaran>
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const akar = process.cwd();
const keluar = path.resolve(process.argv[2] ?? "screenshot-izin-followup");
mkdirSync(keluar, { recursive: true });
const tmp = path.join(os.tmpdir(), "wa-ss-izin-followup");
const app = path.join(tmp, "app");
rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
mkdirSync(tmp, { recursive: true });
cpSync(path.join(akar, ".next/standalone"), app, { recursive: true });
cpSync(path.join(akar, ".next/static"), path.join(app, ".next/static"), { recursive: true });
if (existsSync(path.join(akar, "public"))) cpSync(path.join(akar, "public"), path.join(app, "public"), { recursive: true });
for (const f of [".env", ".env.local", ".env.production"]) rmSync(path.join(app, f), { force: true });

const { mulaiPg, portBebas } = await import(pathToFileURL(path.join(akar, "uji/pg-lokal.mjs")).href);
const pg = await mulaiPg({ dir: path.join(tmp, "pg"), sementara: true });
process.env.DATABASE_URL = pg.url;
process.env.DATA_DIR = path.join(tmp, "data");
process.env.AUTH_SECRET = "s".repeat(48);
const lib = (f) => import(pathToFileURL(path.join(akar, f)).href);
const { db, sekarang } = await lib("src/lib/db.ts");
const P = await lib("src/lib/pengguna.ts");
const { tambahNomor } = await lib("src/lib/numbers.ts");
const { tambahDokumen } = await lib("src/lib/knowledge.ts");
const sql = await db();

// ---------- Data contoh ----------
const PASS = "Rahasia-uji-2026";
const rina = await P.buatAkun({ email: "laundry@contoh.test", nama: "Laundry Melati", password: PASS });
const dev = await P.buatAkun({ email: "developer@contoh.test", nama: "Tim Developer", password: PASS });
const adm = await P.buatAkun({ email: "admin@contoh.test", nama: "Admin Kantor", password: PASS });
await sql`UPDATE users SET peran = 'developer' WHERE id = ${dev.id}`;
await sql`UPDATE users SET peran = 'admin' WHERE id = ${adm.id}`;
const gratis = await P.buatAkun({ email: "gratis@contoh.test", nama: "Toko Gratis", password: PASS });
for (const u of [rina, gratis, dev, adm]) for (const x of ["dashboard", "nomor"]) await P.tandaiTurSelesai(u.id, x);
const t = sekarang();
await sql`INSERT INTO langganan(user_id, nama_paket, mulai, sampai, kuota_nomor, kuota_balasan, sumber) VALUES (${rina.id}, 'Bisnis', ${t - 86400}, ${t + 30 * 86400}, 3, 4000, 'admin')`;
const melati = await tambahNomor("Laundry Melati", rina.id);
const kemang = await tambahNomor("Cabang Kemang", rina.id);
const baru = await tambahNomor("Cabang Baru", rina.id);
const tokoGratis = await tambahNomor("Toko Gratis", gratis.id);
for (const [n, wa] of [[melati, "6281200001111"], [kemang, "6281200002222"], [baru, "6281200003333"], [tokoGratis, "6281200004444"]]) {
  await sql`UPDATE numbers SET wa_id = ${wa}, bot_aktif = true, created_at = ${t - 40 * 86400} WHERE id = ${n.id}`;
  await tambahDokumen({ numberId: n.id, judul: "Usaha", sumber: "teks", teks: "Laundry Melati. Cuci bedcover king Rp35.000, selesai 2 hari. Kiloan Rp8.000/kg. Jemput gratis area Jl. Melati minimal 5 kg." });
  await sql`INSERT INTO stats(number_id, tanggal, masuk, dibalas) VALUES (${n.id}, (now() AT TIME ZONE 'Asia/Jakarta')::date, 140, 120)`;
}
await sql.end({ timeout: 2 });

// ---------- Server lokal ----------
const port = await portBebas();
const dasar = `http://127.0.0.1:${port}`;
const env = { ...process.env, NODE_ENV: "production", PORT: String(port), HOSTNAME: "127.0.0.1", APP_URL: dasar, HERMES_API_URL: "http://127.0.0.1:9", HERMES_API_KEY: "x" };
const server = spawn(process.execPath, ["server.js"], { cwd: app, env, stdio: ["ignore", "pipe", "pipe"] });
server.stderr.on("data", (b) => process.stderr.write(`[server] ${b}`));
let siap = false;
for (let i = 0; i < 200 && !siap; i++) {
  try {
    siap = (await fetch(`${dasar}/api/health`)).ok;
  } catch {}
  if (!siap) await new Promise((r) => setTimeout(r, 150));
}
if (!siap) throw new Error("server tidak siap");

// ---------- Chrome headless lewat CDP ----------
const portCdp = await portBebas();
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new", `--remote-debugging-port=${portCdp}`, `--user-data-dir=${path.join(tmp, "chrome")}`, "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "about:blank",
]);
let ws;
for (let i = 0; i < 100 && !ws; i++) {
  try {
    const hal = (await (await fetch(`http://127.0.0.1:${portCdp}/json/list`)).json()).find((d) => d.type === "page");
    if (hal) ws = new WebSocket(hal.webSocketDebuggerUrl);
  } catch {}
  if (!ws) await new Promise((r) => setTimeout(r, 150));
}
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let idBerikut = 1;
const tunggu = new Map();
const pendengar = [];
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && tunggu.has(m.id)) {
    const { ok, gagal } = tunggu.get(m.id);
    tunggu.delete(m.id);
    m.error ? gagal(new Error(m.error.message)) : ok(m.result);
  } else if (m.method) for (const f of pendengar) f(m);
});
const cdp = (method, params = {}) => new Promise((ok, gagal) => { const id = idBerikut++; tunggu.set(id, { ok, gagal }); ws.send(JSON.stringify({ id, method, params })); });
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
await cdp("Page.enable");
await cdp("Runtime.enable");
await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }, { name: "prefers-reduced-motion", value: "reduce" }] });
const evaluasi = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result.value;
async function buka(jalur) {
  const muat = new Promise((r) => { const f = (m) => { if (m.method === "Page.loadEventFired") { pendengar.splice(pendengar.indexOf(f), 1); r(); } }; pendengar.push(f); });
  await cdp("Page.navigate", { url: dasar + jalur });
  await muat;
  await tidur(1200);
}
async function ukuran(lebar, hp) {
  await cdp("Emulation.setDeviceMetricsOverride", { width: lebar, height: hp ? 844 : 900, deviceScaleFactor: hp ? 2 : 1, mobile: hp });
}
async function foto(nama, { pilih, penuh = false } = {}) {
  await tidur(500);
  let clip;
  if (pilih) {
    const r = await evaluasi(`(() => { const el = ${pilih}; if (!el) return null; el.scrollIntoView({ block: "start" }); const b = el.getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height }; })()`);
    if (!r) throw new Error(`elemen tidak ada: ${nama}`);
    clip = { x: Math.max(0, r.x - 12), y: Math.max(0, r.y - 12), width: r.w + 24, height: r.h + 24, scale: 1 };
  }
  const { data } = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: penuh || !!clip, ...(clip ? { clip } : {}) });
  writeFileSync(path.join(keluar, `${nama}.png`), Buffer.from(data, "base64"));
  console.log(`  foto ${nama}.png`);
}
async function masuk(email) {
  await cdp("Network.enable");
  await cdp("Network.clearBrowserCookies");
  await buka("/login");
  await evaluasi(`(() => {
    const isi = (id, v) => { const el = document.getElementById(id); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); };
    isi("email", ${JSON.stringify(email)}); isi("password", ${JSON.stringify(PASS)});
    document.querySelector("form").requestSubmit();
  })()`);
  for (let i = 0; i < 60; i++) {
    await tidur(200);
    if ((await evaluasi("location.pathname")) !== "/login") break;
  }
  await tidur(800);
}
const klikTeks = async (teks, dalam = "document") =>
  evaluasi(`(() => { const b = [...(${dalam}).querySelectorAll("button, summary, a")].filter((x) => x.offsetParent !== null).find((x) => x.textContent.trim().includes(${JSON.stringify(teks)})); if (!b) return false; b.click(); return true; })()`);
const tungguTeks = async (teks) => {
  for (let i = 0; i < 60; i++) {
    if (await evaluasi(`document.body.innerText.includes(${JSON.stringify(teks)})`)) return;
    await tidur(150);
  }
  throw new Error(`teks tidak muncul: ${teks}`);
};
const KARTU = `[...document.querySelectorAll("section, div")].filter((s) => s.className?.includes?.("card") && [...s.querySelectorAll("h2, h3")].some((h) => h.textContent.trim() === "Follow-up otomatis")).at(-1)`;
const SAKLAR = `document.querySelector('[role="switch"][aria-label="Follow-up otomatis untuk akun ini"]')`;
const PANEL = `document.querySelector('[role="tabpanel"]:not([hidden])')`;
let v = 0;
const tab = async (id, teks) => { await buka(`/nomor/${id}?v=${++v}#followup`); await tungguTeks(teks); };
const atur = async (id, teks) => { await buka(`/admin/pengguna/${id}?v=${++v}#pengaturan`); await tungguTeks(teks); };
const pastikan = (b, apa) => { if (!b) throw new Error(`GAGAL: ${apa}`); console.log(`  ok   ${apa}`); };
const dua = async (nama, siap) => { for (const [l, hp, s] of [[1440, false, "desktop"], [390, true, "hp"]]) { await ukuran(l, hp); await siap(); await foto(`${nama}-${s}`, { penuh: hp }); if (hp) pastikan(await evaluasi("document.documentElement.scrollWidth <= innerWidth"), `${nama}: tidak melebar di HP`); } };

try {
  await ukuran(1440, false);
  await masuk("laundry@contoh.test");
  await dua("01-user-belum-aktif", () => tab(melati.id, "belum aktif"));
  const url = decodeURIComponent(await evaluasi(`[...document.querySelectorAll("a")].find((a) => a.textContent.includes("Minta aktivasi")).href`));
  console.log(url);
  pastikan(url.startsWith("https://wa.me/6285885497377?text=") && url.includes("laundry@contoh.test"), "tautan WhatsApp ke nomor developer berisi email akun");

  await ukuran(1440, false);
  await masuk("admin@contoh.test");
  await atur(rina.id, "Katalog Pintar");
  pastikan(!(await evaluasi(`!!${SAKLAR}`)), "admin tidak melihat saklar");
  await foto("02-admin-tanpa-saklar-desktop");

  await masuk("developer@contoh.test");
  await dua("03-developer-saklar-nonaktif", () => atur(rina.id, "Khusus developer"));
  await dua("04-developer-buka-nomor", () => tab(melati.id, "Buka saklar akun ini"));
  await ukuran(1440, false);
  await atur(rina.id, "Khusus developer");
  await evaluasi(`${SAKLAR}.click()`);
  await tungguTeks("Follow-up otomatis diaktifkan");
  pastikan((await evaluasi(`${SAKLAR}.getAttribute("aria-checked")`)) === "true", "saklar menyala");
  await foto("05-developer-saklar-aktif-desktop");
  await ukuran(390, true);
  await foto("05-developer-saklar-aktif-hp", { pilih: KARTU });

  await ukuran(1440, false);
  await masuk("laundry@contoh.test");
  await buka("/notifikasi");
  await tungguTeks("Follow-up otomatis sudah aktif");
  await foto("06-user-notifikasi-desktop");
  await dua("07-user-sudah-aktif", () => tab(melati.id, "Ritme pesan"));

  await ukuran(1440, false);
  await masuk("developer@contoh.test");
  await atur(rina.id, "Khusus developer");
  await evaluasi(`${SAKLAR}.click()`);
  await tungguTeks("Follow-up otomatis dimatikan");
  await foto("08-developer-dimatikan-lagi-desktop");
  await masuk("laundry@contoh.test");
  await tab(melati.id, "belum aktif");
  pastikan(true, "tab user terkunci lagi");
  await masuk("gratis@contoh.test");
  await dua("09-user-tanpa-paket", () => tab(tokoGratis.id, "Lihat paket"));
} finally {
  chrome.kill();
  server.kill();
  await pg.berhenti().catch(() => {});
}
process.exit(0);
