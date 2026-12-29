"use client";

import { useActionState, useOptimistic, useState, useTransition } from "react";
import { Trash2 } from "@/components/ikon";
import { hapusNomorAction, setSaringProspekAction, setSaringSpamAction, setSinkronAaAction, setSinkronAction, setSinkronCgAction, ubahNomorAction } from "@/app/actions";
import { angka } from "@/lib/format";
import type { StatusMl } from "@/lib/prospek";
import { useBahasa } from "./bahasa";
import { InstruksiNomor } from "./instruksi-nomor";
import { JudulBagian, kelasButir, kelasSegmen } from "./pola";
import { Pesan, Saklar, SubmitButton, TombolKonfirmasi } from "./ui";

/** Penjelasan cara kerja: terlipat, dibuka bila perlu. */
function DetailInfo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details>
      <summary className="t-lk flex min-h-11 cursor-pointer items-center text-accent select-none">{label}</summary>
      <div className="t-ik max-w-2xl pb-2 text-muted">{children}</div>
    </details>
  );
}

function SaklarSpam({ id, aktif: awal }: { id: number; aktif: boolean }) {
  const [aktif, setAktif] = useOptimistic(awal);
  const [, mulai] = useTransition();
  const { t } = useBahasa();
  return (
    <div className="border-b border-line py-4 first:pt-0 last:border-b-0 last:pb-0">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="t-ln">{t("Abaikan spam & promosi judi", "Ignore spam & gambling promos")}</h3>
          <p className="t-in text-muted">{aktif ? t("AI tidak membalas spam yang jelas", "AI doesn't reply to obvious spam") : t("Semua pesan dibalas AI, termasuk spam", "AI replies to every message, spam included")}</p>
        </div>
        <Saklar
          aktif={aktif}
          label={t("Abaikan spam dan promosi judi", "Ignore spam and gambling promos")}
          onUbah={(v) =>
            mulai(async () => {
              setAktif(v);
              await setSaringSpamAction(id, v);
            })
          }
        />
      </div>
      <DetailInfo label={t("Cara kerja penyaring spam", "How spam filtering works")}>
        {t(
          "Promosi judi online dikenali dari pola katanya; spam lain (promosi yang tidak diminta, penipuan, ajakan asusila) dinilai AI. Bila ragu, AI tetap membalas. Chat yang pernah Anda balas sendiri tidak pernah disaring. Pesan spam tetap tercatat di histori dengan tanda \"Spam\", dan bisa Anda tandai \"Bukan spam\".",
          "Online gambling promos are recognized by their wording; other spam (unsolicited promos, scams, indecent offers) is judged by AI. When in doubt, AI still replies. Chats you've replied to yourself are never filtered. Spam stays in the history with a \"Spam\" tag, and you can mark it \"Not spam\".",
        )}
      </DetailInfo>
    </div>
  );
}

/** Angka ringkas ML untuk pemilik: tahap belajar dan hasil yang terukur (bukan klaim). */
function RingkasMl({ ml }: { ml: StatusMl }) {
  const { b, t } = useBahasa();
  const akurasiAudit = ml.diaudit >= 10 ? Math.round((ml.audit_benar / ml.diaudit) * 100) : null;
  const butir = [
    { label: t("Tahap", "Stage"), nilai: ml.aktif ? t("Aktif", "Active") : t("Magang", "Training") },
    { label: t("Pengalaman", "Experience"), nilai: angka(ml.pengalaman, b) },
    { label: t("AI dihemat", "AI calls saved"), nilai: angka(ml.dihemat, b) },
    { label: t("Akurasi", "Accuracy"), nilai: akurasiAudit !== null ? `${akurasiAudit}%` : ml.presisi !== null ? `${Math.round(ml.presisi * 100)}%` : "–" },
  ];
  return (
    <dl className="mb-3 flex flex-wrap gap-x-8 gap-y-2">
      {butir.map((x) => (
        <div key={x.label}>
          <dt className="t-im text-muted">{x.label}</dt>
          <dd className="t-ln tabular-nums">{x.nilai}</dd>
        </div>
      ))}
    </dl>
  );
}

