import "server-only";
import { cookies } from "next/headers";
import { type Nomor, nomorMilik } from "./numbers";

/** Nomor yang sedang dipilih di sidebar (cookie cg_nomor, ditulis bagian-nomor.ts); tidak sah / belum ada = nomor pertama. */
export async function nomorPilihan(userId: number): Promise<{ nomor: Nomor[]; pilihan: Nomor | undefined }> {
  const [nomor, jar] = await Promise.all([nomorMilik(userId), cookies()]);
  const id = Number(jar.get("cg_nomor")?.value);
  return { nomor, pilihan: nomor.find((n) => n.id === id) ?? nomor[0] };
}
