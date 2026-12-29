"use client";

import { useState } from "react";
import { Bell, CheckCheck, Loader2 } from "@/components/ikon";
import { useBahasa } from "./bahasa";
import { ItemNotif, type NotifKlien, useBukaNotif } from "./notifikasi";
import { useWaStatus } from "./wa-status";

/** Isi halaman /notifikasi: daftar awal dari server, "Muat lagi" lewat keyset (?sebelum=id), tandai semua dibaca. */
export function DaftarNotifikasi({ awal, adaLagiAwal, kini }: { awal: NotifKlien[]; adaLagiAwal: boolean; kini: number }) {
  const { t } = useBahasa();
  const { muatUlang } = useWaStatus();
  const [daftar, setDaftar] = useState(awal);
  const [adaLagi, setAdaLagi] = useState(adaLagiAwal);
  const [memuat, setMemuat] = useState(false);
  const buka = useBukaNotif(() => muatUlang());
  const belum = daftar.filter((n) => !n.dibaca).length;

  const lagi = async () => {
    setMemuat(true);
    try {
      const r = await fetch(`/api/notifikasi?sebelum=${daftar[daftar.length - 1].id}`, { cache: "no-store" });
      if (r.ok) {
        const d = (await r.json()) as { daftar: NotifKlien[]; adaLagi: boolean };
        setDaftar((x) => [...x, ...d.daftar]);
        setAdaLagi(d.adaLagi);
      }
    } finally {
      setMemuat(false);
    }
  };
  const semuaDibaca = async () => {
    setDaftar((d) => d.map((n) => ({ ...n, dibaca: n.dibaca ?? kini })));
    await fetch("/api/notifikasi", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => {});
    muatUlang();
  };

  if (!daftar.length) {
    return (
      <div className="kosong">
        <Bell className="mx-auto size-7 text-faint" aria-hidden />
        <p className="t-lb mt-3">{t("Belum ada notifikasi", "No notifications yet")}</p>
        <p className="t-in mx-auto mt-1 max-w-sm text-muted">
          {t("Pembayaran, kuota AI, paket, bonus dari admin, afiliasi, dan nomor yang terputus akan muncul di sini.", "Payments, AI quota, plans, admin bonuses, affiliate activity, and disconnected numbers will show up here.")}
        </p>
      </div>
    );
  }
  return (
    <section className="kartu-bagian">
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <p className="t-ik text-muted">{belum > 0 ? t(`${belum} belum dibaca`, `${belum} unread`) : t("Semua sudah dibaca", "All caught up")}</p>
        {belum > 0 && (
          <button type="button" onClick={semuaDibaca} className="btn btn-ghost btn-kecil">
            <CheckCheck aria-hidden /> {t("Tandai semua dibaca", "Mark all as read")}
          </button>
        )}
      </div>
      <ul>
        {daftar.map((n) => (
          <li key={n.id} className="border-b border-line">
            <ItemNotif
              baris
              n={n}
              kini={kini}
              onBuka={(x) => {
                setDaftar((d) => d.map((y) => (y.id === x.id ? { ...y, dibaca: y.dibaca ?? kini } : y)));
                buka(x);
              }}
            />
          </li>
        ))}
      </ul>
      {adaLagi && (
        <div className="pt-4 text-center">
          <button type="button" onClick={lagi} disabled={memuat} className="btn btn-ghost">
            {memuat && <Loader2 className="animate-spin" aria-hidden />} {t("Muat lagi", "Load more")}
          </button>
        </div>
      )}
    </section>
  );
}
