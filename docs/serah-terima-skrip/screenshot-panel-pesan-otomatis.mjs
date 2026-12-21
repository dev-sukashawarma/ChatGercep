// Screenshot tab "Pesan Otomatis" di menu CRM / WhatsApp panel Clorismen (repo panel-dashboard-clorismen).
// Panel dijalankan di container sementara (SQLite + data contoh, bukan database produksi), dibuka lewat tunnel SSH ke
// http://127.0.0.1:8099. Pakai: node docs/serah-terima-skrip/screenshot-panel-pesan-otomatis.mjs <folder keluaran>
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const keluar = path.resolve(process.argv[2] ?? "screenshot-panel-pesan-otomatis");
mkdirSync(keluar, { recursive: true });
const dasar = process.env.DASAR ?? "http://127.0.0.1:8099";
const EMAIL = "cs@contoh.test";
const PASS = "contoh12345";
const tmp = path.join(os.tmpdir(), "panel-ss-otomatis");
rmSync(tmp, { recursive: true, force: true });

// CDP=http://host:port memakai Chrome yang sudah berjalan (mis. container di server); tanpa CDP: Chrome lokal Windows.
const portCdp = 9333;
const alamatCdp = process.env.CDP ?? `http://127.0.0.1:${portCdp}`;
const chrome = process.env.CDP ? { kill() {} } : spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new", `--remote-debugging-port=${portCdp}`, `--user-data-dir=${path.join(tmp, "chrome")}`, "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "about:blank",
]);
let ws;
for (let i = 0; i < 100 && !ws; i++) {
  try {
    const hal = (await (await fetch(`${alamatCdp}/json/list`)).json()).find((d) => d.type === "page");
    if (hal) ws = new WebSocket(hal.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, alamatCdp.replace(/^http/, "ws")));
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
const tungguMuat = () => new Promise((r) => { const f = (m) => { if (m.method === "Page.loadEventFired") { pendengar.splice(pendengar.indexOf(f), 1); r(); } }; pendengar.push(f); });
async function buka(jalur) {
  const muat = tungguMuat();
  await cdp("Page.navigate", { url: `${dasar}${jalur}` });
  await muat;
  await tidur(900);
}
async function ukuran(lebar, hp) {
  await cdp("Emulation.setDeviceMetricsOverride", { width: lebar, height: hp ? 844 : 900, deviceScaleFactor: hp ? 2 : 1, mobile: hp });
}
async function foto(nama, { pilih, penuh } = {}) {
  await tidur(300);
  let clip;
  if (pilih) {
    const r = await evaluasi(`(() => { const el = ${pilih}; if (!el) return null; el.scrollIntoView({ block: "start" }); const b = el.getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height }; })()`);
    if (!r) throw new Error(`elemen tidak ada: ${nama}`);
    await tidur(300);
    clip = { x: Math.max(0, r.x - 12), y: Math.max(0, r.y - 12), width: r.w + 24, height: r.h + 24, scale: 1 };
  } else if (penuh) {
    const t = await evaluasi("Math.max(document.body.scrollHeight, document.documentElement.scrollHeight)");
    const l = await evaluasi("document.documentElement.clientWidth");
    clip = { x: 0, y: 0, width: l, height: t, scale: 1 };
  } else await evaluasi("scrollTo(0, 0)");
  const { data } = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: !!clip, ...(clip ? { clip } : {}) });
  writeFileSync(path.join(keluar, `${nama}.png`), Buffer.from(data, "base64"));
  console.log(`  foto ${nama}.png`);
}
async function masuk() {
  await cdp("Network.enable");
  await cdp("Network.clearBrowserCookies");
  await buka("/login");
  const muat = tungguMuat();
  await evaluasi(`(() => {
    document.getElementById("email").value = ${JSON.stringify(EMAIL)};
    document.getElementById("password").value = ${JSON.stringify(PASS)};
    document.querySelector("form").submit();
  })()`);
  await muat;
  await tidur(800);
}
const sakelar = (jenis) => `[...document.querySelectorAll('form input[name=jenis]')].find((i) => i.value === ${JSON.stringify(jenis)})?.closest('form')`;

try {
  await ukuran(1440, false);
  await masuk();
  for (const [lebar, hp, akhiran] of [[1440, false, "desktop"], [390, true, "hp"]]) {
    await ukuran(lebar, hp);
    await buka("/crm-orders/otomatis");
    await foto(`01-pesan-otomatis-atas-${akhiran}`);
    await foto(`02-pesan-otomatis-satu-halaman-${akhiran}`, { penuh: true });
    await foto(`03-jenis-pesan-sakelar-${akhiran}`, { pilih: `[...document.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent.includes('Jenis pesan'))` });
    await foto(`04-riwayat-kiriman-${akhiran}`, { pilih: `document.querySelector('table').closest('section')` });
    // Isi pesan dibuka lengkap (tombol "Lihat lengkap" di baris pertama).
    await evaluasi(`(() => { const b = [...document.querySelectorAll('table button')].find((x) => x.textContent.includes('Lihat lengkap')); b.click(); })()`);
    await foto(`04b-isi-pesan-dibuka-${akhiran}`, { pilih: `document.querySelector('table tbody tr')` });
    await buka("/crm-orders/otomatis?jenis=shipped");
    await foto(`05-filter-resi-${akhiran}`, { pilih: `document.querySelector('table').closest('section')` });
    await buka("/crm-orders/otomatis?q=TIDAKADA");
    await foto(`06-cari-kosong-${akhiran}`, { pilih: `document.querySelector('table').closest('section')` });
    await buka("/crm-orders");
    await foto(`07-tab-pesanan-whatsapp-${akhiran}`);
  }
  // Sakelar dimatikan: klik "Ajakan beli lagi" lalu foto keadaan Mati + pesan sukses.
  await ukuran(1440, false);
  await buka("/crm-orders/otomatis");
  const muat = tungguMuat();
  await evaluasi(`${sakelar("repeat")}.submit()`);
  await muat;
  await tidur(800);
  await foto("08-setelah-matikan-ajakan-desktop");
  await evaluasi(`${sakelar("repeat")}.submit()`); // nyalakan lagi
  await tidur(1500);
} finally {
  chrome.kill();
}
