"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, KeyRound, Loader2 } from "@/components/ikon";
import { buatKunciLuarAction, cabutKunciLuarAction } from "@/app/actions-jalur";
import { waktuSingkatWib } from "@/lib/format";
import type { StatusKunciLuar } from "@/lib/konteks-luar";
import { useBahasa, useRouterBahasa } from "./bahasa";
import { TombolSalin } from "./tombol-salin";
import { JudulBagian } from "./pola";
import { Pesan, TombolKonfirmasi } from "./ui";

/**
 * Sambungan aplikasi pengirim template (/api/konteks-chat), fitur internal untuk akun yang diizinkan developer: aplikasi seperti LEADS mengirim template
 * pembuka dari nomor ini, lalu balasan orangnya dijawab AI di sini. Kuncinya tampil sekali saat dibuat.
 */
export function KartuPengirim({ numberId, awal, resmi, kini }: { numberId: number; awal: StatusKunciLuar | null; resmi: boolean; kini: number }) {
  const { b, t } = useBahasa();
  const router = useRouterBahasa();
  const [kunci, setKunci] = useState("");
  const [galat, setGalat] = useState("");
  const [yakin, setYakin] = useState(false);
  const [tunggu, mulai] = useTransition();
  const buat = () =>
    mulai(async () => {
      setGalat("");
      setYakin(false);
      const h = await buatKunciLuarAction(numberId);
      if (h.ok && h.kunci) {
        setKunci(h.kunci);
        router.refresh();
      } else setGalat(h.pesan ?? t("Kunci gagal dibuat.", "Could not create the key."));
    });

  return (
    <section>
      <JudulBagian
        judul={t("Sambungan aplikasi pengirim template", "Template sender app connection")}
        teks={t(
          "Fitur internal. Aplikasi seperti LEADS mengirim template pembuka dari nomor ini, lalu balasan orangnya dijawab AI di sini sesuai produk yang ditawarkan.",
          "Internal feature. An app such as LEADS sends the opening template from this number, and the AI here answers the replies based on the product that was offered.",
        )}
        aksi={
          <span className={`t-lm inline-flex h-7 items-center rounded-lg px-2.5 ${awal ? "bg-accent-soft text-accent-hover" : "bg-subtle text-muted"}`}>{awal ? t("Kunci aktif", "Key active") : t("Belum ada kunci", "No key yet")}</span>
        }
      />

      {resmi && (
        <p className="t-ik mt-3 text-kunyit-tua">
          {t("Hanya untuk nomor yang tersambung lewat QR; nomor ini memakai WhatsApp resmi.", "Only for numbers connected by QR; this number uses official WhatsApp.")}
        </p>
      )}

      {awal && (
        <dl className="t-ik grid gap-x-6 gap-y-2 border-y border-line py-4 sm:grid-cols-3">
          <div>
            <dt className="t-im text-muted">{t("Kunci", "Key")}</dt>
            <dd className="font-mono">{`cgk_${awal.awalan}_••••`}</dd>
          </div>
          <div>
            <dt className="t-im text-muted">{t("Dibuat", "Created")}</dt>
            <dd className="tabular-nums">{waktuSingkatWib(awal.dibuat, kini, b)}</dd>
          </div>
          <div>
            <dt className="t-im text-muted">{t("Terakhir dipakai", "Last used")}</dt>
            <dd className="tabular-nums">{awal.dipakai_pada ? waktuSingkatWib(awal.dipakai_pada, kini, b) : t("Belum pernah", "Never")}</dd>
          </div>
        </dl>
      )}

      {kunci && (
        <div className="t-ik mt-4 rounded-[14px] bg-kunyit-soft px-5 py-4">
          <p className="t-lk flex items-center gap-1.5 text-kunyit-tua">
            <AlertTriangle className="size-4 shrink-0" aria-hidden /> {t("Salin sekarang: kunci ini hanya tampil sekali.", "Copy it now: this key is shown only once.")}
          </p>
          <div className="mt-2 flex items-center gap-1.5">
            <code className="min-w-0 flex-1 rounded-lg bg-surface px-2.5 py-2 font-mono break-all select-all">{kunci}</code>
            <TombolSalin teks={kunci} label={t("Salin kunci sambungan", "Copy connection key")} className="size-9" />
          </div>
          <p className="mt-2 text-muted">{t("Tempel di aplikasi pengirim. Kunci hanya berlaku untuk nomor ini.", "Paste it into the sender app. The key only works for this number.")}</p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!awal ? (
          <button type="button" className="btn btn-primary" disabled={tunggu} onClick={buat}>
            {tunggu ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
            {t("Buat kunci", "Create key")}
          </button>
        ) : !yakin ? (
          <>
            <button type="button" className="btn btn-ghost" disabled={tunggu} onClick={() => setYakin(true)}>
              {tunggu ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
              {t("Ganti kunci", "Replace key")}
            </button>
            <TombolKonfirmasi
              label={t("Cabut", "Revoke")}
              tanya={t("Aplikasi pengirim langsung terputus. Lanjut?", "The sender app is disconnected right away. Continue?")}
              ya={t("Ya, cabut", "Yes, revoke")}
              aksi={async () => {
                const h = await cabutKunciLuarAction(numberId);
                if (h.ok) {
                  setKunci("");
                  router.refresh();
                }
                return h;
              }}
            />
          </>
        ) : (
          <>
            <span className="t-ik text-muted">{t("Kunci lama langsung mati. Lanjut?", "The old key stops working immediately. Continue?")}</span>
            <button type="button" className="btn btn-primary" disabled={tunggu} onClick={buat}>
              {t("Ya, ganti", "Yes, replace")}
            </button>
            <button type="button" className="btn btn-ghost" disabled={tunggu} onClick={() => setYakin(false)}>
              {t("Batal", "Cancel")}
            </button>
          </>
        )}
        <Pesan ok={false}>{galat}</Pesan>
      </div>
    </section>
  );
}
