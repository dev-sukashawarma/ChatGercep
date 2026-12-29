"use client";

import { CentangIsi, ChevronRight, Smartphone } from "@/components/ikon";
import { useBahasa } from "./bahasa";
import Link from "./link";
import { JudulBagian } from "./pola";
import { bukaTabNomor } from "./tab-nomor";
import { useSesiNomor } from "./wa-status";

/**
 * "Langkah memulai" di tab Koneksi: urutan yang perlu dilakukan supaya AI mulai membalas, dengan tanda selesai.
 * Status WhatsApp diambil langsung dari pemantau status yang sudah berjalan (tanpa permintaan tambahan).
 */
export function LangkahMulai({
  id,
  adaKnowledge,
  adaKuota = true,
  botAktif,
}: {
  id: number;
  adaKnowledge: boolean;
  adaKuota?: boolean;
  botAktif: boolean;
}) {
  const { t } = useBahasa();
  const sesi = useSesiNomor(id);
  const tersambung = sesi?.status === "WORKING";
  const siap = adaKnowledge && adaKuota;
  const langkah = [
    {
      judul: t("Sambungkan WhatsApp", "Connect WhatsApp"),
      teks: t("Pindai QR atau pakai kode dari HP.", "Scan the QR code or use a code from your phone."),
      selesai: tersambung,
      tab: "koneksi" as const,
      href: null as string | null,
    },
    {
      judul: t("Isi Informasi Usaha", "Add your Business Info"),
      teks: t("Produk, harga, jam buka, cara pesan.", "Products, prices, opening hours, how to order."),
      selesai: adaKnowledge,
      tab: "knowledge" as const,
      href: null as string | null,
    },
    {
      judul: t("Aktifkan paket langganan", "Activate subscription plan"),
      teks: t("Pilih paket agar kuota balasan AI aktif.", "Choose a plan to activate your AI reply quota."),
      selesai: adaKuota,
      tab: null,
      href: "/langganan",
    },
    {
      judul: t("Coba tanya AI", "Try the AI"),
      teks: t("Pastikan jawabannya sudah pas.", "Make sure the answers look right."),
      selesai: null,
      tab: "uji-bot" as const,
      href: null as string | null,
    },
    {
      judul: t("Balasan otomatis menyala", "Auto-reply active"),
      teks: siap
        ? t("Otomatis aktif. Bisa dimatikan lewat saklar Balasan AI di atas.", "Automatically on. Turn it off with the AI replies switch above.")
        : t("Otomatis menyala begitu Informasi Usaha & langganan aktif.", "Turns on automatically once Business Info & plan are active."),
      selesai: botAktif && siap,
      tab: null,
      href: null as string | null,
    },
  ];
  const beres = langkah.filter((l) => l.selesai).length;
  const wajib = langkah.filter((l) => l.selesai !== null).length;

  // Semua beres: cukup satu baris; uji coba tetap bisa dibuka dari sini.
  if (beres === wajib)
    return (
      <section className="flex min-h-20 flex-wrap items-center gap-x-4 gap-y-3 border-b border-line py-3">
        <CentangIsi className="size-6 shrink-0 text-accent" aria-hidden />
        <div className="min-w-[13rem] flex-1">
          <h2 className="t-lb">{t("Langkah memulai selesai", "Setup complete")}</h2>
          <p className="t-in text-muted">{t("Balasan otomatis menyala.", "Auto-reply is on.")}</p>
        </div>
        <button type="button" onClick={() => bukaTabNomor("uji-bot")} className="btn btn-ghost btn-kecil">
          {t("Coba tanya AI", "Try the AI")}
        </button>
      </section>
    );

  return (
    <section>
      <JudulBagian
        judul={t("Langkah memulai", "Getting started")}
        aksi={
          <span className="t-lk text-muted tabular-nums">
            {beres}/{wajib}
          </span>
        }
      />
      <ol>
        {langkah.map((l, i) => {
          const bisaKlik = (l.tab && l.tab !== "koneksi") || (l.href && !l.selesai);
          const isi = (
            <>
              {l.selesai ? <CentangIsi className="size-9 shrink-0 text-accent" aria-hidden /> : <span className="t-lk grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-muted">{i + 1}</span>}
              <span className="min-w-0 flex-1">
                <span className={`t-lb block ${l.selesai ? "text-muted" : ""}`}>{l.judul}</span>
                <span className="t-in block text-muted">{l.teks}</span>
              </span>
              {bisaKlik && <ChevronRight className="size-5 shrink-0 text-faint" aria-hidden />}
              {l.tab === "koneksi" && !l.selesai && <Smartphone className="size-5 shrink-0 text-faint" aria-hidden />}
            </>
          );
          const kelas = "flex min-h-20 w-full items-center gap-4 border-b border-line py-3 text-left";
          return (
            <li key={l.judul}>
              {l.tab && l.tab !== "koneksi" ? (
                <button type="button" onClick={() => bukaTabNomor(l.tab!)} className={`${kelas} transition-colors hover:bg-santan`}>
                  {isi}
                </button>
              ) : l.href && !l.selesai ? (
                <Link href={l.href} className={`${kelas} transition-colors hover:bg-santan`}>
                  {isi}
                </Link>
              ) : (
                <div className={kelas}>{isi}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Ikon tab Koneksi dengan titik status: hijau = tersambung, kuning = belum. */
export function IkonKoneksi({ id, children }: { id: number; children: React.ReactNode }) {
  const sesi = useSesiNomor(id);
  return (
    <span className="relative inline-flex">
      {children}
      {sesi && (
        <span
          aria-hidden
          className={`absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2 ring-canvas ${sesi.status === "WORKING" ? "bg-success" : sesi.status === "STARTING" ? "bg-line-strong" : "bg-warning"}`}
        />
      )}
    </span>
  );
}
