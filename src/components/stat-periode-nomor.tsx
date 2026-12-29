"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarRange, JamIsi, Loader2, RobotIsi, TrendingDown, TrendingUp, UserIsi } from "@/components/ikon";
import { angkaNomorCustomAction } from "@/app/actions";
import { type Bahasa, pembuatT } from "@/lib/bahasa";
import { angka } from "@/lib/format";
import { persen } from "@/lib/tren";
import {
  type AngkaPeriode,
  type PeriodeNomor,
  type PeriodeTetap,
  HARI_RIWAYAT_CHAT,
  LABEL_PERIODE,
  MAKS_HARI_CUSTOM,
  PERIODE_TETAP,
  bacaPeriodeNomor,
  geserHari,
  periksaCustom,
  tanggalSah,
  teksPembanding,
  teksRentang,
} from "@/lib/periode-nomor";
import { TUR_PERIODE } from "./isi-tur";
import { BatangHari, Cincin, KartuGrafik, KartuProspek } from "./kartu-grafik";
import { kelasButir, kelasSegmen } from "./pola";
import { useTurOpsional } from "./tur";

const MAKS_BATANG = 7;

/**
 * Deret harian menjadi paling banyak 7 batang: kelompok sama panjang dihitung dari hari terakhir (kelompok pertama yang
 * boleh lebih pendek). Sampai 7 hari labelnya nama hari, selebihnya tanggal awal kelompok (30/11).
 */
function batang(deret: AngkaPeriode["deret"], b: Bahasa): { l: string; v: number }[] {
  const ukuran = Math.max(1, Math.ceil(deret.length / MAKS_BATANG));
  const fmt = new Intl.DateTimeFormat(b === "en" ? "en-US" : "id-ID", { timeZone: "UTC", ...(ukuran === 1 ? { weekday: "short" } : { day: "numeric", month: "numeric" }) });
  const hasil: { l: string; v: number }[] = [];
  for (let akhir = deret.length; akhir > 0; akhir -= ukuran) {
    const isi = deret.slice(Math.max(0, akhir - ukuran), akhir);
    hasil.unshift({ l: fmt.format(new Date(`${isi[0].tanggal}T00:00:00Z`)).replace(".", ""), v: isi.reduce((n, x) => n + x.masuk, 0) });
  }
  return hasil;
}

/**
 * Kartu statistik detail nomor dengan pemilih periode. Kelima periode tetap sudah dikirim server dalam satu tampilan,
 * jadi berpindah periode hanya mengganti URL (?periode=, history API yang terhubung ke router Next) tanpa permintaan
 * ke server. "Custom" meminta angka rentang itu sekali lewat server action (dua query kecil).
 */
