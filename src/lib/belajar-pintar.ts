import "server-only";

/**
 * Belajar pintar dari balasan admin: pelajaran disaring & dicek kecocokannya (pelajaran-inti.ts), dirangkum tiap malam
 * menjadi tanya-jawab yang diperiksa (rangkum-pelajaran.ts), dan gaya bahasa admin ditiru (gaya-admin.ts).
 *
 * Masa percobaan (2026-12-30): hanya nomor CS ChatGerCep (GercepBot). Merangkum dan mempelajari gaya memanggil AI, jadi
 * baru dibuka ke semua nomor dengan env BELAJAR_PINTAR=semua setelah hasilnya terbukti.
 */
export async function belajarPintar(numberId: number): Promise<boolean> {
  const mode = (process.env.BELAJAR_PINTAR ?? "").trim().toLowerCase();
  if (mode === "semua") return true;
  if (mode === "mati") return false;
  return (await import("./followup")).nomorCsChatGercep().then((ids) => ids.has(numberId), () => false);
}
