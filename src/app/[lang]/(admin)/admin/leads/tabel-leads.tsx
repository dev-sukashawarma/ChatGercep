"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, Star } from "lucide-react";
import { type HasilLeads, leadsUbahAction } from "@/app/actions-leads";
import { formatNomor, waktuSingkatWib } from "@/lib/format";
import { INFO_STATUS, type Lead, TEMPLAT_LEADS, tautanMaps } from "@/lib/leads/def";
import type { Saringan } from "@/lib/leads/leads";

const WARNA = {
  netral: "bg-subtle text-muted",
  info: "bg-accent-soft text-accent",
  sukses: "bg-success-soft text-success",
  waspada: "bg-warning-soft text-warning",
  bahaya: "bg-danger-soft text-danger",
} as const;
const angka = (n: number) => n.toLocaleString("id-ID");

/** Keterangan di bawah status: apa yang terjadi terakhir pada lead ini. */
function Keterangan({ l }: { l: Lead }) {
  if (l.daftar) return <span className="font-semibold text-success">Sudah mendaftar ChatGerCep</span>;
  if (l.balasan) return <span className="line-clamp-2">&ldquo;{l.balasan}&rdquo;</span>;
  if (l.galat) return <span>{l.galat}</span>;
  if (l.kirimPada) return <span>{l.ack === 4 ? "Dibaca" : l.ack === 3 ? "Sampai" : "Terkirim"}, {waktuSingkatWib(l.kirimPada)}{l.templat ? `. ${TEMPLAT_LEADS[l.templat].judul}` : ""}</span>;
  return null;
}

export function TabelLeads({ daftar, saringan, baru, kosongSemua, kirimAktif }: { daftar: Lead[]; saringan: Saringan; baru: number; kosongSemua: boolean; kirimAktif: boolean }) {
  const [pilih, setPilih] = useState<ReadonlySet<number>>(new Set());
  const [hasil, setHasil] = useState<HasilLeads | null>(null);
  const [sibuk, mulai] = useTransition();
  const bisa = daftar.filter((l) => l.status === "baru" || l.status === "antre" || (l.status === "lewati" && !l.kirimPada));
  const terpilih = daftar.filter((l) => pilih.has(l.id));
  const ada = (s: Lead["status"]) => terpilih.some((l) => l.status === s);
  const ubah = (aksi: "antre" | "lewati" | "kembali", ids: number[] | null) =>
    mulai(async () => {
      const r = await leadsUbahAction(aksi, ids, saringan);
      setHasil(r);
      if (r.ok) setPilih(new Set());
    });

  if (!daftar.length)
    return (
      <p className="px-5 py-14 text-center text-[13.5px] text-muted">
        {kosongSemua ? "Belum ada leads. Pilih jenis usaha dan kota di atas, lalu tekan Cari di Maps." : "Tidak ada leads yang cocok dengan saringan ini."}
      </p>
    );
  const semua = bisa.length > 0 && bisa.every((l) => pilih.has(l.id));
  const banyak = saringan.status === "baru" || (saringan.status === "" && !saringan.cari && !saringan.cariId);
  return (
    <>
      <div className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-2.5 text-[13px] sm:px-5">
        <label className="flex min-h-9 cursor-pointer items-center gap-2.5 font-semibold">
          <input type="checkbox" checked={semua} disabled={!bisa.length} onChange={() => setPilih(semua ? new Set() : new Set(bisa.map((l) => l.id)))} className="size-4 accent-[var(--c-accent)]" />
          {terpilih.length ? `${terpilih.length} dipilih` : "Pilih semua di halaman ini"}
        </label>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {sibuk && <Loader2 className="size-4 animate-spin text-muted" aria-hidden />}
          {terpilih.length > 0 ? (
            <>
              {(ada("antre") || ada("lewati")) && (
                <button type="button" disabled={sibuk} onClick={() => ubah("kembali", [...pilih])} className="btn btn-ghost">
                  Kembalikan ke Baru
                </button>
              )}
              {(ada("baru") || ada("antre")) && (
                <button type="button" disabled={sibuk} onClick={() => ubah("lewati", [...pilih])} className="btn btn-ghost">
                  Lewati
                </button>
              )}
              {ada("baru") && (
                <button type="button" disabled={sibuk} onClick={() => ubah("antre", [...pilih])} className="btn btn-primary">
                  Masukkan antrean
                </button>
              )}
            </>
          ) : (
            banyak &&
            baru > 0 && (
              <button type="button" disabled={sibuk} onClick={() => ubah("antre", null)} className="btn btn-ghost border border-line">
                Antrekan {baru > 500 ? "500 lead baru" : `semua ${angka(baru)} lead baru`}
              </button>
            )
          )}
        </div>
        {hasil?.pesan && (
          <p role="status" className={`w-full text-[12.5px] ${hasil.ok ? "text-success" : "text-danger"}`}>
            {hasil.pesan}
            {hasil.ok && !kirimAktif && hasil.pesan.includes("antrean") && (
              <>
                {" "}
                <Link href="/admin/leads/kirim" className="font-semibold text-accent hover:underline">
                  Pengiriman masih mati, nyalakan di sini
                </Link>
              </>
            )}
          </p>
        )}
      </div>
      <ul data-analitik-privat className="divide-y divide-line">
        {daftar.map((l) => {
          const info = INFO_STATUS[l.status];
          const boleh = bisa.includes(l);
          return (
            <li key={l.id} className={`flex items-start gap-3 px-4 py-3.5 sm:px-5 ${pilih.has(l.id) ? "bg-accent-soft/40" : ""}`}>
              <input
                type="checkbox"
                aria-label={`Pilih ${l.nama}`}
                checked={pilih.has(l.id)}
                disabled={!boleh}
                onChange={() => {
                  const b = new Set(pilih);
                  if (!b.delete(l.id)) b.add(l.id);
                  setPilih(b);
                }}
                className="mt-1 size-4 shrink-0 accent-[var(--c-accent)] disabled:opacity-30"
              />
              <div className="grid min-w-0 flex-1 gap-x-6 gap-y-1.5 md:grid-cols-[minmax(0,1.5fr)_minmax(0,0.9fr)_minmax(0,1.2fr)]">
                <div className="min-w-0">
                  <a href={tautanMaps(l.placeId, l.nama)} target="_blank" rel="noopener noreferrer" className="group inline-flex max-w-full items-center gap-1.5 text-[14px] font-semibold hover:underline">
                    <span className="truncate">{l.nama}</span>
                    <ExternalLink className="size-3.5 shrink-0 text-faint group-hover:text-accent" aria-label="Buka di Google Maps" />
                  </a>
                  <p className="truncate text-[12.5px] text-muted">{[l.kategori, l.kota].filter(Boolean).join(", ")}</p>
                </div>
                <div className="text-[13px] tabular-nums">
                  <p>{formatNomor(l.telepon)}</p>
                  {l.rating !== null && (
                    <p className="flex items-center gap-1 text-[12.5px] text-muted">
                      <Star className="size-3.5 fill-warning text-warning" aria-hidden /> {l.rating.toLocaleString("id-ID")} ({angka(l.ulasan ?? 0)} ulasan)
                    </p>
                  )}
                </div>
                <div className="min-w-0 text-[12.5px] text-muted">
                  <span className={`inline-block rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${WARNA[info.nada]}`}>{info.label}</span>
                  <p className="mt-1 break-words empty:hidden">
                    <Keterangan l={l} />
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
