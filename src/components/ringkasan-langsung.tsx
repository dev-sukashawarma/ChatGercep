"use client";

import type { ReactNode } from "react";
import { AlertTriangle } from "@/components/ikon";
import { angka, jamWib } from "@/lib/format";
import { useBahasa } from "./bahasa";
import { JudulBagian, Pemberitahuan } from "./pola";
import { useWaStatus } from "./wa-status";

/** Bagian Ringkasan yang hidup dari poller status bersama (tanpa permintaan tambahan). */

const NADA_LENCANA = { hijau: "bg-accent-soft text-accent-hover", kuning: "bg-kunyit-soft text-kunyit-tua", merah: "bg-danger-soft text-danger", abu: "bg-subtle text-muted" } as const;

function Lencana({ nada, children }: { nada: keyof typeof NADA_LENCANA; children: ReactNode }) {
  return <span className={`t-lm inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 ${NADA_LENCANA[nada]}`}>{children}</span>;
}

function Baris({ judul, keterangan, kanan }: { judul: string; keterangan: ReactNode; kanan?: ReactNode }) {
  return (
    <li className="flex min-h-[76px] items-center gap-4 border-b border-line py-3">
      <div className="min-w-0 flex-1">
        <p className="t-lb">{judul}</p>
        <p className="t-in text-muted [overflow-wrap:anywhere]">{keterangan}</p>
      </div>
      {kanan}
    </li>
  );
}

export function PanelSistem({ botAktif, total, dokumen, karakter }: { botAktif: number; total: number; dokumen: number; karakter: number }) {
  const { b, t } = useBahasa();
  const { data } = useWaStatus();
  return (
    <section aria-labelledby="judul-sistem" className="min-w-0">
      <JudulBagian id="judul-sistem" judul={t("Kesehatan sistem", "System health")} teks={t("Diperbarui otomatis selagi halaman terbuka.", "Updates automatically while this page is open.")} />
      <ul>
        <Baris
          judul={t("Asisten AI", "AI assistant")}
          keterangan={
            !data ? t("Memeriksa…", "Checking…") : data.ai ? t("Siap membalas pelanggan", "Ready to reply to customers") : t("Pesan pelanggan tidak akan terbalas", "Customer messages won't get a reply")
          }
          kanan={
            !data ? (
              <Lencana nada="abu">{t("Memeriksa", "Checking")}</Lencana>
            ) : data.ai ? (
              <Lencana nada="hijau">{t("Aktif", "Active")}</Lencana>
            ) : (
              <Lencana nada="merah">{t("Mati", "Down")}</Lencana>
            )
          }
        />
        <Baris
          judul={t("Balasan otomatis", "Auto-reply")}
          keterangan={total === 0 ? t("Belum ada nomor", "No numbers yet") : t(`Aktif di ${botAktif} dari ${total} nomor`, `On for ${botAktif} of ${total} ${total === 1 ? "number" : "numbers"}`)}
          kanan={<span className="t-ln tabular-nums">{total === 0 ? "—" : `${botAktif}/${total}`}</span>}
        />
        <Baris
          judul={t("Informasi Usaha", "Business Info")}
          keterangan={
            dokumen === 0
              ? t("Belum ada dokumen", "No documents yet")
              : t(`${angka(dokumen)} dokumen · ${angka(karakter)} karakter`, `${angka(dokumen, b)} ${dokumen === 1 ? "document" : "documents"} · ${angka(karakter, b)} characters`)
          }
        />
        <Baris
          judul={t("Galat terakhir AI", "Latest AI error")}
          keterangan={data?.galatAi ? `${jamWib(data.galatAi.at, b)} WIB · ${data.galatAi.pesan}` : t("Tidak ada dalam 24 jam terakhir", "None in the last 24 hours")}
          kanan={data?.galatAi ? <Lencana nada="kuning">{t("Ada", "Yes")}</Lencana> : null}
        />
      </ul>
    </section>
  );
}

/** Peringatan mencolok hanya saat AI benar-benar tidak terjangkau. */
export function PeringatanAi() {
  const { t } = useBahasa();
  const { data } = useWaStatus();
  if (!data || data.ai) return null;
  return (
    <div className="animate-masuk">
      <Pemberitahuan
        role="alert"
        jenis="merah"
        ikon={<AlertTriangle aria-hidden />}
        judul={t("AI sedang tidak terjangkau.", "The AI is currently unreachable.")}
        teks={t("Pesan pelanggan tidak akan terbalas sampai layanannya kembali.", "Customer messages won't get a reply until the service is back.")}
      />
    </div>
  );
}
