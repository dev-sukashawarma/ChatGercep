"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { ApiIsi, CheckCheck, ChevronDown, Loader2, MatahariIsi, Pencil, RefreshCw, Repeat, Square, WhatsAppIsi } from "@/components/ikon";
import {
  hentikanFollowupNomorAction,
  lepasRemFollowupNomorAction,
  simpanFollowupNomorAction,
  simpanPesanFollowupNomorAction,
  tulisUlangFollowupNomorAction,
} from "@/app/actions";
import { angka, formatNomor, waktuSingkatWib } from "@/lib/format";
import {
  BATAS_PESAN,
  BATAS_SETELAN_USAHA,
  type BarisUsaha,
  NAMA_TAHAP_USAHA,
  RITME_USAHA,
  type SetelanUsaha,
  type StatusUsaha,
} from "@/lib/followup-def";
import { PilihOpsi } from "./pilih-opsi";
import { useBahasa } from "./bahasa";
import { Cincin, KartuGrafik } from "./kartu-grafik";
import Link from "./link";
import { Avatar, JudulBagian, kelasButir, kelasSegmen } from "./pola";
import { Pesan, Saklar, SubmitButton } from "./ui";

type T = ReturnType<typeof useBahasa>["t"];

/**
 * Tab Follow-up di halaman nomor: saklar follow-up prospek & pengingat order ulang, jam kirim, batas harian, ritme,
 * status (rem, batas otomatis, kuota), dan daftar chat yang sedang/pernah di-follow-up dengan draf yang bisa diedit.
 * Aturan anti-blokir ada di src/lib/followup-usaha.ts.
 */
