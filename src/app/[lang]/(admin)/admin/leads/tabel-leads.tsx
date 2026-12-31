"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { BintangIsi, ExternalLink, KirimIsi, Loader2, Store, WhatsAppIsi, X } from "@/components/ikon";
import { inisial } from "@/components/menu-sisi";
import { type HasilLeads, leadsUbahAction } from "@/app/actions-leads";
import { formatNomor, waktuSingkatWib } from "@/lib/format";
import { INFO_STATUS, type Lead, PERKIRAAN_BIAYA, TEMPLAT_LEADS, tautanMaps } from "@/lib/leads/def";
import type { Saringan } from "@/lib/leads/leads";
import { TombolChat } from "./chat-lead";
import { bayangKartu } from "./panel";

const WARNA = {
  netral: "bg-subtle text-muted",
  info: "bg-nila-soft text-nila",
  sukses: "bg-accent-soft text-accent-hover",
  waspada: "bg-kunyit-soft text-kunyit-tua",
  bahaya: "bg-danger-soft text-danger",
} as const;
const tombolBilah = "t-lk inline-flex h-[42px] items-center justify-center gap-2 rounded-xl px-3.5 transition-colors disabled:opacity-60 sm:px-4";
const angka = (n: number) => n.toLocaleString("id-ID");

/** Yang terjadi terakhir pada lead ini, di dasar kartunya. Lead baru tidak punya keterangan. */
function Keterangan({ l }: { l: Lead }) {
  if (l.daftar) return <p className="t-lk rounded-xl bg-accent-soft px-3 py-2 text-accent-hover">{l.bayar ? "Sudah bayar paket" : "Sudah mendaftar, belum bayar"}</p>;
  if (l.balasan)
    return (
      <p className="t-ik rounded-xl rounded-tl-[4px] bg-subtle px-3 py-2">
        <span className="line-clamp-2 break-words">&ldquo;{l.balasan}&rdquo;</span>
      </p>
    );
  if (l.galat) return <p className="t-ik break-words text-muted">{l.galat}</p>;
  if (l.kirimPada)
    return (
      <p className="t-ik text-muted">
        {l.ack === 4 ? "Dibaca" : l.ack === 3 ? "Sampai" : "Terkirim"}, {waktuSingkatWib(l.kirimPada)}
        {l.templat ? `. ${TEMPLAT_LEADS[l.templat].judul}` : ""}
      </p>
    );
  return null;
}

