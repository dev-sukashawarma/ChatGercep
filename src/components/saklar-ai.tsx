"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setBotAktifAction } from "@/app/actions";
import { Bot, RobotIsi } from "@/components/ikon";
import Link from "@/components/link";
import { useBahasa } from "./bahasa";

/** Saklar besar "AI membalas" (komponen "Saklar" di FigCraft): satu-satunya yang bergambar robot. */
export function TuasAi({ aktif, onUbah, label, disabled }: { aktif: boolean; onUbah: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={aktif}
      aria-label={label}
      data-analitik="Saklar balasan otomatis"
      disabled={disabled}
      onClick={() => onUbah(!aktif)}
      className={`relative h-[34px] w-[60px] shrink-0 rounded-full transition-colors before:absolute before:-inset-1.5 before:content-[''] disabled:cursor-not-allowed disabled:opacity-60 ${aktif ? "bg-accent shadow-[inset_0_2px_0_#07523c]" : "bg-line-strong shadow-[inset_0_2px_0_#7a685b]"}`}
    >
      <span className={`absolute top-1 left-1 grid size-[26px] place-items-center rounded-full bg-white transition-transform duration-200 ${aktif ? "translate-x-[26px] text-accent" : "text-faint"}`}>
        {aktif ? <RobotIsi className="size-4" aria-hidden /> : <Bot className="size-4" aria-hidden />}
      </span>
    </button>
  );
}

/** Saklar balasan otomatis satu nomor. Belum bisa dinyalakan: alasannya langsung berupa tautan untuk membereskannya. */
export function SaklarAi({ id, aktif: awal, label, adaKnowledge = true, adaKuota = true }: { id: number; aktif: boolean; label: string; adaKnowledge?: boolean; adaKuota?: boolean }) {
  const { t } = useBahasa();
  const [aktif, setAktif] = useOptimistic(awal);
  const [galat, setGalat] = useState<string | null>(null);
  const [, mulai] = useTransition();
  const siap = adaKnowledge && adaKuota;
  const nyala = aktif && siap;
  return (
    <div data-analitik-privat data-tur="saklar-bot" className="flex flex-col gap-1 sm:items-end">
      <div className="flex items-center gap-3">
        <span className="t-ln">{nyala ? t("AI membalas", "AI is replying") : t("AI diam", "AI is off")}</span>
        <TuasAi
          aktif={nyala}
          disabled={!siap}
          label={t(`Balasan otomatis ${label}`, `Auto-reply for ${label}`)}
          onUbah={(v) =>
            mulai(async () => {
              setGalat(null);
              setAktif(v);
              const h = await setBotAktifAction(id, v);
              if (!h.ok) setGalat(h.pesan ?? null);
            })
          }
        />
      </div>
      {!siap && (
        <Link href={adaKnowledge ? "/langganan" : `/nomor/${id}#knowledge`} className="t-lk text-warning hover:underline">
          {adaKnowledge ? t("Pilih paket dulu", "Choose a plan first") : t("Isi Informasi Usaha dulu", "Add Business Info first")}
        </Link>
      )}
      {galat && (
        <p role="alert" className="t-ik max-w-64 text-danger sm:text-right">
          {galat}
        </p>
      )}
    </div>
  );
}