export function StatPeriodeNomor({
  numberId,
  b,
  hariIni,
  tetap,
  pelangganTotal,
  masukTotal,
  aiTotal,
  manusiaTotal,
}: {
  numberId: number;
  b: Bahasa;
  hariIni: string;
  tetap: Record<PeriodeTetap, AngkaPeriode>;
  pelangganTotal: number;
  masukTotal: number;
  aiTotal: number;
  manusiaTotal: number;
}) {
  const t = useMemo(() => pembuatT(b), [b]);
  const sp = useSearchParams();
  const periode = bacaPeriodeNomor(sp.get("periode"));
  const urlDari = sp.get("dari");
  const urlSampai = sp.get("sampai");
  const [custom, setCustom] = useState<AngkaPeriode | null>(null);
  const [dari, setDari] = useState(tanggalSah(urlDari) ? urlDari : geserHari(hariIni, -13));
  const [sampai, setSampai] = useState(tanggalSah(urlSampai) ? urlSampai : hariIni);
  const [galat, setGalat] = useState<string | null>(null);
  const [tunggu, mulai] = useTransition();
  const dimuat = useRef(false);
  const tur = useTurOpsional();
  const turDiminta = sp.get("tur") === "periode";

  // Datang dari pengumuman "Fitur baru" (?tur=periode): putar panduannya, lalu buang parameternya.
  useEffect(() => {
    if (!turDiminta || !tur) return;
    const id = setTimeout(() => {
      tur.mulai("periode", TUR_PERIODE(t));
      const u = new URL(location.href);
      u.searchParams.delete("tur");
      history.replaceState(history.state, "", u);
    }, 900);
    return () => clearTimeout(id);
  }, [turDiminta, tur, t]);

  const gantiUrl = (p: PeriodeNomor, r?: { dari: string; sampai: string }) => {
    const u = new URL(window.location.href);
    if (p === "hari") u.searchParams.delete("periode");
    else u.searchParams.set("periode", p);
    if (r) {
      u.searchParams.set("dari", r.dari);
      u.searchParams.set("sampai", r.sampai);
    } else {
      u.searchParams.delete("dari");
      u.searchParams.delete("sampai");
    }
    window.history.replaceState(null, "", u.pathname + u.search + u.hash);
  };

  const terapkan = (d: string, s: string) => {
    const cek = periksaCustom(d, s, hariIni, b);
    if (cek) {
      setGalat(cek);
      return;
    }
    setGalat(null);
    mulai(async () => {
      const h = await angkaNomorCustomAction(numberId, d, s);
      if (h.ok && h.angka) {
        setCustom(h.angka);
        gantiUrl("custom", { dari: d, sampai: s });
      } else setGalat(h.pesan ?? t("Gagal memuat angka.", "Couldn't load the numbers."));
    });
  };

  // Tautan berisi ?periode=custom&dari=&sampai= (dibagikan / dimuat ulang): ambil angkanya sekali saat tampil.
  useEffect(() => {
    if (dimuat.current || periode !== "custom" || !tanggalSah(urlDari) || !tanggalSah(urlSampai)) return;
    dimuat.current = true;
    terapkan(urlDari, urlSampai);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const a: AngkaPeriode | null = periode === "custom" ? custom : tetap[periode];
  // Custom: rentangnya sudah tertulis di samping pemilih, judul kartu cukup "Pesan masuk".
  const label = periode === "custom" ? "" : LABEL_PERIODE[periode][b].toLowerCase();
  const ekor = (id: string, en: string) => (label ? t(`${id} ${label}`, `${en} · ${label}`) : t(id, en));
  const chat = a?.chat ?? null;
  const totalChat = chat ? chat.ai + chat.admin + chat.belum : 0;
  const dijawab = chat ? chat.ai + chat.admin : 0;
  const beda = a ? a.masuk - a.masukLalu : 0;
  const pembanding = a ? teksPembanding(periode, a, b) : "";
  const prospek = a?.prospek ?? { hot: 0, warm: 0, cold: 0 };
  const orang = prospek.hot + prospek.warm + prospek.cold + (a?.beli ?? 0);
  const belumPilih = t("Pilih rentang tanggal lalu Terapkan.", "Pick a date range, then Apply.");
  const histori = t(`Histori chat hanya disimpan ${HARI_RIWAYAT_CHAT} hari terakhir.`, `Chat history is kept for the last ${HARI_RIWAYAT_CHAT} days only.`);

  return (
    <section aria-label={t("Statistik nomor ini", "Stats for this number")} className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label={t("Periode statistik", "Stats period")} className="min-w-0">
          <ul data-tur="periode-nomor" className={kelasSegmen}>
            {[...PERIODE_TETAP, "custom" as const].map((p) => {
              const ya = p === periode;
              return (
                <li key={p} className="flex shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (p === "custom") {
                        gantiUrl("custom", custom ? { dari: custom.dari, sampai: custom.sampai } : undefined);
                        return;
                      }
                      gantiUrl(p);
                    }}
                    aria-pressed={ya}
                    data-analitik={`Periode nomor: ${LABEL_PERIODE[p].id}`}
                    className={kelasButir(ya)}
                  >
                    {p === "custom" && <CalendarRange className="size-4" aria-hidden />}
                    {LABEL_PERIODE[p][b]}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
        {a && <p className="t-ik shrink-0 text-muted tabular-nums">{teksRentang(a, b)}</p>}
      </div>

      {periode === "custom" && (
        <form
          className="flex flex-wrap items-end gap-3 border-b border-line pb-4"
          onSubmit={(e) => {
            e.preventDefault();
            terapkan(dari, sampai);
          }}
        >
          <label className="flex flex-col max-sm:min-w-0 max-sm:flex-1">
            <span className="label">{t("Dari", "From")}</span>
            <input type="date" value={dari} max={sampai || hariIni} onChange={(e) => setDari(e.target.value)} className="field" required />
          </label>
          <label className="flex flex-col max-sm:min-w-0 max-sm:flex-1">
            <span className="label">{t("Sampai", "To")}</span>
            <input type="date" value={sampai} min={dari} max={hariIni} onChange={(e) => setSampai(e.target.value)} className="field" required />
          </label>
          <button type="submit" disabled={tunggu} className="btn btn-primary">
            {tunggu ? <Loader2 className="animate-spin" aria-hidden /> : t("Terapkan", "Apply")}
          </button>
          <p className="t-ik w-full text-muted sm:w-auto sm:flex-1 sm:self-center">
            {galat ? <span className="text-danger">{galat}</span> : t(`Paling panjang ${MAKS_HARI_CUSTOM} hari.`, `Up to ${MAKS_HARI_CUSTOM} days.`)}
          </p>
        </form>
      )}

      <div data-tur="stat-periode" className={`grid gap-4 transition-opacity md:grid-cols-2 xl:grid-cols-3 ${tunggu ? "opacity-60" : ""}`}>
        <KartuGrafik
          judul={ekor("Pesan masuk", "Messages in")}
          nilai={a ? angka(a.masuk, b) : "–"}
          ket={a ? undefined : belumPilih}
          kanan={
            a &&
            beda !== 0 && (
              <span title={t(`dibanding ${pembanding}`, `vs ${pembanding}`)} className={`t-lm inline-flex items-center gap-1 rounded-lg py-1 pr-2 pl-1.5 whitespace-nowrap ${beda > 0 ? "bg-accent-soft text-accent-hover" : "bg-subtle text-muted"}`}>
                {beda > 0 ? <TrendingUp className="size-4" aria-hidden /> : <TrendingDown className="size-4" aria-hidden />}
                {beda > 0 ? "+" : "−"}
                {angka(Math.abs(beda), b)} {periode === "hari" ? t("dari kemarin", "vs yesterday") : t("dari sebelumnya", "vs before")}
                <span className="sr-only"> {t(`dibanding ${pembanding}`, `vs ${pembanding}`)}</span>
              </span>
            )
          }
        >
          {a && <BatangHari b={b} label={t("Pesan masuk per hari", "Messages in per day")} data={batang(a.deret, b)} />}
        </KartuGrafik>
        <KartuGrafik
          latar="hijau"
          judul={ekor("Chat dijawab", "Chats answered")}
          nilai={a && chat ? angka(dijawab, b) : "–"}
          warnaNilai="text-accent-hover"
          ket={!a ? undefined : !chat ? histori : totalChat === 0 ? t("Belum ada chat pelanggan", "No customer chats yet") : t(`dari ${angka(totalChat)} chat pelanggan`, `of ${angka(totalChat, b)} customer chats`)}
          kanan={chat && <Cincin persen={persen(dijawab, totalChat)} label={t("Persentase chat pelanggan yang sudah dijawab", "Share of customer chats answered")} />}
        >
          {chat && totalChat > 0 ? (
            <p className="t-ik flex flex-wrap items-center gap-x-5 gap-y-1 pt-3 text-muted">
              <span className="flex items-center gap-2" title={t("Dijawab AI", "Answered by AI")}>
                <RobotIsi className="size-[18px] text-accent" aria-hidden /> <b className="t-ln text-fg">{angka(chat.ai, b)}</b> {t("oleh AI", "by the AI")}
              </span>
              <span className="flex items-center gap-2" title={t("Hanya dijawab manusia dari HP", "Answered only by a person from the phone")}>
                <UserIsi className="size-[18px] text-kunyit-tua" aria-hidden /> <b className="t-ln text-fg">{angka(chat.admin, b)}</b> {t("oleh Anda", "by you")}
              </span>
              <span className="flex items-center gap-2" title={t("Belum dijawab AI maupun Anda di periode ini", "Not answered by the AI or you in this period")}>
                <JamIsi className={`size-[18px] ${chat.belum - chat.disaring > 0 ? "text-danger" : "text-faint"}`} aria-hidden /> <b className="t-ln text-fg">{angka(chat.belum, b)}</b> {t("belum", "unanswered")}
                {chat.belum > 0 && chat.disaring > 0 && t(` (${angka(chat.disaring)} spam/disaring)`, ` (${angka(chat.disaring, b)} spam/filtered)`)}
              </span>
            </p>
          ) : (
            a && !chat && <p className="t-ik text-muted">{t(`AI mengirim ${angka(a.dibalas)} balasan di periode ini.`, `The AI sent ${angka(a.dibalas, b)} replies in this period.`)}</p>
          )}
        </KartuGrafik>
        <KartuProspek
          b={b}
          className="md:max-xl:col-span-2"
          hot={prospek.hot}
          warm={prospek.warm}
          cold={prospek.cold}
          beli={a?.beli ?? 0}
          ket={!a ? t("Belum dipilih", "Not picked yet") : label ? t(`${angka(orang)} orang ${label}`, `${angka(orang, b)} ${orang === 1 ? "person" : "people"} · ${label}`) : t(`${angka(orang)} orang`, `${angka(orang, b)} ${orang === 1 ? "person" : "people"}`)}
        />
      </div>

      <p className="t-ik text-muted">
        {a && a.pelanggan === null
          ? `${histori} `
          : a
            ? t(`${angka(a.pelanggan ?? 0)} pelanggan chat di periode ini. `, `${angka(a.pelanggan ?? 0, b)} ${a.pelanggan === 1 ? "customer" : "customers"} chatted in this period. `)
            : ""}
        {t(
          `Sepanjang waktu ada ${angka(pelangganTotal)} pelanggan dan ${angka(masukTotal)} pesan masuk, dijawab ${angka(aiTotal)} kali oleh AI dan ${angka(manusiaTotal)} kali oleh Anda. Status prospek dinilai AI dari isi chat.`,
          `All time: ${angka(pelangganTotal, b)} customers and ${angka(masukTotal, b)} incoming messages, with ${angka(aiTotal, b)} AI replies and ${angka(manusiaTotal, b)} replies from you. Prospect status is rated by AI from the chat.`,
        )}
      </p>
    </section>
  );
}