function KartuLead({ l, dipilih, boleh, ubah }: { l: Lead; dipilih: boolean; boleh: boolean; ubah: () => void }) {
  const info = INFO_STATUS[l.status];
  const Bungkus = boleh ? "label" : "div";
  return (
    <Bungkus
      className={`flex h-full flex-col gap-3.5 rounded-2xl bg-surface p-4 transition-shadow ${boleh ? "cursor-pointer" : ""} ${dipilih ? "shadow-[0_0_0_2px_var(--c-accent),0_6px_18px_rgba(74,46,24,0.08)]" : `${bayangKartu} ${boleh ? "hover:shadow-[0_0_0_1.5px_var(--c-line-strong),0_6px_18px_rgba(74,46,24,0.08)]" : ""}`}`}
    >
      <div className="flex items-start gap-3">
        <span aria-hidden className={`t-ln grid size-11 shrink-0 place-items-center rounded-xl transition-colors ${dipilih ? "bg-accent text-white" : boleh ? "bg-kunyit-soft text-kunyit-tua" : "bg-subtle text-muted"}`}>
          {inisial(l.nama)}
        </span>
        <div className="min-w-0 flex-1">
          <a href={tautanMaps(l.placeId, l.nama)} target="_blank" rel="noopener noreferrer" className="t-ln group inline-flex max-w-full items-center gap-1.5 hover:underline">
            <span className="truncate" title={l.nama}>
              {l.nama}
            </span>
            <ExternalLink className="size-3.5 shrink-0 text-faint group-hover:text-accent" aria-label="Buka di Google Maps" />
          </a>
          <p className="t-ik truncate text-muted">{[l.kategori, l.kota].filter(Boolean).join(", ")}</p>
        </div>
        {boleh && <input type="checkbox" aria-label={`Pilih ${l.nama}`} checked={dipilih} onChange={ubah} className="centang !size-[22px] !rounded-[7px]" />}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 tabular-nums sm:gap-2">
        <span className="t-lm inline-flex h-[30px] items-center gap-1.5 rounded-lg bg-accent-soft pr-2.5 pl-2 text-accent-hover">
          <WhatsAppIsi className="size-4 text-accent" aria-hidden /> {formatNomor(l.telepon)}
        </span>
        {l.rating !== null && (
          <span className="t-lm inline-flex h-[30px] items-center gap-1 rounded-lg bg-kunyit-soft pr-2.5 pl-2">
            <BintangIsi className="size-4 text-[#e5a41c]" aria-hidden /> {l.rating.toLocaleString("id-ID")}
            <span className="t-im text-muted max-sm:sr-only">
              ({angka(l.ulasan ?? 0)}
              <span className="sr-only"> ulasan</span>)
            </span>
          </span>
        )}
        <span className={`t-lm inline-flex h-7 items-center rounded-lg px-2.5 sm:ml-auto ${WARNA[info.nada]}`}>{info.label}</span>
      </div>
      <Keterangan l={l} />
      {l.kunjungTerakhir !== null && (
        <p className="t-ik text-muted">
          Buka landing page {angka(l.kunjungN)}x, terakhir {waktuSingkatWib(l.kunjungTerakhir)}
        </p>
      )}
      {l.kirimPada !== null && l.status !== "lewati" && <TombolChat id={l.id} nama={l.nama} className="mt-auto -mb-1 self-start" />}
    </Bungkus>
  );
}