function SaklarProspek({ id, aktif: awal, ml }: { id: number; aktif: boolean; ml: StatusMl }) {
  const [aktif, setAktif] = useOptimistic(awal);
  const [, mulai] = useTransition();
  const { t } = useBahasa();
  return (
    <div className="border-b border-line py-4 first:pt-0 last:border-b-0 last:pb-0">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="t-ln">{t("Saring yang bukan prospek", "Filter out non-leads")}</h3>
          <p className="t-in text-muted">
            {aktif ? t("Chat iseng & bot tidak dilayani terus-menerus", "Idle chatter & bots aren't served endlessly") : t("Semua chat dilayani AI tanpa penyaringan", "AI serves every chat without filtering")}
          </p>
        </div>
        <Saklar
          aktif={aktif}
          label={t("Saring yang bukan prospek", "Filter out non-leads")}
          onUbah={(v) =>
            mulai(async () => {
              setAktif(v);
              await setSaringProspekAction(id, v);
            })
          }
        />
      </div>
      <DetailInfo label={aktif ? t("Angka dan cara kerja penyaring prospek", "Numbers and how lead filtering works") : t("Cara kerja penyaring prospek", "How lead filtering works")}>
        {aktif && <RingkasMl ml={ml} />}
        <p>
        {t(
          "AI menilai setiap pesan. Pelanggan yang bertanya, memesan, atau komplain dilayani tanpa batas. Setelah 3 pesan beruntun yang jelas di luar urusan usaha, chat dibisukan; chat bot/auto-reply dibisukan 6 jam. Machine learning di server belajar sendiri dari setiap penilaian dan hasilnya. Selama tahap magang ia hanya mengamati. Setelah lolos ujian malam, ia mulai menghemat panggilan AI. Chat yang pernah Anda balas sendiri tidak pernah disaring, dan chat yang dibisukan tetap tercatat di histori.",
          "AI judges every message. Customers who ask, order, or complain are always served. After 3 messages in a row that are clearly unrelated to your business, the chat is muted; bot/auto-reply chats are muted for 6 hours. Machine learning on the server learns on its own from every judgment and its outcome. While in training it only observes. Once it passes the nightly test, it starts saving AI calls. Chats you've replied to yourself are never filtered, and muted chats still appear in the history.",
        )}
        </p>
      </DetailInfo>
    </div>
  );
}

const SINKRON = {
  ss: {
    judul: "Data Suka Shawarma otomatis",
    info: "Menu, harga, promo & outlet dari database kasir. Diperbarui sendiri setiap kali ada perubahan.",
    belumSiap: "Belum dikonfigurasi di server (SINKRON_SS_*).",
    aksi: setSinkronAction,
  },
  cg: {
    judul: "Data ChatGerCep otomatis",
    info: "Paket, harga, kuota, free trial, metode bayar yang aktif, komisi afiliasi & fitur dari sistem ini. Diperbarui sendiri setiap kali admin mengubahnya. Khusus admin: pemilik nomor tidak melihat dokumen ini.",
    belumSiap: "",
    aksi: setSinkronCgAction,
  },
  aa: {
    judul: "Data akbaralatas.com otomatis",
    info: "Produk, harga, link landing page, promo, cara beli, kebijakan refund & FAQ dari akbaralatas.com. Diperbarui sendiri setiap kali admin akbaralatas mengubah data, plus pengecekan tiap jam.",
    belumSiap: "",
    aksi: setSinkronAaAction,
  },
} as const;

/** Knowledge otomatis khusus admin: data kasir Suka Shawarma (`ss`), data sistem ChatGerCep sendiri (`cg`), atau data toko akbaralatas.com (`aa`). */
export function SaklarSinkron({ jenis, id, aktif: awal, siap, keterangan }: { jenis: keyof typeof SINKRON; id: number; aktif: boolean; siap: boolean; keterangan: string }) {
  const j = SINKRON[jenis];
  const [aktif, setAktif] = useOptimistic(awal);
  const [galat, setGalat] = useState<string | null>(null);
  const [menunggu, mulai] = useTransition();
  return (
    <section className="kartu-bagian">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="t-lb">{j.judul}</h2>
          <p className="t-in text-muted">{j.info}</p>
        </div>
        <Saklar
          aktif={aktif}
          disabled={!siap || menunggu}
          label={j.judul}
          onUbah={(v) =>
            mulai(async () => {
              setAktif(v);
              setGalat(null);
              const h = await j.aksi(id, v);
              if (!h.ok) setGalat(h.pesan ?? "Gagal.");
            })
          }
        />
      </div>
      <p className="t-ik mt-1 text-muted">{!siap ? j.belumSiap : menunggu ? "Mengambil data…" : (galat ?? keterangan)}</p>
    </section>
  );
}

