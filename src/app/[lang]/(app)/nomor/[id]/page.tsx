import { type ReactNode, Suspense } from "react";
import { Lock } from "@/components/ikon";
import type { FiturApi } from "@/lib/api-def";
import { fiturBoleh } from "@/lib/mesin/lisensi";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "@/components/ikon";
import { ConnectionCard } from "@/components/connection-card";
import { HapusSemuaChat, HistoriPercakapan } from "@/components/conversation-history";
import { DaftarProspek } from "@/components/daftar-prospek";
import { InformasiUsaha } from "@/components/informasi-usaha";
import { PanelSistem } from "@/components/ringkasan-langsung";
import { LangkahMulai } from "@/components/langkah-mulai";
import { PanelSyaratNomor } from "@/components/syarat-nomor";
import { TabNomor } from "@/components/tab-nomor";
import { PanelPelajaran } from "@/components/panel-pelajaran";
import { PanelKontak } from "@/components/panel-kontak";
import { HapusNomor, NumberSettings, SaklarSinkron } from "@/components/number-settings";
import { TestChat } from "@/components/test-chat";
import { PanelKatalog } from "@/components/panel-katalog";
import { KartuSapaan, KartuTelegram, KatalogPintarTerkunci, SapaanPerluPaket } from "@/components/katalog-pintar";
import { PanelFollowup } from "@/components/panel-followup";
import { PanelFunnel } from "@/components/panel-funnel";
import { PanelBuktiBelajar } from "@/components/panel-bukti-belajar";
import { PanelJalurResmi, PanelTemplatWa } from "@/components/panel-jalur";
import { KartuPengirim } from "@/components/kartu-pengirim";
import { nomorCsChatGercep } from "@/lib/followup";
import { daftarUsaha, statusUsaha } from "@/lib/followup-usaha";
import { daftarProduk, katalogBoleh } from "@/lib/katalog";
import { ambilSapaan, daftarMateri, jumlahSapaanTerkirim, statusPintar } from "@/lib/katalog-pintar";
import { statusTelegram } from "@/lib/telegram";
import { awalPeriode, daftarFunnel, rekapFunnel, statusFunnel } from "@/lib/funnel";
import { namaTahap } from "@/lib/funnel-def";
import { sisaKuotaAi, syaratBotTerpenuhi } from "@/lib/langganan";
import { sekarang } from "@/lib/db";
import { tanggal } from "@/lib/format";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { BATAS_UTUH, daftarDokumen } from "@/lib/knowledge";
import { type Nomor, nomorMilik, tanggalWib } from "@/lib/numbers";
import { angkaPeriodeTetap } from "@/lib/stat-periode";
import { StatPeriodeNomor } from "@/components/stat-periode-nomor";
import { bolehLihatChat, nomorUntuk } from "@/lib/akses";
import { belajarPintar } from "@/lib/belajar-pintar";
import { daftarPelajaran, jumlahPelajaran } from "@/lib/pelajaran";
import { buktiBelajar } from "@/lib/pelajaran-inti";
import { topikNomor } from "@/lib/topik-nomor";
import { daftarKontak, ringkasanKontak } from "@/lib/kontak";
import { ambilPesanPercakapan, daftarPercakapan, ringkasanPercakapan } from "@/lib/percakapan";
import { statusMl } from "@/lib/prospek";
import { requireUser, type User } from "@/lib/session";
import { MEREK, NOMOR_WA_DEVELOPER } from "@/lib/merek";
import { SaklarAi } from "@/components/saklar-ai";
import { TUR_NOMOR } from "@/components/isi-tur";
import { TurOtomatis } from "@/components/tur";
import { turSelesai } from "@/lib/pengguna";
import { konfigurasi as konfigurasiSinkron, nomorSinkron, statusSinkron, type Status } from "@/lib/sinkron";
import { nomorSinkronCg, statusSinkronCg, type StatusCg } from "@/lib/sinkron-cg";
import { nomorSinkronAa, statusSinkronAa, type StatusAa } from "@/lib/sinkron-aa";
import { staf } from "@/lib/peran";

function teksStatusSinkron(s: Status | StatusCg | StatusAa): string {
  if (s.galat) return `Tarikan terakhir gagal: ${s.galat}`;
  if (!s.waktu) return "Belum pernah menarik data.";
  const produk = "produk" in s && s.produk ? `${s.produk} produk, ` : "";
  return `Terakhir diperbarui ${tanggal(s.waktu)} (${produk}${s.karakter.toLocaleString("id-ID")} karakter).`;
}

