"use server";

import { revalidatePath } from "next/cache";
import { catatFitur } from "@/lib/analitik";
import { terlaluSering } from "@/lib/batas";
import { PERKIRAAN_BIAYA, type SetelanLeads, statusLeadSah } from "@/lib/leads/def";
import type { ChatLead } from "@/lib/leads/chat";
import type { MasukanCari, Saringan } from "@/lib/leads/leads";
import { modeMesin } from "@/lib/mode";
import { PenggunaError, catatLog } from "@/lib/pengguna";
import { type User, requireStaf } from "@/lib/session";
import { WaError } from "@/lib/wa";

/** Aksi Cari Leads (admin, src/lib/leads/leads.ts). Semua khusus staf. API key hanya ada di .env server, tidak pernah lewat panel. */
export interface HasilLeads {
  ok: boolean;
  pesan?: string;
  /** Template yang gagal diajukan beserta alasannya. */
  gagal?: string[];
}

async function jalan(fn: (staf: User) => Promise<Omit<HasilLeads, "ok">>): Promise<HasilLeads> {
  const staf = await requireStaf();
  if (modeMesin()) return { ok: false, pesan: "Hanya di ChatGerCep pusat." };
  if (await terlaluSering(`leads:${staf.id}`, 120, 600_000)) return { ok: false, pesan: "Terlalu sering. Tunggu beberapa menit." };
  try {
    const r = await fn(staf);
    revalidatePath("/admin/leads", "layout");
    return { ok: true, ...r };
  } catch (e) {
    if (e instanceof PenggunaError || e instanceof WaError) return { ok: false, pesan: e.message };
    console.error("[leads]", e instanceof Error ? e.message : e);
    return { ok: false, pesan: "Terjadi kesalahan. Coba lagi." };
  }
}
const teks = (v: unknown, maks = 100): string => (typeof v === "string" ? v.trim().slice(0, maks) : "");

export async function leadsCariAction(d: MasukanCari): Promise<HasilLeads> {
  return jalan(async (staf) => {
    const { buatPencarian } = await import("@/lib/leads/leads");
    const m = { jenis: teks(d?.jenis), kata: teks(d?.kata), kota: teks(d?.kota), kecamatan: teks(d?.kecamatan), maks: Number(d?.maks) };
    await buatPencarian(staf.id, m);
    await catatLog(staf, "leads_cari", null, `${m.jenis || m.kata} di ${m.kecamatan ? `${m.kecamatan}, ` : ""}${m.kota || "semua kota besar"}, maks ${m.maks}`);
    catatFitur(staf.id, "admin.leads_cari");
    return {};
  });
}

export async function leadsBatalCariAction(id: number): Promise<HasilLeads> {
  return jalan(async () => {
    if (!Number.isInteger(id) || id <= 0) throw new PenggunaError("Data tidak valid.");
    await (await import("@/lib/leads/leads")).batalkanPencarian(id);
    return {};
  });
}

/** Kecamatan sebuah kota, dimuat saat kotanya dipilih (daftar lengkapnya 20 KB, tidak ikut halaman). */
export async function kecamatanAction(kota: string): Promise<string[]> {
  await requireStaf();
  return (await import("@/lib/leads/maps")).daftarKecamatan(teks(kota));
}

export async function leadsUbahAction(aksi: "antre" | "lewati" | "kembali", ids: number[] | null, saringan: Saringan): Promise<HasilLeads> {
  return jalan(async (staf) => {
    if (!["antre", "lewati", "kembali"].includes(aksi)) throw new PenggunaError("Data tidak valid.");
    if (ids !== null && (!Array.isArray(ids) || !ids.length || ids.length > 100 || !ids.every((i) => Number.isInteger(i) && i > 0))) throw new PenggunaError("Pilih minimal satu lead.");
    const s: Saringan = {
      status: statusLeadSah(saringan?.status) ? saringan.status : "",
      cari: teks(saringan?.cari),
      cariId: Number.isInteger(saringan?.cariId) && saringan.cariId! > 0 ? saringan.cariId : null,
    };
    const n = await (await import("@/lib/leads/leads")).ubahLeads(aksi, ids, s);
    await catatLog(staf, `leads_${aksi}`, null, `${n} lead`);
    catatFitur(staf.id, "admin.leads_antre");
    const kata = aksi === "antre" ? "masuk antrean" : aksi === "lewati" ? "dilewati" : "dikembalikan";
    return { pesan: n ? `${n.toLocaleString("id-ID")} lead ${kata}.` : "Tidak ada lead yang bisa diubah." };
  });
}

export async function leadsSetelanAction(s: SetelanLeads): Promise<HasilLeads> {
  return jalan(async (staf) => {
    const b = await (await import("@/lib/leads/leads")).simpanSetelanLeads({ aktif: s?.aktif, batasHari: s?.batasHari, jamMulai: s?.jamMulai, jamAkhir: s?.jamAkhir, pengingat: s?.pengingat });
    await catatLog(staf, "leads_setelan", null, `${b.aktif ? "nyala" : "mati"}, ${b.batasHari} per hari, ${b.jamMulai}-${b.jamAkhir} WIB, pengingat ${b.pengingat ? "ya" : "tidak"}`);
    catatFitur(staf.id, "admin.leads_setelan");
    return { pesan: b.aktif ? "Tersimpan. Pengiriman menyala." : "Tersimpan. Pengiriman mati." };
  });
}

/** Isi chat satu lead (lib/leads/chat.ts), diambil saat dialognya dibuka dan selama terbuka. */
export async function leadChatAction(id: number): Promise<ChatLead | null> {
  await requireStaf();
  if (modeMesin() || !Number.isInteger(id) || id <= 0) return null;
  return (await import("@/lib/leads/chat")).chatLead(id);
}

/** Pencarian & penawaran otomatis harian (lib/leads/otomatis.ts). */
export async function leadsOtomatisAction(d: Pick<SetelanLeads, "otomatis" | "jumlahOtomatis">): Promise<HasilLeads> {
  return jalan(async (staf) => {
    const [L, O] = await Promise.all([import("@/lib/leads/leads"), import("@/lib/leads/otomatis")]);
    const b = await L.simpanSetelanLeads({ otomatis: d?.otomatis === true, jumlahOtomatis: d?.jumlahOtomatis });
    O.segeraOtomatis();
    await catatLog(staf, "leads_otomatis", null, `${b.otomatis ? "nyala" : "mati"}, ${b.jumlahOtomatis} per hari`);
    catatFitur(staf.id, "admin.leads_otomatis");
    return { pesan: b.otomatis ? `Menyala. ${b.jumlahOtomatis} usaha ditawari tiap hari, sekitar Rp${(b.jumlahOtomatis * PERKIRAAN_BIAYA).toLocaleString("id-ID")} per hari.` : "Dimatikan. Tidak ada usaha baru yang dicari sendiri." };
  });
}

export async function leadsTemplatAction(aksi: "ajukan" | "segarkan"): Promise<HasilLeads> {
  return jalan(async (staf) => {
    const L = await import("@/lib/leads/leads");
    catatFitur(staf.id, "admin.leads_templat");
    if (aksi !== "ajukan") return (await L.segarkanTemplatLeads(), { pesan: "Status terbaru sudah diambil." });
    const gagal = await L.ajukanTemplatLeads();
    await catatLog(staf, "leads_templat", null, gagal.length ? `${gagal.length} gagal` : "diajukan");
    return gagal.length ? { pesan: `${gagal.length} template belum diterima.`, gagal } : { pesan: "Diajukan ke Meta. Biasanya ditinjau dalam beberapa menit sampai 24 jam." };
  });
}