export function NumberSettings({
  id,
  label,
  instruksi,
  tungguDetik,
  tungguBacaDetik,
  jedaDetik,
  saringSpam,
  saringProspek,
  ml,
  spamBoleh = true,
  mlBoleh = true,
}: {
  id: number;
  label: string;
  instruksi: string;
  tungguDetik: number;
  tungguBacaDetik: number;
  jedaDetik: number;
  saringSpam: boolean;
  saringProspek: boolean;
  ml: StatusMl;
  /** Mesin self-host: fitur `spam` / `ml` dibuka lisensi (pusat: selalu true). Ditutup = sakelarnya tidak tampil. */
  spamBoleh?: boolean;
  mlBoleh?: boolean;
}) {
  const [hasil, aksi] = useActionState(ubahNomorAction, null);
  const { t } = useBahasa();
  // Tampilkan dalam menit bila pas kelipatan 60 (mis. 1800 -> 30 menit), selain itu dalam detik.
  const [satuanJeda, setSatuanJeda] = useState<"detik" | "menit">(jedaDetik % 60 === 0 ? "menit" : "detik");
  const jedaAwal = jedaDetik % 60 === 0 ? jedaDetik / 60 : jedaDetik;
  return (
    <div className="space-y-5">
      <form action={aksi} className="space-y-5">
        <input type="hidden" name="id" value={id} />
        <section>
          <JudulBagian samping judul={t("Nama nomor", "Number name")} teks={t("Hanya Anda yang melihat nama ini.", "Only you see this name.")} />
          <div>
            <label htmlFor="label" className="sr-only">
              {t("Nama nomor", "Number name")}
            </label>
            <input id="label" name="label" required maxLength={60} defaultValue={label} className="field" />
          </div>
        </section>

        <section>
          <JudulBagian
            samping
            judul={t("Gaya bicara", "How it talks")}
            teks={t(
              "Cara AI menyapa dan batasannya. Data produk, harga, dan jadwal tetap ditaruh di Informasi Usaha.",
              "How the AI greets people and its limits. Products, prices, and schedules still go in Business Info.",
            )}
          />
          <InstruksiNomor awal={instruksi} />
        </section>

        <section>
          <JudulBagian
            samping
            judul={t("Kapan AI mengambil alih", "When the AI takes over")}
            teks={t("Berapa lama AI menunggu Anda sebelum ikut menjawab.", "How long the AI waits for you before it answers.")}
          />
          <div>
          <BarisWaktu id="tunggu_detik" teks={t("AI menjawab bila pesan belum dibuka manusia dalam", "AI replies if no human has opened the message within")}>
            <input id="tunggu_detik" name="tunggu_detik" type="number" required min={2} max={120} step={1} defaultValue={tungguDetik} className="field w-24 text-center tabular-nums" />
            <span className="t-ik w-14 text-muted">{t("detik", "sec")}</span>
          </BarisWaktu>
          <BarisWaktu id="tunggu_baca_detik" teks={t("Chat dibuka di HP tapi tidak dibalas: AI ambil alih setelah", "Opened on phone but unanswered: AI takes over after")}>
            <input id="tunggu_baca_detik" name="tunggu_baca_detik" type="number" required min={2} max={600} step={1} defaultValue={tungguBacaDetik} className="field w-24 text-center tabular-nums" />
            <span className="t-ik w-14 text-muted">{t("detik", "sec")}</span>
          </BarisWaktu>
          <BarisWaktu id="jeda_nilai" teks={t("Setelah manusia membalas, AI diam di chat itu selama", "After a human replies, AI stays quiet for")}>
            <input id="jeda_nilai" name="jeda_nilai" type="number" required min={0} max={satuanJeda === "detik" ? 86_400 : 1440} step={1} defaultValue={jedaAwal} className="field w-24 text-center tabular-nums" />
            <input type="hidden" name="jeda_satuan" value={satuanJeda} />
            <span role="radiogroup" aria-label={t("Satuan lama AI diam", "Unit for how long AI stays quiet")} className={kelasSegmen}>
              {(["detik", "menit"] as const).map((u) => (
                <button key={u} type="button" role="radio" aria-checked={satuanJeda === u} onClick={() => setSatuanJeda(u)} className={kelasButir(satuanJeda === u)}>
                  {u === "detik" ? t("detik", "sec") : t("menit", "min")}
                </button>
              ))}
            </span>
          </BarisWaktu>
          <DetailInfo label={t("Detail cara kerja serah-terima", "How handover works")}>
                  {t(
                    "Begitu chat dibuka di HP, AI langsung menahan diri; tidak jadi dibalas, AI mengambil alih. WhatsApp tidak memberi tahu saat Anda mengetik, jadi tandanya adalah pesan terbaca di HP — \"Laporan dibaca\" di WhatsApp nomor ini harus aktif. Lama AI diam bisa diisi dalam detik atau menit (maks 24 jam); isi 0 bila AI hanya perlu mundur untuk pesan itu saja. Pesan pelanggan yang masuk selagi AI diam dan tidak Anda balas tetap dijawab AI begitu waktunya habis.",
                    "As soon as a chat is opened on the phone, AI holds back; if nobody replies, AI takes over. WhatsApp doesn't signal when you're typing, so the cue is the message being read on the phone — \"Read receipts\" must be on in this number's WhatsApp. The quiet period can be set in seconds or minutes (max 24 hours); enter 0 if AI only needs to step back for that one message. Customer messages that arrive while AI is quiet and that you don't answer are still answered by AI once the time is up.",
                  )}
          </DetailInfo>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            {hasil?.pesan ? (
              <Pesan ok={!!hasil.ok}>{hasil.pesan}</Pesan>
            ) : (
              <p className="t-ik text-muted">{t("Menyimpan nama, gaya bicara, dan waktu di atas.", "Saves the name, style, and timing above.")}</p>
            )}
          </div>
          <SubmitButton>{t("Simpan perubahan", "Save changes")}</SubmitButton>
        </div>
      </form>

      <section>
        <JudulBagian
          samping
          judul={t("Yang tidak perlu dibalas", "Who it should leave alone")}
          teks={t("Saklar di bagian ini langsung tersimpan.", "Switches in this section save right away.")}
        />
        <div>
        {mlBoleh && <SaklarProspek id={id} aktif={saringProspek} ml={ml} />}
        {spamBoleh && <SaklarSpam id={id} aktif={saringSpam} />}
        </div>
      </section>
    </div>
  );
}

