"use client";

import { useBahasa } from "./bahasa";
import { TombolTambahNomor } from "./tambah-nomor";

/** Akun baru tanpa nomor: urutan kerjanya, dengan tombol hanya di langkah yang bisa dikerjakan sekarang. */
export function MulaiDariNol() {
  const { t } = useBahasa();
  const langkah = [
    [t("Sambungkan nomor WhatsApp", "Connect your WhatsApp number"), t("Pindai kode QR dari HP, seperti membuka WhatsApp Web. Nomor Anda tetap sama.", "Scan a QR code with your phone, just like WhatsApp Web. You keep your number.")],
    [t("Ajari AI soal usaha Anda", "Teach the AI about your business"), t("Tulis atau unggah produk, harga, jam buka, dan cara pesan.", "Write or upload your products, prices, opening hours, and how to order.")],
    [t("Pilih paket, AI mulai membalas", "Choose a plan and the AI starts replying"), t("Coba dulu tanya AI tanpa bayar sampai jawabannya pas.", "Try asking the AI for free until the answers are right.")],
  ];
  return (
    <div className="kartu-bagian">
    <ol data-tur="ringkasan" className="-my-2">
      {langkah.map(([judul, teks], i) => (
        <li key={judul} className="flex flex-wrap items-center gap-4 border-b border-line py-5">
          <span aria-hidden className={`t-k grid size-11 shrink-0 place-items-center rounded-full ${i === 0 ? "bg-accent text-white" : "bg-subtle text-muted"}`}>
            {i + 1}
          </span>
          <div className="min-w-0 flex-1 basis-56">
            <p className="t-lb">{judul}</p>
            <p className="t-in text-muted">{teks}</p>
          </div>
          {i === 0 && <TombolTambahNomor />}
        </li>
      ))}
    </ol>
    </div>
  );
}

