import { Suspense } from "react";
import type { Metadata } from "next";
import { ArrowRight, BadgeCheck, Bot, Clock, Lock, MessageCircle, Moon, PauseCircle, ShieldCheck, Zap } from "@/components/ikon";
import Link from "@/components/link";
import { Avatar, JudulBagian, KepalaHalaman, Pemberitahuan } from "@/components/pola";
import { angka, waktuSingkatWib } from "@/lib/format";
import { tautanChatCs } from "@/lib/followup";
import { labelKanal } from "@/lib/harga";
import { alihkanHalaman, teksHalaman } from "@/lib/bahasa-halaman";
import { kursUsd } from "@/lib/kurs";
import { MEREK } from "@/lib/merek";
import { kanalAktif, pembayaranAktif } from "@/lib/gateway";
import { requireUser } from "@/lib/session";
import { sekarang } from "@/lib/db";
import { dataTrialHabis } from "@/lib/trial-habis";
import { HitungPaket } from "./hitung-paket";
import { staf } from "@/lib/peran";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await teksHalaman();
  return { title: `${t("Nyalakan AI lagi", "Turn the AI back on")} · ${MEREK}` };
}

/**
 * Halaman tujuan saat kuota balasan AI gratis / masa free trial habis (pesan WhatsApp otomatis, notifikasi, banner).
 * Isinya hasil nyata akun selama trial, chat yang sedang menunggu, perbandingan dengan biaya admin, lalu pilihan paket
 * yang langsung ke halaman bayar. Akun yang tidak sedang kehabisan kuota gratis diarahkan ke halaman Langganan biasa.
 */
export default function HalamanTrialHabis() {
  return (
    <Suspense fallback={<Kerangka />}>
      <Isi />
    </Suspense>
  );
}

function Kerangka() {
  return (
    <div aria-hidden className="space-y-6">
      <div className="h-40 animate-denyut rounded-[20px] bg-subtle" />
      <div className="h-72 animate-denyut rounded-[20px] bg-subtle" />
      <div className="h-96 animate-denyut rounded-[20px] bg-subtle" />
    </div>
  );
}

