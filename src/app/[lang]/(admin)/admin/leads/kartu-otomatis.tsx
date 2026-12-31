"use client";

import { useState, useTransition } from "react";
import { BintangIsi, CircleAlert, ExternalLink, Loader2, MapPin, Store } from "@/components/ikon";
import { PilihOpsi } from "@/components/pilih-opsi";
import { type HasilLeads, leadsOtomatisAction } from "@/app/actions-leads";
import { INFO_STATUS, PERKIRAAN_BIAYA, PILIHAN_OTOMATIS, tanpaWebsite, tautanMaps } from "@/lib/leads/def";
import { TombolChat } from "./chat-lead";
import type { LeadHariIni, StatusOtomatis } from "@/lib/leads/otomatis";

const angka = (n: number) => n.toLocaleString("id-ID");
const jam = (n: number) => `${String(n).padStart(2, "0")}.00`;
const OPSI = PILIHAN_OTOMATIS.map((n) => ({ id: String(n), label: `${n} usaha per hari` }));
const NADA = { netral: "bg-subtle text-muted", info: "bg-nila-soft text-nila", sukses: "bg-accent-soft text-accent-hover", waspada: "bg-kunyit-soft text-kunyit-tua", bahaya: "bg-danger-soft text-danger" } as const;

/** Sakelar "cari & tawarkan otomatis" beserta usaha yang terpilih hari ini (lib/leads/otomatis.ts). */
export function KartuOtomatis({ setelan, hariIni, waktu, disapa, dibalas, rem, tahan, siap }: StatusOtomatis & { rem: string | null; tahan: string | null; siap: boolean }) {
  const [hasil, setHasil] = useState<HasilLeads | null>(null);
  const [sibuk, mulai] = useTransition();
  const nyala = setelan.otomatis;
  const simpan = (otomatis: boolean, jumlahOtomatis: number) => mulai(async () => setHasil(await leadsOtomatisAction({ otomatis, jumlahOtomatis })));
  const kosong = nyala ? Math.max(0, Math.min(3, setelan.jumlahOtomatis) - hariIni.length) : 0;
  return (
    <section aria-labelledby="leads-otomatis" className="@container min-w-0 rounded-[20px] border-[1.5px] border-line bg-surface p-4 sm:p-6">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2 id="leads-otomatis" className="t-k">
            Cari &amp; tawarkan otomatis
          </h2>
          <p className="t-ik mt-0.5 max-w-2xl text-muted">Tiap hari usaha yang paling cocok dipilih acak dari seluruh Indonesia, lalu ditawari lewat WhatsApp resmi. Yang membalas dilayani AI.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={nyala}
          aria-label="Cari dan tawarkan otomatis"
          disabled={sibuk || (!nyala && !siap)}
          onClick={() => simpan(!nyala, setelan.jumlahOtomatis)}
          className={`relative h-[34px] w-[60px] shrink-0 rounded-full transition-colors before:absolute before:-inset-2 disabled:opacity-60 ${nyala ? "bg-accent" : "bg-line-strong"}`}
        >
          <span className={`absolute top-1 left-1 size-[26px] rounded-full bg-white transition-transform ${nyala ? "translate-x-[26px]" : ""}`} />
        </button>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="w-full sm:w-[230px]">
          <PilihOpsi id="leads-jumlah-otomatis" label="Jumlah usaha per hari" nilai={String(setelan.jumlahOtomatis)} disabled={sibuk} onUbah={(v) => simpan(nyala, Number(v))} opsi={OPSI} />
        </div>
        <p className="t-ik text-muted tabular-nums">
          Mulai jam {jam(setelan.jamMulai)} WIB, sekitar <b className="t-lk text-fg">Rp{angka(setelan.jumlahOtomatis * PERKIRAAN_BIAYA)}</b> per hari dari saldo SendWia
          {disapa > 0 && `. Sejauh ini ${angka(disapa)} disapa, ${angka(dibalas)} membalas`}
        </p>
        {sibuk && <Loader2 className="size-4 animate-spin text-muted" aria-hidden />}
      </div>
      {rem && !nyala && (
        <p role="alert" className="t-ik mt-4 flex items-start gap-2 rounded-[14px] bg-danger-soft px-4 py-3 text-danger">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> Berhenti sendiri: {rem}. Cek isi pesannya sebelum menyalakan lagi.
        </p>
      )}
      {hasil?.pesan && (
        <p role="status" className={`t-ik mt-3 ${hasil.ok ? "text-accent-hover" : "text-danger"}`}>
          {hasil.pesan}
        </p>
      )}
      {(hariIni.length > 0 || kosong > 0) && (
        <>
          <h3 className="t-lm mt-5 mb-2.5 !font-[family-name:inherit] text-muted">Hari ini</h3>
          <ul data-analitik-privat className="grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-3">
            {hariIni.map((l) => (
              <Usaha key={l.id} l={l} />
            ))}
            {Array.from({ length: kosong }, (_, i) => (
              <li key={`kosong${i}`} className={`t-ik flex min-h-[104px] items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-line px-4 text-muted ${i ? "@max-xl:hidden" : ""}`}>
                <Store className="size-5 shrink-0 text-faint" aria-hidden /> {waktu === "jam" ? "Sedang dicarikan" : `${waktu === "sebelum" ? "Dipilih mulai" : "Lanjut besok"} jam ${jam(setelan.jamMulai)} WIB`}
              </li>
            ))}
          </ul>
          {nyala && tahan && hariIni.some((l) => l.status === "antre") && <p className="t-ik mt-3 text-kunyit-tua">Sedang menunggu: {tahan}.</p>}
        </>
      )}
    </section>
  );
}

function Usaha({ l }: { l: LeadHariIni }) {
  const info = INFO_STATUS[l.status];
  return (
    <li className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl bg-santan p-4">
      <div className="flex min-w-0 items-start gap-2">
        <div className="min-w-0 flex-1">
          <a href={tautanMaps(l.placeId, l.nama)} target="_blank" rel="noopener noreferrer" className="t-ln group flex max-w-full items-center gap-1.5 hover:underline">
            <span className="truncate" title={l.nama}>
              {l.nama}
            </span>
            <ExternalLink className="size-3.5 shrink-0 text-faint group-hover:text-accent" aria-label="Buka di Google Maps" />
          </a>
          <p className="t-ik truncate text-muted">{l.jenis}</p>
        </div>
        <span className={`t-lm inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 ${NADA[info.nada]}`}>{info.label}</span>
      </div>
      <p className="t-im flex flex-wrap items-center gap-x-3 gap-y-1 text-muted tabular-nums">
        <span className="inline-flex items-center gap-1">
          <MapPin className="size-3.5" aria-hidden /> {l.kota}
        </span>
        <span className="inline-flex items-center gap-1">
          <BintangIsi className="size-3.5 text-[#e5a41c]" aria-hidden /> {l.rating?.toLocaleString("id-ID")} ({angka(l.ulasan ?? 0)} ulasan)
        </span>
        {tanpaWebsite(l.website) && <span>Belum punya website</span>}
      </p>
      {l.status !== "antre" && l.status !== "mengirim" && <TombolChat id={l.id} nama={l.nama} className="-mt-1 -mb-1.5 self-start" />}
    </li>
  );
}
