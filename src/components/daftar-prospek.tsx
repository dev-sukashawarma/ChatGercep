"use client";

import { useState } from "react";
import { Loader2 } from "@/components/ikon";
import { formatNomor } from "@/lib/format";
import type { ItemPercakapan } from "@/lib/percakapan";
import { bukaBagian } from "./bagian-nomor";
import { useBahasa } from "./bahasa";
import { LencanaMinat } from "./conversation-history";
import { Avatar, JudulBagian } from "./pola";

/** Calon pembeli yang paling dekat dengan membeli (panas & hangat, dinilai AI); menekannya membuka chatnya. */
export function DaftarProspek({ numberId, awal, adaLagiAwal }: { numberId: number; awal: ItemPercakapan[]; adaLagiAwal: boolean }) {
  const { t } = useBahasa();
  const [daftar, setDaftar] = useState(awal);
  const [adaLagi, setAdaLagi] = useState(adaLagiAwal);
  const [memuat, setMemuat] = useState(false);
  const lagi = async () => {
    const akhir = daftar[daftar.length - 1];
    if (!akhir) return;
    setMemuat(true);
    try {
      const r = await fetch(`/api/percakapan?${new URLSearchParams({ number_id: String(numberId), filter: "lead", sebelum_waktu: String(akhir.terakhir_pada), sebelum_id: String(akhir.id) })}`, { cache: "no-store" });
      if (!r.ok) return;
      const d = (await r.json()) as { daftar: ItemPercakapan[]; adaLagi: boolean };
      setDaftar((l) => [...l, ...d.daftar.filter((x) => !l.some((y) => y.id === x.id))]);
      setAdaLagi(d.adaLagi);
    } finally {
      setMemuat(false);
    }
  };
  return (
    <section>
      <JudulBagian judul={t("Yang serius mau beli", "Serious buyers")} className="pb-2" />
      {daftar.length === 0 ? (
        <p className="t-in border-y border-line py-7 text-muted">{t("Belum ada. Pelanggan yang menanyakan harga, stok, atau cara pesan akan muncul di sini.", "None yet. Customers who ask about price, stock, or how to order will show up here.")}</p>
      ) : (
        <ul data-analitik-privat>
          {daftar.map((p) => {
            const nama = p.nama ?? (p.telepon ? formatNomor(p.telepon) : t(`Pelanggan #${p.id}`, `Customer #${p.id}`));
            return (
              <li key={p.id}>
                <button
                  type="button"
                  data-analitik="Pelanggan: buka chat"
                  onClick={() => {
                    bukaBagian("percakapan");
                    window.dispatchEvent(new CustomEvent("chat:buka", { detail: p.id }));
                  }}
                  className="group flex h-20 w-full items-center gap-3 border-b border-line text-left sm:gap-4"
                >
                  <Avatar nama={nama} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="t-lb truncate group-hover:underline">{nama}</span>
                    <span className="t-in truncate text-muted">{p.cuplikan}</span>
                  </span>
                  <LencanaMinat minat={p.minat} t={t} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {adaLagi && (
        <button type="button" onClick={() => void lagi()} disabled={memuat} className="btn btn-ghost btn-kecil mt-4">
          {memuat && <Loader2 className="animate-spin" aria-hidden />}
          {t("Muat lagi", "Load more")}
        </button>
      )}
    </section>
  );
}