async function Isi() {
  const [user, { b, t }] = await Promise.all([requireUser(), teksHalaman()]);
  const [d, k, kurs, chatCs] = await Promise.all([
    dataTrialHabis(user),
    pembayaranAktif(),
    b === "en" ? kursUsd() : Promise.resolve(undefined),
    tautanChatCs(user.id).catch(() => null),
  ]);
  if (!d) await alihkanHalaman(staf(user.peran) ? "/admin" : "/langganan");
  const data = d!;
  const kanal = k ? await kanalAktif() : [];
  const kini = sekarang();

  const pil =
    data.alasan === "waktu"
      ? t(`Masa free trial ${data.hariPercobaan} hari sudah berakhir`, `Your ${data.hariPercobaan}-day free trial has ended`)
      : data.percobaan
        ? t(`${angka(data.batasBalasan, b)} balasan AI gratis sudah habis`, `Your ${angka(data.batasBalasan, b)} free AI replies are used up`)
        : t("Kuota balasan AI gratis bulan ini habis", "This month's free AI replies are used up");
  const stat = [
    { ikon: Bot, nilai: angka(data.balasanAi, b), label: t("chat dibalas AI", "chats answered by AI") },
    { ikon: MessageCircle, nilai: angka(data.pelangganDilayani, b), label: t("pelanggan dilayani", "customers served") },
    // Kecepatan hanya ditampilkan bila terukur dari chat akun ini sendiri (bukan klaim umum).
    ...(data.rataDetik === null ? [] : [{ ikon: Zap, nilai: angka(data.rataDetik, b), label: t("detik rata-rata membalas", "sec average reply") }]),
    { ikon: Moon, nilai: angka(data.luarJamKerja, b), label: t("dibalas di luar jam kerja", "answered outside office hours") },
  ];
  const keberatan = [
    {
      q: t("“Saya bisa balas sendiri kok.”", "“I can reply myself.”"),
      a: t(
        "Bisa, selama Anda sedang pegang HP. Tapi chat paling banyak masuk malam hari dan saat Anda sibuk melayani. Dengan biaya beberapa ribu rupiah per hari, tidak ada pelanggan yang kabur karena menunggu.",
        "Sure, while you're holding your phone. But most chats arrive at night and while you're busy serving. For a few thousand rupiah a day, no customer walks away because they waited.",
      ),
    },
    {
      q: t("“Takut AI jawab ngawur.”", "“What if the AI makes things up?”"),
      a: t(
        "AI hanya menjawab dari Informasi Usaha yang Anda isi (menu, harga, FAQ). Kalau tidak tahu, AI bilang terus terang dan bisa meneruskannya ke WhatsApp pribadi Anda.",
        "The AI only answers from the Business Info you provide (menu, prices, FAQ). If it doesn't know, it says so and can forward the chat to your personal WhatsApp.",
      ),
    },
    {
      q: t("“Nomor saya aman?”", "“Is my number safe?”"),
      a: t(
        "Tersambung seperti WhatsApp Web (perangkat tertaut). Bisa diputus kapan saja dari dashboard atau dari HP Anda sendiri, dan percakapan hanya bisa dilihat di akun Anda.",
        "It connects like WhatsApp Web (linked device). You can disconnect anytime from the dashboard or your own phone, and conversations are only visible in your account.",
      ),
    },
    {
      q: t("“Kalau kuotanya habis di tengah jalan?”", "“What if the quota runs out mid-way?”"),
      a: t(
        "AI berhenti sementara, chat tetap masuk ke HP Anda. Perpanjang atau naikkan paket kapan saja, kuota langsung bertambah. Tanpa kontrak dan tanpa tagihan otomatis.",
        "The AI pauses and chats still reach your phone. Renew or upgrade anytime and the quota is topped up right away. No contract, no automatic billing.",
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* 1. Kehilangan yang sedang terjadi */}
      <section>
        <KepalaHalaman
          judul={t("AI di WhatsApp Anda sudah berhenti membalas pelanggan.", "The AI on your WhatsApp has stopped replying to customers.")}
          teks={t(
            "Chat pelanggan tetap masuk ke HP Anda, tapi sekarang harus Anda balas sendiri. Aktifkan paket dan AI langsung menyala lagi, tanpa scan ulang dan tanpa ganti nomor.",
            "Customer chats still reach your phone, but now you have to answer them yourself. Activate a plan and the AI turns back on instantly, no rescan and no new number.",
          )}
        />
        <Pemberitahuan
          jenis="kuning"
          ikon={<PauseCircle aria-hidden />}
          judul={pil}
          teks={
            data.pesanMasukSejakBerhenti > 0 && (
              <>
                <b className="tabular-nums">{angka(data.pesanMasukSejakBerhenti, b)}</b> {t("pesan pelanggan masuk sejak AI berhenti", "customer messages arrived since the AI stopped")}
                {data.chatMenunggu > 0 && <span className="block">{t(`${angka(data.chatMenunggu, b)} chat belum dibalas sama sekali`, `${angka(data.chatMenunggu, b)} chats still unanswered`)}</span>}
              </>
            )
          }
        />
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <a href="#paket" className="btn btn-primary">
            {t("Nyalakan AI lagi", "Turn the AI back on")} <ArrowRight aria-hidden />
          </a>
          {chatCs && (
            <a href={chatCs} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
              <MessageCircle aria-hidden /> {t("Tanya CS dulu", "Ask support first")}
            </a>
          )}
        </div>
      </section>

      {/* 2. Hasil nyata selama trial */}
      <section>
        <JudulBagian
          className="pb-2"
          judul={
            data.namaUsaha
              ? t(`Selama free trial, AI sudah bekerja untuk ${data.namaUsaha}`, `During the free trial, the AI worked for ${data.namaUsaha}`)
              : t("Selama free trial, AI sudah bekerja untuk Anda", "During the free trial, the AI worked for you")
          }
        />
        <dl className={`grid grid-cols-2 gap-3 max-lg:[&>:last-child:nth-child(odd)]:col-span-2 ${stat.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
          {stat.map((s) => (
            <div key={s.label} className="flex min-w-0 flex-col-reverse justify-end rounded-[14px] bg-santan px-4 py-3.5">
              <dt className="t-ik mt-1 text-muted">{s.label}</dt>
              <dd className="t-h flex items-center justify-between gap-2 text-accent tabular-nums">
                {s.nilai}
                <s.ikon className="size-6 shrink-0" aria-hidden />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <JudulBagian
          className="pb-2"
          judul={
            data.contohMenunggu.length
              ? t("Pelanggan yang sedang menunggu balasan Anda", "Customers waiting for your reply")
              : t("Begini yang terjadi sekarang", "Here's what happens now")
          }
        />
        <ul data-analitik-privat aria-label={t("Chat belum dibalas", "Unanswered chats")}>
          {(data.contohMenunggu.length
            ? data.contohMenunggu.map((c) => ({
                nama: c.nama || t("Pelanggan", "Customer"),
                isi: c.cuplikan,
                ket: `${waktuSingkatWib(c.waktu, kini, b)} · ${t("belum dibalas", "unanswered")}`,
              }))
            : [
                { nama: t("Pelanggan", "Customer"), isi: t("Kak masih buka? Ada promo nggak?", "Are you still open? Any promos?"), ket: t("22.41", "10:41 PM") },
                { nama: t("Pelanggan", "Customer"), isi: t("Kak? Halo? 🙏", "Hello? Anyone? 🙏"), ket: t("22.58 · belum dibalas", "10:58 PM · unanswered") },
              ]
          ).map((c, i) => (
            <li key={i} className="flex min-h-20 items-center gap-4 border-b border-line py-3">
              <Avatar nama={c.nama} nada="tunggu" />
              <div className="min-w-0 flex-1">
                <p className="t-lb truncate">{c.nama}</p>
                <p className="t-in line-clamp-2 break-words text-muted">{c.isi}</p>
              </div>
              <p className="t-ik shrink-0 text-right text-danger max-sm:max-w-24">{c.ket}</p>
            </li>
          ))}
        </ul>
        {!data.contohMenunggu.length && <p className="t-lk mt-3 text-danger">{t("AI berhenti, kuota gratis habis", "AI paused, free quota used up")}</p>}
        <div className="mt-4 flex flex-col gap-3 rounded-[14px] bg-santan px-5 py-4 sm:flex-row sm:items-center sm:gap-5">
          <div className="min-w-0 flex-1">
            <p className="t-ln">{t("Pelanggan yang menunggu lama biasanya pindah ke toko lain.", "Customers who wait too long usually go elsewhere.")}</p>
            <p className="t-ik mt-0.5 text-muted">
              {t(
                "Setiap chat yang telat dibalas adalah calon pesanan yang bisa hilang. AI membalas dalam hitungan detik, siang maupun malam.",
                "Every late reply is a potential order you could lose. The AI answers in seconds, day or night.",
              )}
            </p>
          </div>
          <a href="#paket" className="btn btn-ghost btn-kecil shrink-0">
            {t("Balas semua chat lagi", "Answer every chat again")} <ArrowRight aria-hidden />
          </a>
        </div>
      </section>

      {/* 3 & 4. Hitungan biaya admin + pilihan paket */}
      <HitungPaket paket={data.paket} chatAwal={data.pesanPerHari} kurs={kurs} />

      {/* 5. Rasa aman membayar */}
      <section className="kartu-bagian">
        <ul className="grid gap-3 md:grid-cols-3">
          {[
            { ikon: Zap, judul: t("AI langsung aktif", "AI back on instantly"), isi: t("begitu pembayaran lunas, tanpa scan ulang", "as soon as payment clears, no rescan") },
            { ikon: BadgeCheck, judul: t("Tanpa kontrak", "No contract"), isi: t("tanpa tagihan otomatis, perpanjang kapan saja", "no auto-billing, renew anytime") },
            { ikon: Lock, judul: t("Data tetap privat", "Your data stays private"), isi: t("percakapan hanya terlihat di akun Anda", "conversations only show in your account") },
          ].map((x) => (
            <li key={x.judul} className="flex items-start gap-3 rounded-[14px] bg-santan px-4 py-3.5">
              <x.ikon className="size-6 shrink-0 text-accent" aria-hidden />
              <div className="min-w-0">
                <p className="t-ln">{x.judul}</p>
                <p className="t-ik text-muted">{x.isi}</p>
              </div>
            </li>
          ))}
        </ul>
        {kanal.length > 0 && (
          <div className="mt-5">
            <p className="t-lk flex items-center gap-1.5 text-muted">
              <ShieldCheck className="size-4" aria-hidden /> {t("Bayar aman lewat Midtrans:", "Pay securely via Midtrans:")}
            </p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {kanal.map((x) => (
                <li key={x} className="t-lm inline-flex h-7 items-center rounded-lg bg-subtle px-2.5 text-muted">
                  {labelKanal(x, b)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {chatCs && (
          <a href={chatCs} target="_blank" rel="noopener noreferrer" className="btn btn-ghost mt-5 w-full sm:w-auto">
            <MessageCircle aria-hidden /> {t("Bingung pilih paket? Chat CS dulu", "Not sure which plan? Chat with support")}
          </a>
        )}
      </section>

      {/* 6. Menjawab keraguan */}
      <section>
        <JudulBagian className="pb-2" judul={t("Masih ragu?", "Still unsure?")} />
        <div>
          {keberatan.map((x) => (
            <details key={x.q} className="group border-b border-line">
              <summary className="t-lb flex min-h-[76px] cursor-pointer list-none items-center justify-between gap-3 py-3 select-none [&::-webkit-details-marker]:hidden">
                {x.q}
                <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="t-in max-w-2xl pb-4 text-muted">{x.a}</p>
            </details>
          ))}
        </div>
      </section>

      <p className="t-ik pb-4 text-center">
        <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-1.5 text-muted hover:text-fg hover:underline">
          <Clock className="size-4" aria-hidden /> {t("Nanti dulu, saya balas manual", "Not now, I'll reply manually")}
        </Link>
      </p>
    </div>
  );
}
