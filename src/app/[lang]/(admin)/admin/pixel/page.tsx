import { Suspense } from "react";
import type { Metadata } from "next";
import { ChevronDown } from "@/components/ikon";
import { KepalaHalaman } from "@/components/pola";
import { pengaturanMetaPixel } from "@/lib/meta-pixel";
import { MEREK } from "@/lib/merek";
import { requireStaf } from "@/lib/session";
import { FormMetaPixel } from "./form-pixel";

export const metadata: Metadata = { title: `Meta Pixel · Admin · ${MEREK}` };

const LANGKAH_PASANG = [
  {
    judul: "Buka Meta Events Manager",
    isi: "Masuk ke Pengelola Peristiwa (Events Manager) di akun Meta Business Suite Anda, lalu pilih sumber data (Dataset / Pixel).",
  },
  {
    judul: "Salin ID Pixel atau Kode Script",
    isi: "Anda bisa menyalin angka Dataset ID (15–16 digit) di tab Pengaturan, atau langsung salin kode HTML Meta Pixel.",
  },
  {
    judul: "Tempel & Simpan di Halaman Ini",
    isi: "Tempel di kolom samping lalu klik Simpan. Pelacakan PageView, Klik WA, Pendaftaran, Checkout, dan Pembelian langsung aktif tanpa perlu deploy ulang.",
  },
];

async function IsiMetaPixelAdmin() {
  await requireStaf();
  const awal = await pengaturanMetaPixel();
  return <FormMetaPixel awal={awal} />;
}

export default function HalamanAdminMetaPixel() {
  return (
    <>
      <KepalaHalaman judul="Meta Ads Pixel" teks="Lacak hasil iklan Facebook dan Instagram dari kunjungan sampai pembelian paket." />

      <div className="space-y-5">
        <Suspense fallback={<div aria-hidden className="h-[640px] animate-denyut rounded-[20px] bg-subtle/60" />}>
          <IsiMetaPixelAdmin />
        </Suspense>

        <div className="space-y-5">
          <details className="group border-y border-line">
            <summary data-analitik="Meta Pixel: cara memasang" className="t-lb flex min-h-20 cursor-pointer list-none items-center justify-between gap-4 select-none [&::-webkit-details-marker]:hidden">
              Cara memasang
              <ChevronDown className="size-5 shrink-0 text-faint transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ol className="max-w-2xl space-y-3 pb-5">
              {LANGKAH_PASANG.map((l, i) => (
                <li key={l.judul}>
                  <p className="t-ln">
                    {i + 1}. {l.judul}
                  </p>
                  <p className="t-ik text-muted">{l.isi}</p>
                </li>
              ))}
            </ol>
          </details>
          <details className="group border-b border-line">
            <summary data-analitik="Meta Pixel: keunggulan" className="t-lb flex min-h-20 cursor-pointer list-none items-center justify-between gap-4 select-none [&::-webkit-details-marker]:hidden">
              Keunggulan integrasi ini
              <ChevronDown className="size-5 shrink-0 text-faint transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="t-ik max-w-2xl space-y-3 pb-5 text-muted">
              <li>
                <strong className="t-lk text-fg">Anti Duplikasi Purchase:</strong> Setiap transaksi memiliki ID pesanan unik sehingga refresh halaman tidak menggandakan nilai konversi iklan.
              </li>
              <li>
                <strong className="t-lk text-fg">Deteksi Otomatis Klik WA:</strong> Semua tombol tes WhatsApp dan widget WA di halaman depan otomatis mengirim sinyal <code className="font-mono text-fg">Lead</code>.
              </li>
              <li>
                <strong className="t-lk text-fg">Dukungan Conversions API:</strong> Bila token CAPI diisi, pendaftaran dan pelunasan paket juga dikirim dari server dengan deduplikasi otomatis.
              </li>
            </ul>
          </details>
        </div>
      </div>
    </>
  );
}
