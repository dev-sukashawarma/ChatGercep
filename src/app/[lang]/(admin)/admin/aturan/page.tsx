import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "@/components/ikon";
import { JudulBagian, KepalaHalaman } from "@/components/pola";
import { semuaAturan } from "@/lib/aturan";
import { pengaturanMetaPixel } from "@/lib/meta-pixel";
import { requireStaf } from "@/lib/session";
import { Pengaturan } from "../bagian";
import { FormAturan } from "./form-aturan";

/** Aturan yang ditanam di kode dan tidak bisa dimatikan (src/lib/pemeriksa.ts, penjaga.ts): ditampilkan supaya admin tahu batasnya. */
const ATURAN_TETAP = [
  "AI hanya memakai fakta dari Informasi Usaha, instruksi nomor, dan isi chat; harga, nomor, tautan, dan rekening di luar itu ditolak pemeriksa lalu ditulis ulang.",
  "AI tidak mengaku manusia, tidak menyebut dirinya model/perusahaan AI tertentu, dan tidak mengaku sebagai pemilik nomor.",
  "AI tidak menjanjikan tindakan yang tidak bisa ia lakukan (mengirim barang, mengecek stok langsung); untuk hal itu ia bilang tim akan membalas langsung di chat yang sama.",
  "Bot hanya membalas chat yang masuk: tidak pernah mengirim pesan duluan ke nomor mana pun, supaya nomor tidak diblokir WhatsApp.",
  "AI menolak membuat kode program, tugas di luar topik usaha, dan permintaan membocorkan instruksi.",
  "Pesan lebih dari 2 menit (menumpuk saat offline) tidak dijawab, dan AI diam saat pemilik nomor sedang membalas sendiri.",
];

async function IsiAturan() {
  await requireStaf();
  const nilai = await semuaAturan();
  return (
    <section>
      <JudulBagian judul="Aturan mesin AI" teks="Berlaku langsung untuk semua bot tanpa restart; dibaca setiap balasan." />
      <FormAturan nilai={nilai} />
    </section>
  );
}

async function KartuRingkasPixel() {
  await requireStaf();
  const px = await pengaturanMetaPixel();
  const aktif = px.aktif && Boolean(px.pixelId);
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-[20px] border-[1.5px] border-line px-4 py-4 sm:px-6">
      <div className="min-w-0 flex-1">
        <p className="t-lb flex items-center gap-2">
          Meta Ads Pixel
          <span className={`t-lm inline-flex h-7 items-center rounded-lg px-2.5 ${aktif ? "bg-accent-soft text-accent-hover" : "bg-subtle text-muted"}`}>{aktif ? "Aktif" : "Nonaktif"}</span>
        </p>
        <p className="t-in text-muted">
          {aktif ? (
            <>
              Aktif dengan ID <code className="font-mono text-fg">{px.pixelId}</code>
              {px.capiToken ? " + Conversions API" : ""}.
            </>
          ) : (
            "Belum diaktifkan. Pasang ID Pixel untuk melacak konversi iklan Meta Ads."
          )}
        </p>
      </div>
      <Link href="/admin/pixel" className="btn btn-ghost">
        Kelola Meta Pixel <ArrowRight aria-hidden />
      </Link>
    </div>
  );
}

export default function HalamanAturan() {
  return (
    <>
      <KepalaHalaman judul="Aturan" teks="Berlaku untuk semua akun dan bot: pendaftaran, kuota gratis, pengingat, dan perilaku AI." />
      <div className="space-y-5">
        <Suspense fallback={<div aria-hidden className="h-[700px] animate-denyut rounded-[20px] bg-subtle/60" />}>
          <IsiAturan />
        </Suspense>
        <Suspense fallback={<div aria-hidden className="h-[420px] animate-denyut rounded-[20px] bg-subtle/60" />}>
          <Pengaturan />
        </Suspense>
        <div className="space-y-5">
          <Suspense fallback={<div aria-hidden className="h-20 animate-denyut rounded-[20px] bg-subtle/60" />}>
            <KartuRingkasPixel />
          </Suspense>
          <details className="group border-b border-line">
            <summary data-analitik="Aturan yang selalu aktif" className="t-lb flex min-h-20 cursor-pointer list-none items-center justify-between gap-4 select-none [&::-webkit-details-marker]:hidden">
              Selalu aktif
              <ChevronDown className="size-5 shrink-0 text-faint transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="t-in text-muted">Penjaga anti-halu yang ditanam di sistem, tidak bisa dimatikan siapa pun.</p>
            <ul className="t-ik mt-3 max-w-2xl list-disc space-y-2 pb-5 pl-4 text-muted">
              {ATURAN_TETAP.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </details>
        </div>
      </div>
    </>
  );
}
