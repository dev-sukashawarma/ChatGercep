/** Batas pemanggilan AI per key (biaya AI milik pemilik mesin, tetap dijaga dari lonjakan tak sengaja). */
export const AI_PER_MENIT = Math.max(1, Number(process.env.API_AI_PER_MENIT) || 60);