export function PanelFollowup({
  numberId,
  status,
  daftar,
  kini,
  urlMinta,
  urlSaklar,
}: {
  numberId: number;
  status: StatusUsaha;
  daftar: BarisUsaha[];
  kini: number;
  /** wa.me ke developer dengan pesan permintaan aktivasi yang sudah terisi. */
  urlMinta: string;
  /** Halaman saklar izin akun ini; hanya terisi bila yang membuka adalah developer. */
  urlSaklar: string | null;
}) {
  const { t, b } = useBahasa();
  const s = status.setelan;
  const nyala = s.aktif || s.ulangAktif;
  const kuotaHabis = status.sisaKuota !== null && status.sisaKuota <= 0;
  const keadaan = !status.boleh
    ? { label: t("Perlu langganan", "Needs a plan"), nada: "bg-subtle text-muted" }
    : !nyala
      ? { label: t("Mati", "Off"), nada: "bg-subtle text-muted" }
      : status.rem
        ? { label: t("Direm otomatis", "Auto-paused"), nada: "bg-danger-soft text-danger" }
        : kuotaHabis
          ? { label: t("Kuota AI habis", "AI quota used up"), nada: "bg-kunyit-soft text-kunyit-tua" }
          : !status.terhubung || status.tahan || status.sebabBatas === "baru"
            ? { label: t("Tertahan", "On hold"), nada: "bg-kunyit-soft text-kunyit-tua" }
            : { label: t("Berjalan", "Running"), nada: "bg-accent-soft text-accent-hover" };
  const sebab =
    status.tahan === "bahaya"
      ? t("Ditahan: WhatsApp memberi tanda pembatasan pada nomor ini", "Held: WhatsApp signalled a restriction on this number")
      : status.tahan === "stabil"
        ? t("Menunggu koneksi nomor stabil 1 jam sebelum mengirim", "Waiting for the connection to be stable for 1 hour")
        : status.sebabBatas === "baru"
          ? t("Nomor baru: follow-up mulai setelah 3 hari pertama", "New number: follow-up starts after the first 3 days")
          : status.sebabBatas === "pemanasan"
      ? t("Nomor baru: dibatasi selama 7 hari pertama", "New number: limited for the first 7 days")
      : status.sebabBatas === "rasio"
        ? t("Menyesuaikan jumlah balasan biasa nomor ini", "Matched to this number's normal reply volume")
        : t("Sesuai batas harian di pengaturan", "Your daily limit");
  const persenBalas = status.terkirim ? Math.round((status.dibalas / status.terkirim) * 100) : null;
  const persenKirim = status.batasHariIni > 0 ? Math.round((status.kirimHariIni / status.batasHariIni) * 100) : null;

  return (
    <div className="space-y-5">
      {status.kunci === "izin" && <KartuMintaAktivasi urlMinta={urlMinta} urlSaklar={urlSaklar} />}
      {status.kunci === "paket" && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-[14px] bg-santan px-5 py-4">
          <div className="min-w-[16rem] flex-1">
            <p className="t-lb">{t("Follow-up otomatis untuk akun berlangganan", "Automatic follow-up is for paid plans")}</p>
            <p className="t-ik mt-0.5 text-muted">
              {t(
                "Aktifkan paket supaya pelanggan yang tanya lalu diam, dan pembeli lama, disapa lagi otomatis dengan aman.",
                "Activate a plan so customers who asked then went quiet, and past buyers, are followed up automatically and safely.",
              )}
            </p>
          </div>
          <Link href="/langganan" className="btn btn-primary shrink-0">
            {t("Lihat paket", "See plans")}
          </Link>
        </div>
      )}
      {status.rem && status.kunci !== "izin" && <BannerRem numberId={numberId} alasan={status.rem.alasan} pada={status.rem.pada} kini={kini} />}

      {status.kunci !== "izin" && (
        <>
          <section aria-label={t("Status follow-up", "Follow-up status")}>
            <p className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="t-ln">{t("Status", "Status")}</span>
              <span className={`t-lm inline-flex h-7 items-center rounded-lg px-2.5 ${keadaan.nada}`}>{keadaan.label}</span>
              <span className="t-ik text-muted">{status.terhubung ? t("WhatsApp terhubung", "WhatsApp connected") : t("WhatsApp belum terhubung", "WhatsApp not connected")}</span>
            </p>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <KartuGrafik
                judul={t("Terkirim hari ini", "Sent today")}
                nilai={angka(status.kirimHariIni, b)}
                ket={t(`dari batas ${angka(status.batasHariIni)} pesan`, `of a ${angka(status.batasHariIni, b)} message limit`)}
                kanan={<Cincin persen={persenKirim} label={t("Porsi batas harian yang terpakai", "Share of the daily limit used")} />}
              >
                <p className="t-ik pt-3 text-muted">{sebab}</p>
              </KartuGrafik>
              <KartuGrafik
                latar="hijau"
                judul={t("Dibalas", "Replied")}
                nilai={angka(status.dibalas, b)}
                warnaNilai="text-accent-hover"
                ket={t(`dari ${angka(status.terkirim)} chat`, `of ${angka(status.terkirim, b)} chats`)}
                kanan={<Cincin persen={persenBalas} label={t("Persentase chat follow-up yang dibalas", "Share of followed-up chats that replied")} />}
              />
              <KartuGrafik
                latar="putih"
                className="md:max-xl:col-span-2"
                judul={t("Sisa kuota AI", "AI quota left")}
                nilai={status.sisaKuota === null ? t("Tanpa batas", "Unlimited") : angka(status.sisaKuota, b)}
                warnaNilai={kuotaHabis ? "text-kunyit-tua" : ""}
              >
                <p className="t-ik text-muted">{t("1 pesan follow-up AI = 1 balasan", "1 AI follow-up message = 1 reply")}</p>
              </KartuGrafik>
            </div>
          </section>

          <FormFollowup numberId={numberId} awal={s} boleh={status.boleh} />
        </>
      )}

      {(status.kunci !== "izin" || daftar.length > 0) && <Daftar numberId={numberId} daftar={daftar} kini={kini} />}

      <div className="space-y-5">
        <details className="group border-b border-line">
          <summary className="t-lb flex min-h-[76px] cursor-pointer list-none items-center justify-between gap-4 select-none [&::-webkit-details-marker]:hidden">
            {t("Cara kerjanya", "How it works")}
            <ChevronDown className="size-5 shrink-0 text-faint transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="max-w-2xl space-y-3 pb-4">
            <li>
              <p className="t-lk">{t("Pelanggan yang tanya lalu diam", "Customers who asked then went quiet")}</p>
              <p className="t-ik text-muted">
                {t(
                  "Pelanggan yang tadi tanya harga atau siap pesan tapi berhenti membalas dikirimi paling banyak 3 pesan: lanjutan, manfaat, lalu pamit. Berhenti begitu ia membalas.",
                  "Customers who asked about prices or were ready to order but stopped replying get at most 3 messages: a follow-up, the value, then a goodbye. It stops as soon as they reply.",
                )}
              </p>
            </li>
            <li>
              <p className="t-lk">{t("Pengingat order ulang", "Reorder reminder")}</p>
              <p className="t-ik text-muted">
                {t(
                  "Pembeli yang sudah bayar atau menerima pesanan disapa sekali setelah siklus yang Anda pilih, misalnya laundry 7 hari. Satu pesan per pembelian.",
                  "Buyers who paid or received their order get one message after the cycle you choose, e.g. 7 days for a laundry. One message per purchase.",
                )}
              </p>
            </li>
            <li>
              <p className="t-lk">{t("Ditulis dari chat-nya", "Written from their chat")}</p>
              <p className="t-ik text-muted">{t("Tiap pesan ditulis AI dari isi chat pelanggan itu dan Informasi Usaha Anda. Anda bisa membaca dan mengedit pesannya sebelum terkirim.", "Each message is written by AI from that customer's chat and your Business Info. You can read and edit it before it is sent.")}</p>
            </li>
          </ul>
        </details>
        <details className="group border-b border-line">
          <summary className="t-lb flex min-h-[76px] cursor-pointer list-none items-center justify-between gap-4 select-none [&::-webkit-details-marker]:hidden">
            {t("Aturan anti-blokir", "Anti-block rules")}
            <ChevronDown className="size-5 shrink-0 text-faint transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="t-ik max-w-2xl space-y-2.5 pb-4 text-muted">
            {[
              t("Hanya ke pelanggan yang chat duluan. Tidak pernah membuka chat baru atau broadcast.", "Only customers who messaged you first. Never starts new chats or broadcasts."),
              t("Ritme seperti manusia: mengetik dulu, jeda acak 3–10 menit antarpesan, hanya di jam kirim.", "Human-like pace: typing first, a random 3–10 minute gap between messages, only during sending hours."),
              t("Batas harian, dibatasi lagi untuk nomor baru dan nomor yang sepi.", "A daily limit, tightened further for new and quiet numbers."),
              t("Rem otomatis bila banyak pesan tidak sampai ke HP (centang satu).", "Auto-pause if many messages are not delivered (single tick)."),
              t("Pelanggan yang membalas \"stop\" tidak pernah dihubungi lagi.", "Customers who reply \"stop\" are never contacted again."),
              t("Chat yang sedang Anda balas sendiri dilewati.", "Chats you are replying to yourself are skipped."),
              t("Tanpa tautan, tanpa promo atau batas waktu palsu, harga hanya dari Informasi Usaha.", "No links, no fake promos or deadlines, prices only from your Business Info."),
            ].map((a) => (
              <li key={a} className="flex gap-2">
                <CheckCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                <span>{a}</span>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  );
}

/** Follow-up belum diaktifkan untuk akun ini: pemiliknya minta lewat WhatsApp, developer yang menyalakan. */
function KartuMintaAktivasi({ urlMinta, urlSaklar }: { urlMinta: string; urlSaklar: string | null }) {
  const { t } = useBahasa();
  const langkah = [
    t("Kirim permintaan lewat WhatsApp. Pesannya sudah terisi.", "Send the request on WhatsApp. The message is already filled in."),
    t("Tim kami mengaktifkannya untuk akun Anda.", "Our team enables it for your account."),
    t("Anda dapat notifikasi, lalu nyalakan saklarnya di tab ini.", "You get a notification, then turn it on in this tab."),
  ];
  return (
    <section aria-labelledby="fu-minta-judul">
      <h2 id="fu-minta-judul" className="t-g">
        {t("Follow-up otomatis belum aktif", "Automatic follow-up isn't enabled yet")}
      </h2>
      <p className="t-in mt-1 max-w-2xl text-muted">
        {t(
          "Fitur ini menyapa lagi pelanggan yang diam secara otomatis. Kami mengaktifkannya per akun sesuai permintaan, dan tidak ada pesan follow-up yang dikirim sebelum itu.",
          "This feature automatically messages customers who went quiet. We enable it per account on request, and no follow-up messages are sent before that.",
        )}
      </p>
      <div className="mt-5">
        {urlSaklar ? (
          <Link href={urlSaklar} className="btn btn-primary">
            {t("Buka saklar akun ini", "Open this account's switch")}
          </Link>
        ) : (
          <a href={urlMinta} target="_blank" rel="noopener noreferrer" data-analitik="Follow-up nomor: minta aktivasi" className="btn btn-primary">
            <WhatsAppIsi aria-hidden />
            {t("Minta aktivasi lewat WhatsApp", "Request activation on WhatsApp")}
          </a>
        )}
      </div>
      <ol className="mt-6">
        {langkah.map((l, i) => (
          <li key={l} className="flex min-h-[76px] items-center gap-4 border-b border-line py-3">
            <span aria-hidden className="t-lk grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-hover">
              {i + 1}
            </span>
            <span className="t-in">{l}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function BannerRem({ numberId, alasan, pada, kini }: { numberId: number; alasan: string; pada: number; kini: number }) {
  const { t, b } = useBahasa();
  const [hasil, setHasil] = useState<{ ok: boolean; pesan?: string } | null>(null);
  const [tunggu, mulai] = useTransition();
  return (
    <div role="alert" className="rounded-[14px] bg-danger-soft px-5 py-4">
      <p className="t-ln text-danger">{t("Follow-up dihentikan otomatis", "Follow-up paused automatically")}</p>
      <p className="t-ik mt-1">
        {alasan} <span className="text-muted">({waktuSingkatWib(pada, kini, b)})</span>
      </p>
      <p className="t-ik mt-1 text-muted">
        {t(
          "Ini tanda nomor mulai diblokir atau dilaporkan. Cek nomornya di HP (bisa kirim & terima pesan biasa?) sebelum melanjutkan.",
          "This can mean the number is being blocked or reported. Check the phone (can it send and receive normal messages?) before resuming.",
        )}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          data-analitik="Follow-up nomor: lanjutkan setelah rem"
          className="btn btn-ghost btn-kecil"
          disabled={tunggu}
          onClick={() => mulai(async () => setHasil(await lepasRemFollowupNomorAction(numberId)))}
        >
          {tunggu && <Loader2 className="animate-spin" aria-hidden />}
          {t("Nomor aman, lanjutkan", "Number is fine, resume")}
        </button>
        <Pesan ok={!!hasil?.ok}>{hasil?.pesan}</Pesan>
      </div>
    </div>
  );
}

type Ritme = keyof typeof RITME_USAHA | "khusus";

function ritmeDari(s: Pick<SetelanUsaha, "jedaPanasJam" | "jedaHangatJam" | "tahap2Jam" | "tahap3Jam">): Ritme {
  for (const [k, v] of Object.entries(RITME_USAHA)) if (v.jedaPanasJam === s.jedaPanasJam && v.jedaHangatJam === s.jedaHangatJam && v.tahap2Jam === s.tahap2Jam && v.tahap3Jam === s.tahap3Jam) return k as Ritme;
  return "khusus";
}

function FormFollowup({ numberId, awal, boleh }: { numberId: number; awal: SetelanUsaha; boleh: boolean }) {
  const { t } = useBahasa();
  const [hasil, aksi] = useActionState(simpanFollowupNomorAction, null);
  const [aktif, setAktif] = useState(awal.aktif);
  const [ulang, setUlang] = useState(awal.ulangAktif);
  const [jeda, setJeda] = useState({ jedaPanasJam: awal.jedaPanasJam, jedaHangatJam: awal.jedaHangatJam, tahap2Jam: awal.tahap2Jam, tahap3Jam: awal.tahap3Jam });
  const [siklus, setSiklus] = useState(awal.siklusUlangHari);
  const [jamKirim, setJamKirim] = useState({ mulai: awal.jamMulai, selesai: awal.jamSelesai });
  const [berubah, setBerubah] = useState(false);
  const ritme = ritmeDari(jeda);
  const ubah = () => setBerubah(true);
  const jam = (n: number) => `${String(n).padStart(2, "0")}.00`;
  return (
    <form action={aksi} onChange={ubah} onSubmit={() => setBerubah(false)} className="space-y-5">
      <input type="hidden" name="number_id" value={numberId} />
      {aktif && <input type="hidden" name="aktif" value="on" />}
      {ulang && <input type="hidden" name="ulang_aktif" value="on" />}
      <section>
        <JudulBagian judul={t("Yang disapa lagi", "Who gets a follow-up")} teks={t("Tekan Simpan di bawah setelah mengubah.", "Press Save below after changing.")} samping />
        <div>
        <BarisSaklar
          judul={t("Pelanggan yang tanya lalu diam", "Customers who went quiet")}
          isi={aktif ? t("Menyala: maks 3 pesan per pelanggan, berhenti begitu dibalas.", "On: max 3 messages per customer, stops once they reply.") : t("Mati: tidak ada pesan yang dikirim.", "Off: no messages are sent.")}
          aktif={aktif}
          disabled={!boleh}
          onUbah={(v) => {
            setAktif(v);
            ubah();
          }}
        />
        <BarisSaklar
          judul={t("Pengingat order ulang", "Reorder reminder")}
          isi={ulang ? t(`Menyala: 1 pesan ke pembeli lama setelah ${siklus} hari.`, `On: 1 message to past buyers after ${siklus} days.`) : t("Mati: pembeli lama tidak disapa.", "Off: past buyers are not contacted.")}
          aktif={ulang}
          disabled={!boleh}
          onUbah={(v) => {
            setUlang(v);
            ubah();
          }}
        />
        </div>
      </section>

      <section>
        <JudulBagian
          samping
          judul={t("Kapan dan seberapa sering", "When and how often")}
          teks={t("Pesan hanya dikirim di jam ini, dengan jeda acak seperti manusia.", "Messages only go out in these hours, with human-like random gaps.")}
        />
        <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="fu-jam-mulai" className="label">
            {t("Jam kirim mulai", "Send from")}
          </label>
          <PilihOpsi
            id="fu-jam-mulai"
            name="jam_mulai"
            label={t("Jam kirim mulai", "Send from")}
            nilai={String(jamKirim.mulai)}
            onUbah={(v) => {
              setJamKirim((j) => ({ ...j, mulai: Number(v) }));
              ubah();
            }}
            opsi={Array.from({ length: 24 }, (_, i) => ({ id: String(i), label: `${jam(i)} WIB` }))}
          />
        </div>
        <div>
          <label htmlFor="fu-jam-selesai" className="label">
            {t("Sampai", "Until")}
          </label>
          <PilihOpsi
            id="fu-jam-selesai"
            name="jam_selesai"
            label={t("Sampai", "Until")}
            nilai={String(jamKirim.selesai)}
            onUbah={(v) => {
              setJamKirim((j) => ({ ...j, selesai: Number(v) }));
              ubah();
            }}
            opsi={Array.from({ length: 24 }, (_, i) => ({ id: String(i + 1), label: `${jam(i + 1)} WIB` }))}
          />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label htmlFor="fu-batas" className="label">
            {t("Batas pesan per hari", "Messages per day")}
          </label>
          <input id="fu-batas" name="batas_harian" type="number" required min={BATAS_SETELAN_USAHA.batasHarian[0]} max={BATAS_SETELAN_USAHA.batasHarian[1]} defaultValue={awal.batasHarian} className="field tabular-nums" />
          <p className="t-im mt-1 text-muted">{t("Bisa lebih kecil otomatis untuk nomor baru / sepi.", "May be lowered automatically for new / quiet numbers.")}</p>
        </div>
      </div>

      <fieldset>
        <legend className="label">{t("Ritme pesan", "Message pace")}</legend>
        <div className={kelasSegmen} role="radiogroup" aria-label={t("Ritme pesan", "Message pace")}>
          {(["cepat", "normal", "santai"] as const).map((k) => {
            const pilih = ritme === k;
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={pilih}
                data-analitik={`Follow-up nomor: ritme ${k}`}
                onClick={() => {
                  setJeda({ ...RITME_USAHA[k] });
                  ubah();
                }}
                className={kelasButir(pilih)}
              >
                {k === "cepat" ? t("Cepat", "Fast") : k === "normal" ? t("Normal", "Normal") : t("Santai", "Relaxed")}
              </button>
            );
          })}
        </div>
        <p className="t-ik mt-1.5 text-muted">
          {ritme === "khusus"
            ? t("Memakai angka khusus di Pengaturan lanjutan.", "Using custom numbers from Advanced settings.")
            : t(`Pesan 1 setelah ${RITME_USAHA[ritme].jedaHangatJam} jam.`, `1st message after ${RITME_USAHA[ritme].jedaHangatJam}h.`)}
        </p>
      </fieldset>

      <div>
        <label htmlFor="fu-siklus" className="label">
          {t("Order ulang setelah (hari)", "Reorder after (days)")}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <input
            id="fu-siklus"
            name="siklus_ulang_hari"
            type="number"
            required
            min={BATAS_SETELAN_USAHA.siklusUlangHari[0]}
            max={BATAS_SETELAN_USAHA.siklusUlangHari[1]}
            value={siklus}
            onChange={(e) => setSiklus(Number(e.target.value))}
            className="field w-28 tabular-nums"
          />
          {[7, 14, 30].map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => {
                setSiklus(h);
                ubah();
              }}
              aria-pressed={siklus === h}
              className={`t-lk h-10 rounded-lg px-3 ${siklus === h ? "bg-accent-soft text-accent-hover" : "bg-subtle text-muted hover:text-fg"}`}
            >
              {h} {t("hari", "days")}
            </button>
          ))}
        </div>
        <p className="t-ik mt-1 text-muted">{t("Contoh: laundry 7, kuliner 14, skincare 30. Pembeli yang diam lebih dari 90 hari tidak disapa.", "E.g. laundry 7, food 14, skincare 30. Buyers quiet for more than 90 days are not contacted.")}</p>
      </div>

      <details className="border-t border-line">
        <summary className="t-lk flex min-h-14 cursor-pointer items-center text-accent select-none">{t("Pengaturan lanjutan", "Advanced settings")}</summary>
        <div className="grid grid-cols-1 gap-5 pt-2 pb-5 sm:grid-cols-2">
          <Isian id="fu-panas" nama="jeda_panas_jam" label={t("Pesan 1 untuk pelanggan siap pesan (jam diam)", "1st message, ready-to-buy (hours quiet)")} nilai={jeda.jedaPanasJam} batas={BATAS_SETELAN_USAHA.jedaPanasJam} onUbah={(v) => setJeda((j) => ({ ...j, jedaPanasJam: v }))} />
          <Isian id="fu-hangat" nama="jeda_hangat_jam" label={t("Pesan 1 untuk pelanggan yang menimbang (jam diam)", "1st message, considering (hours quiet)")} nilai={jeda.jedaHangatJam} batas={BATAS_SETELAN_USAHA.jedaHangatJam} onUbah={(v) => setJeda((j) => ({ ...j, jedaHangatJam: v }))} />
          <Isian id="fu-t2" nama="tahap2_jam" label={t("Pesan 2 setelah pesan 1 (jam)", "2nd message after the 1st (hours)")} nilai={jeda.tahap2Jam} batas={BATAS_SETELAN_USAHA.tahap2Jam} onUbah={(v) => setJeda((j) => ({ ...j, tahap2Jam: v }))} />
          <Isian id="fu-t3" nama="tahap3_jam" label={t("Pesan 3 setelah pesan 2 (jam)", "3rd message after the 2nd (hours)")} nilai={jeda.tahap3Jam} batas={BATAS_SETELAN_USAHA.tahap3Jam} onUbah={(v) => setJeda((j) => ({ ...j, tahap3Jam: v }))} />
          <div>
            <label htmlFor="fu-maks" className="label">
              {t("Jumlah pesan per pelanggan", "Messages per customer")}
            </label>
            <input id="fu-maks" name="maks_tahap" type="number" required min={1} max={3} defaultValue={awal.maksTahap} className="field tabular-nums" />
            <p className="t-im mt-1 text-muted">{t("1–3. Berhenti begitu dibalas.", "1–3. Stops once they reply.")}</p>
          </div>
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <SubmitButton>{t("Simpan", "Save")}</SubmitButton>
        {berubah ? <span className="t-lk text-kunyit-tua">{t("Belum disimpan", "Not saved yet")}</span> : <Pesan ok={!!hasil?.ok}>{hasil?.pesan}</Pesan>}
      </div>
        </div>
      </section>
    </form>
  );
}

function BarisSaklar({ judul, isi, aktif, disabled, onUbah }: { judul: string; isi: string; aktif: boolean; disabled: boolean; onUbah: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-4 border-b border-line py-4 first:pt-0 last:border-b-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="t-ln">{judul}</p>
        <p className="t-ik text-muted">{isi}</p>
      </div>
      <Saklar aktif={aktif} onUbah={onUbah} label={judul} disabled={disabled} />
    </div>
  );
}

function Isian({ id, nama, label, nilai, batas, onUbah }: { id: string; nama: string; label: string; nilai: number; batas: readonly [number, number]; onUbah: (v: number) => void }) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input id={id} name={nama} type="number" required min={batas[0]} max={batas[1]} value={nilai} onChange={(e) => onUbah(Number(e.target.value))} className="field tabular-nums" />
    </div>
  );
}

// ---------- Daftar chat ----------

const NADA: Record<string, string> = {
  jalan: "bg-accent-soft text-accent-hover",
  terkirim: "bg-accent-soft text-accent-hover",
  dibalas: "bg-accent-soft text-accent-hover",
  selesai: "bg-subtle text-muted",
  batal: "bg-subtle text-muted",
  stop: "bg-kunyit-soft text-kunyit-tua",
  gagal: "bg-danger-soft text-danger",
};

function labelStatus(s: string, jenis: BarisUsaha["jenis"], t: T): string {
  switch (s) {
    case "jalan":
      return jenis === "ulang" ? t("Menunggu dikirim", "Waiting to send") : t("Berjalan", "Running");
    case "terkirim":
      return t("Terkirim", "Sent");
    case "dibalas":
      return t("Dibalas", "Replied");
    case "selesai":
      return t("Selesai", "Finished");
    case "batal":
      return t("Dibatalkan", "Cancelled");
    case "stop":
      return t("Minta berhenti", "Asked to stop");
    default:
      return t("Gagal", "Failed");
  }
}

type Saring = "semua" | "jalan" | "dibalas" | "selesai";

function Daftar({ numberId, daftar, kini }: { numberId: number; daftar: BarisUsaha[]; kini: number }) {
  const { t } = useBahasa();
  const [saring, setSaring] = useState<Saring>("semua");
  const tampil = useMemo(
    () =>
      daftar.filter((x) =>
        saring === "semua" ? true : saring === "jalan" ? x.status === "jalan" : saring === "dibalas" ? x.status === "dibalas" : x.status !== "jalan" && x.status !== "dibalas",
      ),
    [daftar, saring],
  );
  const pilihan: { id: Saring; label: string }[] = [
    { id: "semua", label: t("Semua", "All") },
    { id: "jalan", label: t("Berjalan", "Running") },
    { id: "dibalas", label: t("Dibalas", "Replied") },
    { id: "selesai", label: t("Selesai & lainnya", "Finished & other") },
  ];
  return (
    <section>
      <JudulBagian
        judul={t("Pelanggan yang di-follow-up", "Followed-up customers")}
        teks={t("50 terbaru. Buka \"Pesan\" untuk membaca, mengedit, atau menghentikan pesan berikutnya sebelum terkirim.", "Latest 50. Open \"Messages\" to read, edit, or stop the next message before it is sent.")}
      />
      <nav aria-label={t("Saring status", "Filter by status")} className={kelasSegmen}>
        {pilihan.map((p) => (
          <button key={p.id} type="button" aria-pressed={saring === p.id} onClick={() => setSaring(p.id)} className={kelasButir(saring === p.id)}>
            {p.label}
          </button>
        ))}
      </nav>
      {tampil.length === 0 ? (
        <p className="kosong t-in mt-3 text-muted">
          {daftar.length
            ? t("Tidak ada yang cocok dengan saringan ini.", "Nothing matches this filter.")
            : t("Belum ada pelanggan yang di-follow-up. Pelanggan yang tanya lalu diam, dan pembeli lama, akan muncul di sini.", "No customers followed up yet. Customers who asked then went quiet, and past buyers, will show up here.")}
        </p>
      ) : (
        <ul data-analitik-privat>
          {tampil.map((x) => (
            <Baris key={`${x.jenis}-${x.kunci}`} numberId={numberId} x={x} kini={kini} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Baris({ numberId, x, kini }: { numberId: number; x: BarisUsaha; kini: number }) {
  const { t, b } = useBahasa();
  const berjalan = x.status === "jalan";
  const nama = x.nama || t("(tanpa nama)", "(no name)");
  const lencana = "t-lm inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5";
  return (
    <li className="space-y-2 border-b border-line py-3">
      <div className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2">
        <Avatar nama={x.nama || x.tujuan || "?"} />
        <div className="min-w-0 flex-1">
          <p className="t-lb flex flex-wrap items-center gap-2">
            <span className="truncate">{nama}</span>
            {x.jenis === "ulang" ? (
              <span className={`${lencana} bg-subtle text-muted`}>
                <Repeat className="size-4" aria-hidden /> {t("Order ulang", "Reorder")}
              </span>
            ) : (x.minat ?? 0) >= 2 ? (
              <span className={`${lencana} bg-danger-soft text-danger`}>
                <ApiIsi className="size-4" aria-hidden /> {t("Panas", "Hot")}
              </span>
            ) : (
              <span className={`${lencana} bg-kunyit-soft text-kunyit-tua`}>
                <MatahariIsi className="size-4" aria-hidden /> {t("Hangat", "Warm")}
              </span>
            )}
          </p>
          <p className="t-ik text-muted tabular-nums">{x.tujuan ? formatNomor(x.tujuan) : t("nomor tersembunyi", "hidden number")}</p>
        </div>
        <div className="text-right max-sm:w-full max-sm:pl-[60px] max-sm:text-left">
          <span className={`${lencana} whitespace-nowrap ${NADA[x.status] ?? NADA.selesai}`}>{labelStatus(x.status, x.jenis, t)}</span>
          {berjalan && (
            <span className="t-im mt-1 block text-muted">
              {x.jenis === "ulang" ? t("pesan", "message") : t(`pesan ${x.tahap + 1}`, `message ${x.tahap + 1}`)} {x.jadwal > kini ? waktuSingkatWib(x.jadwal, kini, b) : t("segera", "soon")}
            </span>
          )}
          {x.dibalas && <span className="t-im mt-1 block text-accent">{t("dibalas", "replied")} {waktuSingkatWib(x.dibalas, kini, b)}</span>}
        </div>
      </div>
      {x.pesan.length > 0 && (
        <p className="t-im flex flex-wrap gap-x-4 gap-y-1 text-muted sm:pl-[60px]">
          {x.pesan.map((p, i) => (
            <span key={i} className="inline-flex items-center gap-1.5" title={p.ack >= 4 ? t("Dibaca", "Read") : p.ack >= 3 ? t("Sampai di HP", "Delivered") : t("Belum sampai di HP", "Not delivered yet")}>
              {x.jenis === "ulang" ? t("Pesan", "Message") : t(`Pesan ${i + 1}`, `Message ${i + 1}`)}
              <CheckCheck className={`size-3.5 ${p.ack >= 4 ? "text-nila" : p.ack >= 3 ? "text-muted" : "text-faint"}`} aria-hidden />
              <span className="tabular-nums">{waktuSingkatWib(p.pada, kini, b)}</span>
            </span>
          ))}
        </p>
      )}
      {x.alasan && <p className="t-im text-muted sm:pl-[60px]">{x.alasan}</p>}
      <details className="sm:pl-[60px]" open={berjalan && !!x.draf}>
        <summary data-analitik="Follow-up nomor: lihat pesan" className="t-lk flex min-h-11 cursor-pointer items-center text-accent select-none">
          {t("Pesan", "Messages")}
          {berjalan && !x.draf && <span className="t-ik ml-1 text-muted">· {t("draf belum disiapkan", "draft not prepared yet")}</span>}
        </summary>
        <div className="pt-2 pb-1">
          <Pratinjau numberId={numberId} x={x} />
        </div>
      </details>
    </li>
  );
}

function Gelembung({ teks, label }: { teks: string; label: string }) {
  return (
    <div>
      <p className="t-lm mb-1 text-muted">{label}</p>
      <div className="t-ik max-w-xl rounded-[14px] bg-accent-soft px-4 py-3 break-words whitespace-pre-wrap [overflow-wrap:anywhere]">{teks}</div>
    </div>
  );
}

function Pratinjau({ numberId, x }: { numberId: number; x: BarisUsaha }) {
  const { t, b } = useBahasa();
  const [teks, setTeks] = useState(x.draf ?? "");
  const [tersimpan, setTersimpan] = useState(x.draf);
  const [sunting, setSunting] = useState(false);
  const [hasil, setHasil] = useState<{ ok: boolean; pesan?: string } | null>(null);
  const [tunggu, mulai] = useTransition();
  const berjalan = x.status === "jalan";
  const nama = (i: number): string => (x.jenis === "ulang" ? t("Order ulang", "Reorder") : (NAMA_TAHAP_USAHA[b][i] ?? ""));
  const urutan = x.jenis === "ulang" ? "" : ` ${x.tahap + 1}`;

  const tulisUlang = () =>
    mulai(async () => {
      const h = await tulisUlangFollowupNomorAction(numberId, x.jenis, x.kunci);
      setHasil(h);
      if (h.ok && h.teks) {
        setTeks(h.teks);
        setTersimpan(h.teks);
        setSunting(false);
      }
    });
  const simpan = () =>
    mulai(async () => {
      const h = await simpanPesanFollowupNomorAction(numberId, x.jenis, x.kunci, teks);
      setHasil(h);
      if (h.ok) {
        setTersimpan(teks.trim());
        setSunting(false);
      }
    });
  const hentikan = () => mulai(async () => setHasil(await hentikanFollowupNomorAction(numberId, x.jenis, x.kunci)));

  return (
    <div className="space-y-3">
      {x.pesan.map((p, i) => (
        <Gelembung key={i} label={`${x.jenis === "ulang" ? t("Pesan", "Message") : t(`Pesan ${i + 1}`, `Message ${i + 1}`)} · ${nama(i)} · ${t("terkirim", "sent")}`} teks={p.teks} />
      ))}
      {berjalan && (
        <div className="space-y-2">
          {sunting ? (
            <div className="max-w-xl space-y-2">
              <label htmlFor={`fu-pesan-${x.kunci}`} className="label block">
                {t("Edit pesan", "Edit message")}
                {urutan} · {nama(x.tahap)}
              </label>
              <textarea
                id={`fu-pesan-${x.kunci}`}
                value={teks}
                onChange={(e) => setTeks(e.target.value)}
                rows={Math.min(14, Math.max(4, teks.split("\n").length + 1))}
                maxLength={BATAS_PESAN[1]}
                className="field w-full font-[inherit]"
              />
              <p className="t-im text-muted">
                {teks.trim().length} / {BATAS_PESAN[1]} {t("karakter. Tanpa tautan, tanpa promo atau batas waktu yang tidak benar.", "characters. No links, no untrue promos or deadlines.")}
              </p>
            </div>
          ) : tersimpan ? (
            <Gelembung label={`${t("Pesan", "Message")}${urutan} · ${nama(x.tahap)} · ${t("akan dikirim", "to be sent")}`} teks={tersimpan} />
          ) : (
            <p className="t-ik text-muted">{t("Draf disiapkan otomatis paling lambat 3 jam sebelum jadwal. Bisa juga dibuat sekarang (dihitung 1 balasan AI).", "The draft is prepared automatically up to 3 hours before it is due. You can also create it now (counts as 1 AI reply).")}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {sunting ? (
              <>
                <button type="button" data-analitik="Follow-up nomor: simpan pesan" className="btn btn-primary btn-kecil" disabled={tunggu} onClick={simpan}>
                  {tunggu && <Loader2 className="animate-spin" aria-hidden />}
                  {t("Simpan", "Save")}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-kecil"
                  disabled={tunggu}
                  onClick={() => {
                    setTeks(tersimpan ?? "");
                    setSunting(false);
                  }}
                >
                  {t("Batal", "Cancel")}
                </button>
              </>
            ) : (
              <>
                <button type="button" data-analitik="Follow-up nomor: tulis ulang (AI)" className="btn btn-ghost btn-kecil" disabled={tunggu} onClick={tulisUlang}>
                  {tunggu ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
                  {tersimpan ? t("Tulis ulang (AI)", "Rewrite (AI)") : t("Buat pratinjau", "Create preview")}
                </button>
                {tersimpan && (
                  <button type="button" data-analitik="Follow-up nomor: edit pesan" className="btn btn-ghost btn-kecil" disabled={tunggu} onClick={() => setSunting(true)}>
                    <Pencil aria-hidden /> {t("Edit", "Edit")}
                  </button>
                )}
                <button type="button" data-analitik="Follow-up nomor: hentikan" className="btn btn-danger btn-kecil" disabled={tunggu} onClick={hentikan}>
                  <Square aria-hidden /> {t("Hentikan", "Stop")}
                </button>
              </>
            )}
            <Pesan ok={!!hasil?.ok}>{hasil?.pesan}</Pesan>
          </div>
        </div>
      )}
      {!berjalan && !x.pesan.length && <p className="t-ik text-muted">{t("Tidak ada pesan yang dikirim untuk chat ini.", "No message was sent for this chat.")}</p>}
    </div>
  );
}
