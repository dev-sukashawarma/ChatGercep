"use client";

import { useState } from "react";
import { ArrowRight, MessageCircleMore, WhatsAppIsi } from "@/components/ikon";
import Link from "@/components/link";
import type { T } from "@/lib/bahasa";
import { formatNomor } from "@/lib/format";
import type { Menunggu } from "@/lib/menunggu";
import { useBahasa } from "./bahasa";
import { Avatar } from "./pola";

const AWAL = 4;

/** Sudah berapa lama pelanggan menunggu: "14 menit", "3 jam", "2 hari". */
function lamanya(sejak: number, t: T): string {
  const menit = Math.max(1, Math.floor((Date.now() / 1000 - sejak) / 60));
  if (menit < 60) return t(`${menit} menit`, `${menit} min`);
  const jam = Math.floor(menit / 60);
  if (jam < 24) return t(`${jam} jam`, `${jam} hr`);
  const hari = Math.floor(jam / 24);
  return t(`${hari} hari`, `${hari} ${hari === 1 ? "day" : "days"}`);
}

/** Chat yang pesan terakhirnya dari pelanggan dan belum dijawab siapa pun: pekerjaan utama pemilik di Beranda. */
export function DaftarMenunggu({ daftar }: { daftar: Menunggu[] }) {
  const { t } = useBahasa();
  const [semua, setSemua] = useState(false);
  const tampil = semua ? daftar : daftar.slice(0, AWAL);
  return (
    <section aria-labelledby="judul-menunggu" data-tur="menunggu" className="kartu-bagian">
      <div className="flex items-center pb-3">
        <h2 id="judul-menunggu" className="t-k flex-1">
          {t("Menunggu jawaban Anda", "Waiting for your reply")}
        </h2>
        {daftar.length > AWAL && (
          <button type="button" onClick={() => setSemua(!semua)} aria-expanded={semua} className="t-lk inline-flex items-center gap-1.5 text-accent hover:underline">
            {semua ? t("Ringkas", "Show less") : <><span className="max-sm:hidden">{t(`Lihat semua ${daftar.length}`, `See all ${daftar.length}`)}</span><span className="sm:hidden">{t(`Semua ${daftar.length}`, `All ${daftar.length}`)}</span></>} <ArrowRight className={`size-4 transition-transform ${semua ? "-rotate-90" : ""}`} aria-hidden />
          </button>
        )}
      </div>
      {daftar.length === 0 ? (
        <p className="kosong t-in text-muted">{t("Semua chat sudah terjawab. Tidak ada yang perlu Anda lakukan.", "Every chat has been answered. Nothing for you to do.")}</p>
      ) : (
        <ul data-analitik-privat className="-mb-3">
          {tampil.map((c) => {
            const nama = c.nama || (c.telepon ? formatNomor(c.telepon) : t("Tanpa nama", "No name"));
            return (
              <li key={c.id} className="flex h-20 items-center gap-3 border-b border-line sm:gap-4">
                <Link href={`/nomor/${c.number_id}#percakapan`} data-analitik="Beranda: buka chat menunggu" className="group flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                  <Avatar nama={nama} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="t-lb truncate group-hover:underline">{nama}</span>
                    <span className="t-in truncate text-muted">{c.cuplikan}</span>
                  </span>
                  <time dateTime={new Date(c.terakhir_pada * 1000).toISOString()} className="t-ik shrink-0 text-muted" suppressHydrationWarning>
                    {lamanya(c.terakhir_pada, t)}
                  </time>
                </Link>
                {c.telepon ? (
                  <a href={`https://wa.me/${c.telepon}`} target="_blank" rel="noopener noreferrer" aria-label={t(`Balas ${nama} di WhatsApp`, `Reply to ${nama} on WhatsApp`)} data-analitik="Beranda: balas di WhatsApp" className="btn btn-ghost shrink-0 max-sm:w-[46px] max-sm:px-0">
                    <WhatsAppIsi aria-hidden /> <span className="max-sm:hidden">{t("Balas", "Reply")}</span>
                  </a>
                ) : (
                  <Link href={`/nomor/${c.number_id}#percakapan`} aria-label={t(`Buka chat ${nama}`, `Open chat with ${nama}`)} className="btn btn-ghost shrink-0 max-sm:w-[46px] max-sm:px-0">
                    <MessageCircleMore aria-hidden /> <span className="max-sm:hidden">{t("Buka", "Open")}</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
