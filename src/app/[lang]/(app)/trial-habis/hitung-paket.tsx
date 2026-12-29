"use client";

import { useState } from "react";
import { ArrowRight, Check } from "@/components/ikon";
import Link from "@/components/link";
import { useBahasa } from "@/components/bahasa";
import { JudulBagian } from "@/components/pola";
import { KalkulatorAdmin, type NilaiKalkulator, rekomendasi } from "@/components/banding-admin";
import { angka, uang } from "@/lib/format";

export interface PaketTawar {
  id: number;
  nama: string;
  harga: number;
  durasi_hari: number;
  kuota_balasan: number;
  kuota_nomor: number;
  deskripsi: string;
  unggulan: boolean;
}

/**
 * Kalkulator "kalau dibalas admin" (komponen bersama dengan landing) + pilihan paket. Paket yang cocok dengan jumlah chat
 * per hari disorot otomatis; tiap paket langsung ke halaman bayar (/langganan/bayar/[id]). Hitungan di klien.
 */
export function HitungPaket({ paket, chatAwal, kurs }: { paket: PaketTawar[]; chatAwal: number; kurs?: number }) {
  const { b, t } = useBahasa();
  const rp = (n: number) => uang(Math.round(n), b, kurs);
  // Bawaan sejujurnya: chat/hari dari data trial (dibulatkan ke 5) dan satu admin jam kerja; 24 jam bisa dipilih sendiri.
  const [nilai, setNilai] = useState<NilaiKalkulator>(() => ({ chat: Math.min(400, Math.max(5, Math.round((chatAwal || 30) / 5) * 5)), shift: 1, gaji: 4_000_000 }));
  const cocok = rekomendasi(paket, nilai.chat);

  return (
    <>
      <section>
        <JudulBagian
          judul={t("Kalau dibalas admin, biayanya segini", "If an admin replied, this is what it costs")}
          teks={t("Kerjaan AI tadi sama dengan kerjaan admin CS WhatsApp. Bedanya, AI tidak pernah tidur, libur, atau resign.", "What the AI just did is a WhatsApp CS admin's job. The difference: AI never sleeps, takes leave, or quits.")}
        />
        <KalkulatorAdmin
          paket={paket}
          nilai={nilai}
          ubah={setNilai}
          kurs={kurs}
          dasbor
          catatanChat={
            chatAwal > 0
              ? t(`Selama free trial, rata-rata ${angka(chatAwal, b)} pesan masuk per hari ke WhatsApp Anda.`, `During your free trial, about ${angka(chatAwal, b)} messages a day came into your WhatsApp.`)
              : undefined
          }
        />
      </section>

      <section id="paket" className="scroll-mt-24">
        <JudulBagian
          judul={t("Nyalakan AI lagi sekarang", "Turn the AI back on now")}
          teks={t("Pilih paket. Kuota balasan langsung bertambah setelah pembayaran lunas, nomor WhatsApp tetap tersambung.", "Pick a plan. Your reply quota is topped up as soon as payment clears, and your WhatsApp number stays connected.")}
        />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {paket.map((p) => {
            const pas = cocok?.id === p.id;
            const perHari = p.harga / p.durasi_hari;
            const chatHari = Math.round(p.kuota_balasan / p.durasi_hari);
            return (
              <div key={p.id} className={`flex flex-col rounded-[20px] ${pas ? "bg-accent-soft px-[22px] py-5" : "border-[1.5px] border-line bg-surface px-[20.5px] py-[18.5px]"}`}>
                <h3 className="t-g">{p.nama}</h3>
                {(pas || p.unggulan) && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {pas && <span className="t-lm inline-flex h-7 items-center rounded-lg bg-surface px-2.5 text-accent-hover">{t("Cocok untuk Anda", "Best fit for you")}</span>}
                    {p.unggulan && <span className="t-lm inline-flex h-7 items-center rounded-lg bg-kunyit-soft px-2.5 text-kunyit-tua">{t("Paling banyak dipilih", "Most popular")}</span>}
                  </div>
                )}
                {p.deskripsi && <p className="t-ik mt-2 text-muted">{p.deskripsi}</p>}
                <p className="t-ab mt-4 whitespace-nowrap tabular-nums">{rp(p.harga)}</p>
                <p className="t-ik mt-1 text-muted">/ {p.durasi_hari} {t("hari", "days")}</p>
                <p className="t-lk mt-1 text-accent tabular-nums">
                  ± {rp(perHari)} / {t("hari", "day")}
                </p>
                <ul className="t-ik mt-4 flex-1 space-y-2">
                  {[
                    t(`${angka(p.kuota_nomor, b)} nomor WhatsApp`, `${angka(p.kuota_nomor, b)} WhatsApp number${p.kuota_nomor > 1 ? "s" : ""}`),
                    t(`${angka(p.kuota_balasan, b)} balasan AI (± ${angka(chatHari, b)} chat/hari)`, `${angka(p.kuota_balasan, b)} AI replies (± ${angka(chatHari, b)} chats/day)`),
                    t("Kirim katalog & foto produk otomatis", "Sends product catalog & photos automatically"),
                    t("Belajar dari cara Anda membalas", "Learns from how you reply"),
                  ].map((x) => (
                    <li key={x} className="flex gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                      <span>{x}</span>
                    </li>
                  ))}
                </ul>
                <Link href={`/langganan/bayar/${p.id}`} className={`btn mt-5 w-full ${pas ? "btn-primary" : "btn-ghost"}`}>
                  {t(`Pilih ${p.nama}`, `Choose ${p.nama}`)} <ArrowRight aria-hidden />
                </Link>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