export default function HalamanNomor(props: PageProps<"/[lang]/nomor/[id]">) {
  return (
    <Suspense fallback={<Kerangka />}>
      <Isi params={props.params} />
    </Suspense>
  );
}

async function Isi({ params }: { params: Promise<{ id: string }> }) {
  const { b, t } = await teksHalaman();
  const user = await requireUser();
  const nomor = await nomorUntuk(user, (await params).id);
  if (!nomor) notFound(); // nomor milik orang lain = tidak ditemukan
  const id = nomor.id;
  const admin = staf(user.peran);
  // Histori chat hanya untuk pemilik nomor & developer: admin yang membuka nomor pengguna lain tidak memuat isi percakapan sama sekali.
  const lihatChat = bolehLihatChat(user, nomor);

  const hariIni = tanggalWib();
  const [dokumen, sinkronIds, statusSs, sinkronCgIds, statusCg, sinkronAaIds, statusAa, ringkasanChat, daftarChat, angkaPeriode, totalPelajaran, pelajaran, tur, produkDasar, katalogAktif, ml, sisaAi, pintar, funnel, { topik }, bukti] = await Promise.all([
    daftarDokumen(id, admin),
    admin ? nomorSinkron() : Promise.resolve([] as number[]),
    admin ? statusSinkron() : Promise.resolve(null),
    admin ? nomorSinkronCg() : Promise.resolve([] as number[]),
    admin ? statusSinkronCg() : Promise.resolve(null),
    admin ? nomorSinkronAa() : Promise.resolve([] as number[]),
    admin ? statusSinkronAa() : Promise.resolve(null),
    ringkasanPercakapan(id),
    lihatChat ? daftarPercakapan(id) : Promise.resolve({ daftar: [], adaLagi: false }),
    angkaPeriodeTetap(id, hariIni),
    jumlahPelajaran(id),
    daftarPelajaran(id),
    turSelesai(user.id),
    daftarProduk(id),
    admin ? Promise.resolve(true) : katalogBoleh(nomor.user_id),
    statusMl(id),
    nomor.user_id === null ? Promise.resolve(null) : sisaKuotaAi(nomor.user_id),
    nomor.user_id === null ? Promise.resolve({ diizinkan: false, aktif: false }) : statusPintar(nomor.id),
    statusFunnel(nomor),
    topikNomor(id),
    belajarPintar(id).then((ya) => (ya ? buktiBelajar(id) : null)),
  ]);
  // Katalog Pintar (izin per akun dari staf): materi per produk, sapaan pertama lead, dan Telegram pemilik akun.
  const milikSendiri = nomor.user_id === user.id;
  const [materi, sapaan, sapaanTerkirim, telegram] = pintar.aktif
    ? await Promise.all([daftarMateri(id), ambilSapaan(id), jumlahSapaanTerkirim(id), milikSendiri ? statusTelegram(user.id) : null])
    : [null, null, 0, null];
  // Nomor lain di akun yang sama (dari cache nomor, tanpa query): tujuan "Salin ke nomor lain" di tab Katalog.
  const nomorLain = nomor.user_id === null ? 0 : (await nomorMilik(nomor.user_id)).length - 1;
  const produk = materi ? produkDasar.map((p) => ({ ...p, materi: materi.get(p.id) ?? [] })) : produkDasar;
  const chatPertama = daftarChat.daftar[0] ? await ambilPesanPercakapan(id, daftarChat.daftar[0].id) : null;
  const total = dokumen.reduce((n, d) => n + d.jumlah_karakter, 0);
  const adaKnowledge = total > 0;
  const adaKuota = syaratBotTerpenuhi(true, sisaAi);
  const siap = syaratBotTerpenuhi(adaKnowledge, sisaAi);

  const kartuSinkron = admin && (
    <aside className="min-w-0 space-y-4">
      <p className="text-[13px] font-semibold text-muted">{t("Data otomatis · khusus admin", "Automatic data · admin only")}</p>
      <SaklarSinkron jenis="cg" id={nomor.id} aktif={sinkronCgIds.includes(nomor.id)} siap keterangan={statusCg ? teksStatusSinkron(statusCg) : ""} />
      <SaklarSinkron jenis="ss" id={nomor.id} aktif={sinkronIds.includes(nomor.id)} siap={!!konfigurasiSinkron()} keterangan={statusSs ? teksStatusSinkron(statusSs) : ""} />
      <SaklarSinkron jenis="aa" id={nomor.id} aktif={sinkronAaIds.includes(nomor.id)} siap keterangan={statusAa ? teksStatusSinkron(statusAa) : ""} />
    </aside>
  );
  // Mesin self-host: fitur yang dimatikan dari pusat tampil terkunci (pusat: selalu terbuka).
  const kunci = (kode: FiturApi, isi: ReactNode): ReactNode =>
    fiturBoleh(kode) ? (
      isi
    ) : (
      <div className="card flex items-center gap-3 p-6 text-[15px] text-muted">
        <Lock className="size-5 shrink-0 text-faint" aria-hidden />
        {t("Fitur ini dinonaktifkan oleh ChatGerCep.", "This feature has been disabled by ChatGerCep.")}
      </div>
    );

  return (
    <>
      <TurOtomatis nama="nomor" langkah={TUR_NOMOR} sudah={tur.includes("nomor")} />
      {/* Satu bagian per menu sidebar (components/bagian-nomor.ts). Nomor yang belum tersambung dibuka di Pengaturan. */}
      <TabNomor
        key={nomor.id}
        numberId={nomor.id}
        nama={nomor.label}
        awal={lihatChat && nomor.wa_id ? "percakapan" : "koneksi"}
        tab={[
          // Chat disembunyikan dari admin yang membuka nomor milik pengguna lain (privasi chat pelanggan).
          ...(lihatChat
            ? [
                {
                  id: "percakapan" as const,
                  penuh: true,
                  isi: kunci(
                    "percakapan",
                    <HistoriPercakapan
                      numberId={nomor.id}
                      daftarAwal={daftarChat.daftar}
                      adaLagiAwal={daftarChat.adaLagi}
                      pesanAwal={chatPertama?.pesan ?? []}
                      adaSebelumnyaAwal={chatPertama?.adaSebelumnya ?? false}
                      kiniAwal={sekarang()}
                    />,
                  ),
                },
              ]
            : []),
          {
            id: "pelanggan" as const,
            teks: { id: "Siapa yang chat, siapa yang siap beli, dan seberapa banyak yang terjawab.", en: "Who messaged, who's ready to buy, and how many got an answer." },
            isi: (
              <div className="space-y-5">
                <StatPeriodeNomor numberId={id} b={b} hariIni={hariIni} tetap={angkaPeriode} pelangganTotal={ringkasanChat.total_percakapan} masukTotal={ringkasanChat.total_masuk} aiTotal={ringkasanChat.total_bot} manusiaTotal={ringkasanChat.total_manusia} />
                {lihatChat && fiturBoleh("percakapan") && (
                  <Suspense fallback={<div aria-hidden className="h-80 animate-denyut rounded-[20px] bg-subtle" />}>
                    <Prospek numberId={id} />
                  </Suspense>
                )}
                {/* Funnel Lead (fitur custom per nomor, izin dari staf): hanya bagi yang boleh melihat chat nomor ini. */}
                {funnel.diizinkan && lihatChat && (
                  <Suspense fallback={<div aria-hidden className="h-[520px] animate-denyut rounded-[20px] bg-subtle" />}>
                    <TabFunnel nomor={nomor} aktif={funnel.aktif} />
                  </Suspense>
                )}
              </div>
            ),
          },
          {
            id: "knowledge" as const,
            isi: kunci(
              "knowledge",
              <div className="space-y-5">
                <InformasiUsaha
                  numberId={nomor.id}
                  topik={topik}
                  total={total}
                  batasUtuh={BATAS_UTUH}
                  dokumen={dokumen.map((d) => ({ id: d.id, judul: d.judul, sumber: d.sumber, ukuran_byte: d.ukuran_byte, jumlah_karakter: d.jumlah_karakter, tanggal: tanggal(d.created_at, b) }))}
                />
                {kartuSinkron}
              </div>,
            ),
          },
          {
            id: "katalog" as const,
            teks: { id: "Produk, harga, dan foto yang ditawarkan AI ke pelanggan.", en: "The products, prices, and photos the AI offers customers." },
            isi: kunci("katalog", <PanelKatalog numberId={nomor.id} produk={produk} boleh={katalogAktif} pintar={pintar.aktif} nomorLain={nomorLain} />),
          },
          {
            id: "sapaan" as const,
            teks: { id: "Pesan pembuka otomatis untuk orang yang baru pertama kali chat.", en: "An automatic opening message for people who chat for the first time." },
            isi: kunci(
              "katalog",
              pintar.aktif && sapaan ? (
                <div className="space-y-5">
                  <KartuSapaan numberId={nomor.id} awal={sapaan} produk={produk} terkirim={sapaanTerkirim} />
                  {telegram && <KartuTelegram awal={telegram} />}
                </div>
              ) : katalogAktif && !pintar.diizinkan ? (
                <KatalogPintarTerkunci />
              ) : (
                <SapaanPerluPaket />
              ),
            ),
          },
          {
            id: "pengaturan" as const,
            teks: { id: "Gaya bicara AI, kapan ia mengambil alih, dan siapa yang tidak perlu dibalas.", en: "How the AI talks, when it steps in, and who it should leave alone." },
            isi: kunci(
              "bot",
              <div className="space-y-5">
                <div data-tur="pengaturan">
                  <NumberSettings
                    id={nomor.id}
                    label={nomor.label}
                    instruksi={nomor.instruksi}
                    tungguDetik={nomor.tunggu_detik}
                    tungguBacaDetik={nomor.tunggu_baca_detik}
                    jedaDetik={nomor.jeda_detik}
                    saringSpam={nomor.saring_spam}
                    saringProspek={nomor.saring_prospek}
                    ml={ml}
                    spamBoleh={fiturBoleh("spam")}
                    mlBoleh={fiturBoleh("ml")}
                  />
                </div>
                <Suspense fallback={<div aria-hidden className="h-[360px] animate-denyut rounded-[20px] bg-subtle" />}>
                  <KartuKontak nomor={nomor} turSudah={tur.includes("kontak")} />
                </Suspense>
              </div>,
            ),
          },
          ...(fiturBoleh("belajar")
            ? [
                {
                  id: "belajar" as const,
                  teks: { id: "Balasan Anda dari HP diingat dan dipakai AI untuk pertanyaan serupa.", en: "Replies from your phone are remembered and used by the AI for similar questions." },
                  isi: (
                    <PanelPelajaran
                      key={`${totalPelajaran}-${pelajaran.daftar[0]?.id ?? 0}-${nomor.belajar}`}
                      numberId={nomor.id}
                      aktif={nomor.belajar}
                      total={totalPelajaran}
                      daftarAwal={pelajaran.daftar}
                      adaLagiAwal={pelajaran.adaLagi}
                      kini={sekarang()}
                    >
                      {bukti && <PanelBuktiBelajar numberId={nomor.id} bukti={bukti} kini={sekarang()} />}
                    </PanelPelajaran>
                  ),
                },
              ]
            : []),
          {
            id: "uji-bot" as const,
            teks: { id: "Tanya seperti pelanggan. Tidak ada pesan yang terkirim ke WhatsApp.", en: "Ask like a customer would. Nothing is sent to WhatsApp." },
            isi: kunci(
              "ai",
              <div data-tur="uji">
                <TestChat numberId={nomor.id} />
              </div>,
            ),
          },
          {
            id: "followup" as const,
            teks: { id: "AI menyapa lagi pelanggan yang diam dan pembeli lama.", en: "The AI checks back with quiet customers and past buyers." },
            isi: kunci(
              "followup",
              <div className="space-y-5">
                <Suspense fallback={<div aria-hidden className="h-[520px] animate-denyut rounded-[20px] bg-subtle" />}>
                  <TabFollowup nomor={nomor} user={user} />
                </Suspense>
                {nomor.jalur === "resmi" && (
                  <Suspense fallback={<div aria-hidden className="h-[420px] animate-denyut rounded-[20px] bg-subtle" />}>
                    <TemplatNomor nomor={nomor} />
                  </Suspense>
                )}
              </div>,
            ),
          },
          {
            id: "koneksi" as const,
            teks: { id: `Sambungan WhatsApp nomor ${nomor.label}.`, en: `The WhatsApp connection of ${nomor.label}.` },
            isi: (
              <div className="space-y-5">
                {/* Staf yang membuka nomor pengguna lain: jalan kembali ke halaman pengguna itu. */}
                {admin && !milikSendiri && nomor.user_id !== null && (
                  <Link href={`/admin/pengguna/${nomor.user_id}`} className="t-lk inline-flex items-center gap-1 text-accent hover:underline">
                    <ChevronLeft className="size-4" aria-hidden /> {t("Kembali ke pengguna", "Back to user")}
                  </Link>
                )}
                {fiturBoleh("bot") && (
                  <div className="kartu-bagian flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                    <div className="min-w-0">
                      <h2 className="t-k">{t("Balasan AI", "AI replies")}</h2>
                      <p className="t-ik mt-1 text-muted">{t("Saat mati, chat tetap masuk tetapi tidak dijawab AI.", "When off, chats still come in but the AI doesn't answer.")}</p>
                    </div>
                    <SaklarAi key={`${nomor.id}-${nomor.bot_aktif}`} id={nomor.id} aktif={nomor.bot_aktif} label={nomor.label} adaKnowledge={adaKnowledge} adaKuota={adaKuota} />
                  </div>
                )}
                {kunci(
                  "nomor",
                  <div className="space-y-5" data-tur="koneksi">
                    {nomor.jalur !== "resmi" && <ConnectionCard id={nomor.id} />}
                    <Suspense fallback={nomor.jalur === "resmi" ? <div aria-hidden className="h-[360px] animate-denyut rounded-[20px] bg-subtle" /> : null}>
                      <KartuJalur nomor={nomor} admin={admin} />
                    </Suspense>
                    {nomor.pengirim_izin && (
                      <Suspense fallback={<div aria-hidden className="h-[200px] animate-denyut rounded-[20px] bg-subtle" />}>
                        <SambunganPengirim nomor={nomor} />
                      </Suspense>
                    )}
                    <LangkahMulai id={nomor.id} adaKnowledge={adaKnowledge} adaKuota={adaKuota} botAktif={!!nomor.bot_aktif && siap} />
                    <PanelSyaratNomor b={b} />
                  </div>,
                )}
                {/* Kesehatan sistem (status mesin AI, galat) hanya untuk staf. */}
                {admin && <PanelSistem botAktif={nomor.bot_aktif && siap ? 1 : 0} total={1} dokumen={dokumen.length} karakter={total} />}
                <div className="kartu-bagian divide-y divide-line">
                  {lihatChat && <HapusSemuaChat numberId={nomor.id} total={ringkasanChat.total_percakapan} />}
                  <HapusNomor id={nomor.id} />
                </div>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}

/** Pelanggan yang dinilai AI hangat/panas; dimuat terpisah (streaming) lewat percakapan_lead_idx. */
async function Prospek({ numberId }: { numberId: number }) {
  const { daftar, adaLagi } = await daftarPercakapan(numberId, { filter: "lead", batas: 10 });
  return <DaftarProspek numberId={numberId} awal={daftar} adaLagiAwal={adaLagi} />;
}

/**
 * Tab Follow-up: dimuat terpisah (streaming) supaya halaman nomor tidak menunggu query follow-up. Nomor CS ChatGerCep
 * diatur dari panel admin, jadi di sini hanya diberi keterangan.
 */
async function TabFollowup({ nomor, user }: { nomor: Nomor; user: Pick<User, "id" | "email" | "peran"> }) {
  const { t } = await teksHalaman();
  if ((await nomorCsChatGercep()).has(nomor.id))
    return (
      <div className="card p-6 text-[15px] text-muted">
        {t("Follow-up nomor CS ChatGerCep diatur dari panel admin (Follow-up WA).", "Follow-up for the ChatGerCep CS number is managed from the admin panel (WA Follow-up).")}
      </div>
    );
  const [status, daftar] = await Promise.all([statusUsaha(nomor), daftarUsaha(nomor.id)]);
  // Belum diaktifkan: pemilik akun meminta lewat WhatsApp developer. Developer yang membuka nomor ini langsung ke saklarnya.
  const akun = nomor.user_id === user.id ? user.email : `#${nomor.user_id}`;
  const pesan = t(
    `Halo ${MEREK}, saya mau minta fitur Follow-up otomatis diaktifkan.\nAkun: ${akun}${nomor.wa_id ? `\nNomor WhatsApp: +${nomor.wa_id}` : ""}`,
    `Hi ${MEREK}, I'd like automatic Follow-up enabled.\nAccount: ${akun}${nomor.wa_id ? `\nWhatsApp number: +${nomor.wa_id}` : ""}`,
  );
  return (
    <PanelFollowup
      numberId={nomor.id}
      status={status}
      daftar={daftar}
      kini={sekarang()}
      urlMinta={`https://wa.me/${NOMOR_WA_DEVELOPER}?text=${encodeURIComponent(pesan)}`}
      urlSaklar={user.peran === "developer" && nomor.user_id !== null ? `/admin/pengguna/${nomor.user_id}#pengaturan` : null}
    />
  );
}

/** Tab Funnel: rekap 30 hari + halaman pertama kontak, dimuat terpisah (streaming) supaya halaman nomor tidak menunggu. */
async function TabFunnel({ nomor, aktif }: { nomor: Nomor; aktif: boolean }) {
  const sejak = awalPeriode(30);
  const [rekap, { daftar, adaLagi }] = await Promise.all([rekapFunnel(nomor.id, sejak), daftarFunnel(nomor.id, { sejak })]);
  return <PanelFunnel numberId={nomor.id} nama={namaTahap(nomor.funnel_nama)} aktif={aktif} awal={{ rekap, daftar, adaLagi }} />;
}

/**
 * Kartu jalur WhatsApp resmi (Cloud API Meta) di tab Koneksi. Nomor Baileys milik pengguna biasa dengan kebijakan admin
 * "Baileys saja" tidak memicu query apa pun selain membaca setelan (dari memo).
 */
async function KartuJalur({ nomor, admin }: { nomor: Nomor; admin: boolean }) {
  if (!fiturBoleh("wa.resmi") && !admin) return null;
  const { kebijakanJalur, statusResmi } = await import("@/lib/wa-resmi");
  let boleh = admin;
  if (!boleh && nomor.jalur !== "resmi" && (await kebijakanJalur()) !== "baileys") {
    const { akunBerlangganan } = await import("@/lib/followup-usaha");
    boleh = await akunBerlangganan(nomor.user_id);
  }
  if (!boleh && nomor.jalur !== "resmi") return null;
  return <PanelJalurResmi numberId={nomor.id} awal={await statusResmi(nomor.id)} boleh={boleh} />;
}

/** Kunci untuk aplikasi pengirim template (LEADS): fitur internal, hanya dirender bila developer mengizinkan akun ini. Satu query lewat primary key. */
async function SambunganPengirim({ nomor }: { nomor: Nomor }) {
  const { statusKunciLuar } = await import("@/lib/konteks-luar");
  return <KartuPengirim numberId={nomor.id} awal={await statusKunciLuar(nomor.id)} resmi={nomor.jalur === "resmi"} kini={sekarang()} />;
}

/**
 * "Jangan balas kontak yang tersimpan di HP": dimuat terpisah (streaming). Nomor yang fiturnya belum pernah dinyalakan
 * tidak punya baris kontak, jadi tiga query-nya hanya menyentuh indeks kosong.
 */
async function KartuKontak({ nomor, turSudah }: { nomor: Nomor; turSudah: boolean }) {
  const resmi = nomor.jalur === "resmi";
  const [ringkasan, tetap, semua] = await Promise.all([ringkasanKontak(nomor.id), daftarKontak(nomor.id, { tetap: true }), daftarKontak(nomor.id)]);
  return (
    <PanelKontak
      key={`${nomor.abaikan_kontak}`}
      numberId={nomor.id}
      aktif={nomor.abaikan_kontak}
      resmi={resmi}
      ringkasan={ringkasan}
      tetapAwal={tetap.daftar}
      daftarAwal={semua.daftar}
      adaLagiAwal={semua.adaLagi}
      turSudah={turSudah}
    />
  );
}

/** Template Meta untuk follow-up di luar jendela 24 jam (hanya nomor resmi). */
async function TemplatNomor({ nomor }: { nomor: Nomor }) {
  const { daftarTemplat } = await import("@/lib/wa-resmi");
  return <PanelTemplatWa numberId={nomor.id} awal={await daftarTemplat(nomor.id)} contohUsaha={nomor.nama_wa || nomor.label} />;
}

function Kerangka() {
  return (
    <div className="space-y-8" aria-hidden>
      <div className="space-y-2.5">
        <div className="h-9 w-64 animate-denyut rounded-lg bg-subtle" />
        <div className="h-5 w-96 max-w-full animate-denyut rounded bg-subtle" />
      </div>
      <div className="h-[520px] animate-denyut rounded-[20px] bg-subtle/70" />
    </div>
  );
}