/** Satu baris waktu: kalimatnya di kiri, isiannya di kanan. */
function BarisWaktu({ id, teks, children }: { id: string; teks: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-4 first:pt-0">
      <label htmlFor={id} className="t-in min-w-[13rem] flex-1">
        {teks}
      </label>
      <span className="flex shrink-0 items-center gap-2">{children}</span>
    </div>
  );
}

export function HapusNomor({ id }: { id: number }) {
  const { t } = useBahasa();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4 first:pt-0 last:pb-0">
      <div className="min-w-[16rem] flex-1">
        <p className="t-ln">{t("Hapus nomor ini", "Delete this number")}</p>
        <p className="t-ik text-muted">
          {t(
            "Koneksi WhatsApp-nya diputus dan seluruh Informasi Usaha-nya terhapus. Tidak bisa dikembalikan.",
            "Its WhatsApp connection is cut and all of its Business Info is deleted. This can't be undone.",
          )}
        </p>
      </div>
      <TombolKonfirmasi
        label={t("Hapus nomor", "Delete number")}
        tanya={t("Hapus nomor beserta Informasi Usaha-nya?", "Delete the number and its Business Info?")}
        ya={t("Ya, hapus", "Yes, delete")}
        aksi={() => hapusNomorAction(id)}
        ikon={<Trash2 aria-hidden />}
        className="btn btn-danger btn-kecil"
      />
    </div>
  );
}
