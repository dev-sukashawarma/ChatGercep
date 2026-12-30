import "server-only";
import { createHash } from "node:crypto";
import { getSetting, setSetting } from "./db";
import { nomorById } from "./numbers";
import { sendwia } from "./sendwia";
import { muatResmi, pasangResmiSendwia } from "./wa-resmi";
import { POLA_KEY_SENDWIA } from "./wa-resmi-sendwia-def";

/**
 * Pindahkan nomor pengguna dari QR ke WhatsApp resmi (SendWia) dari env server, tanpa isian kunci di panel:
 *   SENDWIA_NOMOR=<id nomor>:<nomor WhatsApp>:<API key>   (lebih dari satu dipisah koma)
 *
 *   - Selama nomornya belum tersambung sebagai Official di SendWia, tidak ada yang disentuh: sesi QR tetap menjawab.
 *     Begitu tersambung, nomor dipindah pada pemeriksaan berikutnya, jadi jeda AI-nya paling lama sekitar JEDA_CEK_MS.
 *   - Nomor WhatsApp dicocokkan di dua sisi (tabel numbers & SendWia), supaya kunci yang tertukar tidak memindahkan nomor lain.
 *   - Dipindah sekali per kunci. Bila sesudahnya nomor sengaja dikembalikan ke QR, server tidak memindahkannya lagi.
 *   - Hemat: satu GET /accounts per pemeriksaan, dan berhenti setelah semua nomor beres.
 */
const JEDA_CEK_MS = 2 * 60_000;

export interface NomorServer {
  id: number;
  waId: string;
  kunci: string;
}

/** Entri yang tidak sah dilaporkan lewat urutannya, tanpa menampilkan isinya (memuat API key). */
export function uraiNomorServer(mentah: string | undefined): { nomor: NomorServer[]; salah: number[] } {
  const nomor: NomorServer[] = [];
  const salah: number[] = [];
  const bagian = (mentah ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  bagian.forEach((b, i) => {
    const [id, waId, kunci, ...sisa] = b.split(":").map((s) => s.trim());
    if (sisa.length || !/^[1-9]\d{0,8}$/.test(id) || !/^\d{8,15}$/.test(waId ?? "") || !POLA_KEY_SENDWIA.test(kunci ?? "") || nomor.some((n) => n.id === Number(id))) salah.push(i + 1);
    else nomor.push({ id: Number(id), waId, kunci });
  });
  return { nomor, salah };
}

export type HasilSambung = "dipasang" | "sudah" | "dikembalikan" | "menunggu";

interface AkunSw {
  id?: string;
  phone_number?: string | null;
  gateway?: string;
  status?: string;
}

const sidikKunci = (kunci: string): string => createHash("sha256").update(kunci).digest("hex").slice(0, 16);

/** Satu nomor: pindahkan bila sudah siap di SendWia. Galat dilempar dan dicoba lagi pada pemeriksaan berikutnya. */
export async function sambungNomor(s: NomorServer): Promise<HasilSambung> {
  await muatResmi();
  const n = await nomorById(s.id);
  if (!n) throw new Error("nomor tidak ada di ChatGerCep");
  if (n.wa_id !== s.waId) throw new Error("nomor WhatsApp di ChatGerCep berbeda dengan SENDWIA_NOMOR");
  const setelan = `sendwia_nomor_sidik:${s.id}`;
  const sidik = sidikKunci(s.kunci);
  if ((await getSetting(setelan)) === sidik) return n.jalur === "resmi" ? "sudah" : "dikembalikan";
  const { data } = await sendwia<{ data?: AkunSw[] }>(s.kunci, "GET", "/accounts");
  const akun = (Array.isArray(data) ? data : []).find((a) => a.gateway === "official" && a.id && (a.phone_number ?? "").replace(/\D/g, "") === s.waId);
  if (!akun?.id || akun.status !== "connected") return "menunggu";
  await pasangResmiSendwia(s.id, { api_key: s.kunci, akun_id: akun.id, setelan: {} });
  await setSetting(setelan, sidik);
  return "dipasang";
}

interface Memori {
  timer: ReturnType<typeof setInterval> | null;
  jalan: boolean;
  /** Keadaan terakhir per nomor: log hanya ditulis saat berubah. */
  kabar: Map<number, string>;
}
const g = globalThis as unknown as { __waResmiServer?: Memori };
const m: Memori = (g.__waResmiServer ??= { timer: null, jalan: false, kabar: new Map() });

const KABAR: Record<HasilSambung, string> = {
  dipasang: "pindah dari QR ke WhatsApp resmi (SendWia)",
  sudah: "sudah memakai WhatsApp resmi (SendWia)",
  dikembalikan: "sudah pernah dipindah lalu dikembalikan ke QR; tidak dipindah lagi",
  menunggu: "belum tersambung sebagai Official di SendWia; tetap memakai QR",
};

/** Satu putaran; mengembalikan nomor yang masih perlu diperiksa lagi. */
export async function putaranSambung(daftar: NomorServer[]): Promise<NomorServer[]> {
  const sisa: NomorServer[] = [];
  for (const s of daftar) {
    let kabar: string;
    try {
      const h = await sambungNomor(s);
      kabar = KABAR[h];
      if (h === "menunggu") sisa.push(s);
    } catch (e) {
      kabar = `gagal disambungkan, dicoba lagi: ${e instanceof Error ? e.message : String(e)}`;
      sisa.push(s);
    }
    if (m.kabar.get(s.id) !== kabar) {
      m.kabar.set(s.id, kabar);
      console.info(`[wa-resmi] nomor ${s.id} ${kabar}`);
    }
  }
  return sisa;
}

export function mulaiNomorServer(): void {
  if (m.timer) return;
  const { nomor, salah } = uraiNomorServer(process.env.SENDWIA_NOMOR);
  if (salah.length) console.error(`[wa-resmi] SENDWIA_NOMOR: entri ke-${salah.join(", ")} tidak sah. Bentuknya id:nomorWhatsApp:swk_...`);
  if (!nomor.length) return;
  let sisa = nomor;
  const cek = async () => {
    if (m.jalan) return;
    m.jalan = true;
    try {
      sisa = await putaranSambung(sisa);
      if (!sisa.length && m.timer) clearInterval(m.timer);
    } finally {
      m.jalan = false;
    }
  };
  m.timer = setInterval(() => void cek(), JEDA_CEK_MS);
  m.timer.unref?.();
  void cek();
}
