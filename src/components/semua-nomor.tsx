"use client";

import { ArrowRight, WifiOff } from "@/components/ikon";
import { angka } from "@/lib/format";
import { useBahasa, useRouterBahasa } from "./bahasa";
import { ingatNomor } from "./bagian-nomor";
import { kelasBaris } from "./pola";
import { SaklarAi } from "./saklar-ai";
import { teksStatus, warnaStatus, warnaTitik } from "./status-sesi";
import { useSesiNomor, useWaStatus } from "./wa-status";

export interface RingkasNomor {
  id: number;
  label: string;
  bot_aktif: boolean;
  adaKnowledge: boolean;
  /** Pesan masuk 7 hari terakhir, terlama dulu; yang terakhir = hari ini. */
  tren: number[];
  dibalas: number;
}

/**
 * Semua nomor WhatsApp di akun dalam satu daftar: tersambung atau tidak, ramainya sepekan, dan saklar AI masing-masing.
 * Hanya untuk akun dengan dua nomor atau lebih; angka di atasnya di Beranda selalu milik nomor yang sedang dipilih.
 */
export function SemuaNomor({ nomor, dipilih, adaKuota }: { nomor: RingkasNomor[]; dipilih: number; adaKuota: boolean }) {
  const { b, t } = useBahasa();
  const { data } = useWaStatus();
  const terhubung = data ? nomor.filter((n) => data.nomor[n.id]?.status === "WORKING").length : null;
  const masuk = nomor.reduce((a, n) => a + n.tren[n.tren.length - 1], 0);
  const dibalas = nomor.reduce((a, n) => a + n.dibalas, 0);
  const lengkap = terhubung === nomor.length;
  return (
    // Ruang kosong di bawah: saklar nomor terakhir bisa digulir melewati maskot di pojok kanan bawah.
    <section aria-labelledby="judul-semua-nomor" className="pb-24 lg:pb-32">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-3">
        <div className="min-w-0">
          <h2 id="judul-semua-nomor" className="t-g">
            {t("Semua nomor WhatsApp", "All WhatsApp numbers")}
          </h2>
          <p className="t-in mt-0.5 text-muted">
            {t(`Hari ini ${angka(masuk)} pesan masuk, ${angka(dibalas)} dibalas AI.`, `Today: ${angka(masuk, b)} ${masuk === 1 ? "message" : "messages"} in, ${angka(dibalas, b)} answered by the AI.`)}
          </p>
        </div>
        {terhubung !== null && (
          <span className={`t-lm inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 ${lengkap ? "bg-accent-soft text-accent-hover" : "bg-danger-soft text-danger"}`}>
            {!lengkap && <WifiOff className="size-4" aria-hidden />}
            {t(`${terhubung} dari ${nomor.length} terhubung`, `${terhubung} of ${nomor.length} connected`)}
          </span>
        )}
      </div>
      <ul className="border-t border-line">
        {nomor.map((n) => (
          <Baris key={n.id} n={n} dipilih={n.id === dipilih} adaKuota={adaKuota} />
        ))}
      </ul>
    </section>
  );
}

function Baris({ n, dipilih, adaKuota }: { n: RingkasNomor; dipilih: boolean; adaKuota: boolean }) {
  const { b, t } = useBahasa();
  const router = useRouterBahasa();
  const s = useSesiNomor(n.id)?.status;
  const maks = Math.max(1, ...n.tren);
  const kini = n.tren[n.tren.length - 1];
  return (
    <li className={`${kelasBaris} flex-wrap sm:flex-nowrap`}>
      <button
        type="button"
        data-analitik="Beranda: pilih nomor"
        aria-pressed={dipilih}
        onClick={() => {
          if (!dipilih) {
            ingatNomor(n.id);
            router.refresh();
          }
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        className="group min-w-0 flex-1 rounded-lg text-left max-sm:basis-full"
      >
        <span className="flex items-center gap-2">
          <span data-analitik-privat className="t-lb truncate group-hover:underline">
            {n.label}
          </span>
          {dipilih ? (
            <span className="t-lm shrink-0 rounded-lg bg-subtle px-2 py-0.5 text-muted">{t("Sedang dilihat", "Viewing")}</span>
          ) : (
            <ArrowRight className="size-4 shrink-0 text-faint" aria-hidden />
          )}
        </span>
        <span className={`t-ik mt-0.5 flex items-center gap-1.5 ${warnaStatus(s)}`}>
          <span aria-hidden className={`size-2 shrink-0 rounded-full ${warnaTitik(s)}`} />
          {teksStatus(s, t)}
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-3.5" title={t("Pesan masuk 7 hari terakhir", "Messages in, last 7 days")}>
        <span aria-hidden className="flex h-9 items-end gap-[3px]">
          {n.tren.map((v, i) => (
            <span key={i} className={`w-2 rounded-t-[3px] rounded-b-[1px] ${i === n.tren.length - 1 ? "bg-accent" : "bg-batang"}`} style={{ height: Math.max(3, (36 * v) / maks) }} />
          ))}
        </span>
        <span className="min-w-[120px]">
          <span className="t-ln block tabular-nums">{t(`${angka(kini)} masuk`, `${angka(kini, b)} in`)}</span>
          <span className="t-ik block text-muted tabular-nums">{t(`${angka(n.dibalas)} dibalas AI`, `${angka(n.dibalas, b)} by the AI`)}</span>
        </span>
      </div>
      <div className="shrink-0 max-sm:ml-auto sm:min-w-[168px]">
        <SaklarAi key={`${n.id}-${n.bot_aktif}`} id={n.id} aktif={n.bot_aktif} label={n.label} adaKnowledge={n.adaKnowledge} adaKuota={adaKuota} />
      </div>
    </li>
  );
}
