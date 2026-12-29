import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { JudulBagian, KepalaHalaman } from "@/components/pola";
import { db } from "@/lib/db";
import { formatNomor } from "@/lib/format";
import { nomorCsChatGercep } from "@/lib/followup";
import { MEREK } from "@/lib/merek";
import { requireStaf } from "@/lib/session";
import { kebijakanJalur, kuotaTerpakai } from "@/lib/wa-resmi";
import { angkaTier } from "@/lib/wa-resmi-def";
import { Lipatan, TabFollowup } from "../tab-followup";
import { FormKebijakan } from "./form-kebijakan";

export const metadata: Metadata = { title: `Jalur WhatsApp · Admin · ${MEREK}` };

interface BarisNomor {
  id: number;
  label: string;
  jalur: string;
  user_id: number | null;
  email: string | null;
  nomor_tampil: string | null;
  kualitas: string | null;
  tier: string | null;
  status: string | null;
  waba_id: string | null;
  aktif: boolean | null;
}

const FAKTA = [
  "Di dalam 24 jam sejak pelanggan terakhir chat: balasan & follow-up tetap ditulis AI per orang (gratis untuk pesan layanan sampai 1.000/bulan per nomor).",
  "Di luar 24 jam: hanya template yang disetujui Meta. AI hanya mengisi nama pelanggan dan nama usaha.",
  "Template marketing ditagih Meta per pesan yang sampai, ke akun Meta pemilik nomor, bukan ke ChatGerCep.",
  "Batas penerima di luar 24 jam dihitung per WhatsApp Business Account: 250/hari untuk akun baru, 2.000 setelah verifikasi bisnis, lalu naik otomatis.",
  "Satu nomor hanya satu jalur: nomor resmi harus dihapus dulu dari aplikasi WhatsApp di HP. Scan QR (Baileys) tidak bisa dipakai bersamaan.",
  "Daftar sekali klik (Embedded Signup) & Coexistence butuh ChatGerCep terdaftar sebagai Tech Provider Meta (belum).",
];

async function Isi() {
  await requireStaf();
  const sql = await db();
  const [kebijakan, cs, baris] = await Promise.all([
    kebijakanJalur(),
    nomorCsChatGercep(),
    sql<BarisNomor[]>`
      SELECT n.id, n.label, n.jalur, n.user_id, u.email, r.nomor_tampil, r.kualitas, r.tier, r.status, r.waba_id, r.aktif
        FROM numbers n
        LEFT JOIN nomor_resmi r ON r.number_id = n.id
        LEFT JOIN users u ON u.id = n.user_id
       WHERE n.jalur = 'resmi' OR r.number_id IS NOT NULL
       ORDER BY (n.jalur = 'resmi') DESC, n.id
       LIMIT 200`,
  ]);
  const wabaUnik = [...new Set(baris.filter((b) => b.jalur === "resmi" && b.waba_id).map((b) => b.waba_id as string))];
  const kuota = new Map(await Promise.all(wabaUnik.map(async (w) => [w, await kuotaTerpakai(w)] as const)));
  const csIds = [...cs];
  return (
    <div className="space-y-10">
      <section>
        <JudulBagian judul="Kebijakan untuk nomor pengguna" teks="Berlaku untuk akun berlangganan. Akun gratis selalu memakai scan QR. Admin & developer selalu boleh memasang jalur resmi." />
        <FormKebijakan awal={kebijakan} />
      </section>

      <section>
        <JudulBagian judul={`Nomor CS ${MEREK}`} teks="Jalur nomor CS (follow-up akun & prospek) dipasang dari halaman nomornya, menu Pengaturan. Template follow-up diajukan dari menu Follow-up nomor itu." />
        <div className="flex flex-wrap gap-2.5">
          {csIds.length ? (
            csIds.map((id) => (
              <Link key={id} prefetch={false} href={`/nomor/${id}#koneksi`} className="btn btn-ghost">
                Nomor CS #{id}
              </Link>
            ))
          ) : (
            <p className="t-in text-muted">Nomor CS belum diatur di tab Akun gratis.</p>
          )}
        </div>
      </section>

      <section>
        <JudulBagian judul="Nomor di jalur resmi" />
        {baris.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left">
              <thead className="t-ik text-muted">
                <tr className="border-b border-line">
                  <th className="py-2.5 font-normal">Nomor</th>
                  <th className="py-2.5 font-normal">Pemilik</th>
                  <th className="py-2.5 font-normal">Kualitas</th>
                  <th className="py-2.5 font-normal">Kuota 24 jam</th>
                  <th className="py-2.5 font-normal">Status</th>
                </tr>
              </thead>
              <tbody>
                {baris.map((b) => {
                  const batas = angkaTier(b.tier);
                  return (
                    <tr key={b.id} className="h-[76px] border-b border-line">
                      <td className="pr-3">
                        <Link prefetch={false} href={`/nomor/${b.id}#koneksi`} className="t-ln hover:text-accent">
                          {b.label}
                        </Link>
                        <p className="t-ik text-muted tabular-nums">{b.nomor_tampil ? formatNomor(b.nomor_tampil) : "-"}</p>
                      </td>
                      <td className="t-ik pr-3 text-muted">{cs.has(b.id) ? `CS ${MEREK}` : (b.email ?? "-")}</td>
                      <td className="t-ik pr-3">{b.kualitas ?? "-"}</td>
                      <td className="t-ik pr-3 tabular-nums">
                        {b.jalur === "resmi" && b.waba_id ? `${kuota.get(b.waba_id) ?? 0} / ${batas === null ? "?" : Number.isFinite(batas) ? batas : "∞"}` : "-"}
                      </td>
                      <td className="t-ik">{b.jalur === "resmi" ? (b.status ?? "-") : "Nonaktif (kembali ke QR)"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="t-in border-y border-line py-7 text-muted">Belum ada nomor yang memakai WhatsApp resmi.</p>
        )}
      </section>

      <Lipatan judul="Aturan Meta yang berlaku">
        <ul className="t-ik max-w-2xl list-disc space-y-2 pl-4 text-muted">
          {FAKTA.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <p className="t-im mt-4 text-muted">Dicek di dokumentasi resmi Meta, 18 November 2026. Tarif per pesan Indonesia: lihat whatsappbusiness.com/id/products/platform-pricing.</p>
      </Lipatan>
    </div>
  );
}

export default function HalamanJalurWa() {
  return (
    <>
      <KepalaHalaman judul="Follow-up WhatsApp" teks="Pilih jalur kirim: scan QR atau WhatsApp resmi. Logika follow-up sama, yang berbeda cara kirim dan remnya." />
      <TabFollowup aktif="jalur" />
      <Suspense fallback={<div aria-hidden className="h-[520px] animate-denyut rounded-[20px] bg-subtle/60" />}>
        <Isi />
      </Suspense>
    </>
  );
}