export function TabelLeads({ daftar, saringan, baru, kosongSemua, kirimAktif }: { daftar: Lead[]; saringan: Saringan; baru: number; kosongSemua: boolean; kirimAktif: boolean }) {
  const [pilih, setPilih] = useState<ReadonlySet<number>>(new Set());
  const [hasil, setHasil] = useState<HasilLeads | null>(null);
  const [sibuk, mulai] = useTransition();
  const bisa = daftar.filter((l) => l.status === "baru" || l.status === "antre" || (l.status === "lewati" && !l.kirimPada));
  const terpilih = daftar.filter((l) => pilih.has(l.id));
  const ada = (s: Lead["status"]) => terpilih.some((l) => l.status === s);
  const akanAntre = terpilih.filter((l) => l.status === "baru").length;
  const ubah = (aksi: "antre" | "lewati" | "kembali", ids: number[] | null) =>
    mulai(async () => {
      const r = await leadsUbahAction(aksi, ids, saringan);
      setHasil(r);
      if (r.ok) setPilih(new Set());
    });

  if (!daftar.length)
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-surface px-5 py-10 text-center">
        <span aria-hidden className="grid size-12 place-items-center rounded-[14px] bg-kunyit-soft text-kunyit-tua">
          <Store className="size-6" />
        </span>
        <div>
          <p className="t-ln">{kosongSemua ? "Belum ada leads" : "Tidak ada yang cocok"}</p>
          <p className="t-ik mt-1 text-muted">{kosongSemua ? "Pilih jenis usaha dan kota di atas, lalu tekan Cari di Maps." : "Coba saringan atau kata pencarian lain."}</p>
        </div>
      </div>
    );
  const semua = bisa.length > 0 && bisa.every((l) => pilih.has(l.id));
  const banyak = saringan.status === "baru" || (saringan.status === "" && !saringan.cari && !saringan.cariId);
  return (
    <>
      <div className="mb-3 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <label className="t-lk flex min-h-9 cursor-pointer items-center gap-3">
          <input type="checkbox" checked={semua} disabled={!bisa.length} onChange={() => setPilih(semua ? new Set() : new Set(bisa.map((l) => l.id)))} className="centang !size-[22px] !rounded-[7px]" />
          Pilih semua di halaman ini
        </label>
        {banyak && baru > 0 && !terpilih.length && (
          <button type="button" disabled={sibuk} onClick={() => ubah("antre", null)} className="t-lk inline-flex min-h-9 items-center gap-2 text-accent hover:underline disabled:opacity-60">
            {sibuk && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Antrekan {baru > 500 ? "500 lead baru" : `semua ${angka(baru)} lead baru`} (±Rp{angka(Math.min(baru, 500) * PERKIRAAN_BIAYA)})
          </button>
        )}
      </div>
      <ul data-analitik-privat className="grid gap-3.5 @2xl:grid-cols-2">
        {daftar.map((l) => (
          <li key={l.id} className="min-w-0">
            <KartuLead
              l={l}
              dipilih={pilih.has(l.id)}
              boleh={bisa.includes(l)}
              ubah={() => {
                const b = new Set(pilih);
                if (!b.delete(l.id)) b.add(l.id);
                setPilih(b);
              }}
            />
          </li>
        ))}
      </ul>
      {/* Bilah tindakan menempel di dasar layar selama ada yang dipilih, jadi tidak perlu menggulir balik ke atas. */}
      {(terpilih.length > 0 || hasil?.pesan) && (
        <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-ink py-2.5 pr-2.5 pl-4 sm:gap-2.5 text-white shadow-pop sm:pl-5 lg:bottom-4">
          {terpilih.length > 0 ? (
            <>
              <p role="status" className="t-ln mr-auto flex min-h-[42px] flex-col justify-center tabular-nums sm:flex-row sm:items-center sm:gap-2">
                <span>{terpilih.length} dipilih</span>
                {akanAntre > 0 && <span className="t-im text-ink-muted sm:text-sm">±Rp{angka(akanAntre * PERKIRAAN_BIAYA)}</span>}
                {sibuk && <Loader2 className="size-4 animate-spin" aria-hidden />}
              </p>
              {(ada("antre") || ada("lewati")) && (
                <button type="button" disabled={sibuk} onClick={() => ubah("kembali", [...pilih])} className={`${tombolBilah} bg-ink-raised hover:bg-accent-hover`}>
                  Kembalikan ke Baru
                </button>
              )}
              {(ada("baru") || ada("antre")) && (
                <button type="button" disabled={sibuk} onClick={() => ubah("lewati", [...pilih])} className={`${tombolBilah} bg-ink-raised hover:bg-accent-hover`}>
                  Lewati
                </button>
              )}
              {ada("baru") && (
                <button type="button" disabled={sibuk} onClick={() => ubah("antre", [...pilih])} className={`${tombolBilah} bg-kunyit text-fg hover:bg-[#ffd36b]`}>
                  <KirimIsi className="size-4 max-sm:hidden" aria-hidden /> Masukkan antrean
                </button>
              )}
            </>
          ) : (
            <>
              <p role="status" className={`t-ik min-w-0 flex-1 py-2 ${hasil?.ok ? "" : "text-ink-alarm"}`}>
                {hasil?.pesan}
                {hasil?.ok && !kirimAktif && hasil.pesan?.includes("antrean") && (
                  <>
                    {" "}
                    <Link href="/admin/leads/kirim" className="t-lk text-kunyit underline underline-offset-2">
                      Pengiriman masih mati, nyalakan di sini
                    </Link>
                  </>
                )}
              </p>
              <button type="button" aria-label="Tutup" onClick={() => setHasil(null)} className="grid size-[42px] shrink-0 place-items-center rounded-xl text-ink-muted hover:bg-ink-raised hover:text-white">
                <X className="size-4" aria-hidden />
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
