import "server-only";
import { modeMesin } from "./mode";

/**
 * Belajar pintar dari balasan admin: pelajaran disaring & dicek kecocokannya (pelajaran-inti.ts), dirangkum tiap malam
 * menjadi tanya-jawab yang diperiksa (rangkum-pelajaran.ts), dan gaya bahasa admin ditiru (gaya-admin.ts).
 *
 * Menyala untuk semua nomor di chatgercep.com (sejak 2026-12-30, sesudah masa percobaan di GercepBot); pemilik nomor bisa
 * mematikannya lewat saklar "Belajar dari balasan manusia". Env BELAJAR_PINTAR: "percobaan" = nomor CS ChatGerCep saja,
 * "mati" = tidak ada. Mesin self-host memakai kuota AI milik developernya, jadi di sana hanya menyala dengan "semua".
 */
export async function belajarPintar(numberId: number): Promise<boolean> {
  const mode = (process.env.BELAJAR_PINTAR ?? "").trim().toLowerCase();
  if (mode === "mati") return false;
  if (mode === "semua") return true;
  if (mode === "percobaan") return (await import("./followup")).nomorCsChatGercep().then((ids) => ids.has(numberId), () => false);
  return !modeMesin();
}
