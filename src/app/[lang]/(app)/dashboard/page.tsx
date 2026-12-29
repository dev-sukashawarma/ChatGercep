import { Suspense, cache } from "react";
import { connection } from "next/server";
import { BukuIsi, RobotIsi, TrendingDown, TrendingUp, UserIsi } from "@/components/ikon";
import { BannerGagalBayar, BannerKuota } from "@/components/banner-akun";
import { BannerSambungan } from "@/components/banner-sambungan";
import { DaftarMenunggu } from "@/components/daftar-menunggu";
import { TUR_DASHBOARD } from "@/components/isi-tur";
import { TurTampilan } from "@/components/tur-tampilan";
import { BatangHari, Cincin, KartuGrafik, KartuProspek } from "@/components/kartu-grafik";
import { KotakKlaimVoucher } from "@/components/klaim-voucher";
import { Maskot } from "@/components/maskot/maskot";
import { MulaiDariNol } from "@/components/mulai-dari-nol";
import { KepalaHalaman, TautanPanah } from "@/components/pola";
import { PeringatanAi } from "@/components/ringkasan-langsung";
import { SaklarAi } from "@/components/saklar-ai";
import { SemuaNomor } from "@/components/semua-nomor";
import { TeksStatusAi } from "@/components/teks-status-ai";
import { TurOtomatis } from "@/components/tur";
import type { T } from "@/lib/bahasa";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { angka } from "@/lib/format";
import { hakAkunSekali, sisaKuotaAi, syaratBotTerpenuhi } from "@/lib/langganan";
import { daftarMenunggu } from "@/lib/menunggu";
import { fiturBoleh } from "@/lib/mesin/lisensi";
import { nomorPilihan } from "@/lib/nomor-pilihan";
import { type Nomor, statHarian, tanggalWib } from "@/lib/numbers";
import { turSelesai } from "@/lib/pengguna";
import { staf } from "@/lib/peran";
import { requireUser } from "@/lib/session";
import { angkaBeranda } from "@/lib/stat-periode";
import { nomorBerisi, topikNomor } from "@/lib/topik-nomor";
import { topikKosong } from "@/lib/topik-usaha";
import { deretHarian, hariTerakhir, persen } from "@/lib/tren";
import { voucherBelumDiklaimEmail } from "@/lib/voucher";

const HARI = { id: new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "short" }), en: new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short" }) };

/** Sapaan menurut jam WIB. */
function salam(t: T): string {
  const jam = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hour12: false }).format(new Date())) % 24;
  if (jam >= 4 && jam < 11) return t("Selamat pagi", "Good morning");
  if (jam >= 11 && jam < 15) return t("Selamat siang", "Good afternoon");
  if (jam >= 15 && jam < 18) return t("Selamat sore", "Good afternoon");
  return t("Selamat malam", "Good evening");
}

/** Beranda nomor yang dipilih di sidebar: kabar hari ini dalam tiga kartu, siapa yang harus dijawab, dan satu saran. */
export default function Beranda() {
  return (
    <Suspense fallback={<KerangkaBeranda />}>
      <Isi />
    </Suspense>
  );
}

async function BannerVoucherDashboard() {
  const user = await requireUser();
  if (staf(user.peran)) return null;
  const voucherEmail = await voucherBelumDiklaimEmail(user.email);
  if (voucherEmail.length === 0) return null;
  return <KotakKlaimVoucher voucherEmail={voucherEmail} ringkas />;
}

/** Pemberitahuan yang memang ada saja (tagihan gagal, kuota, voucher, AI mati); keadaan biasa tidak menampilkan apa pun. */
function Kabar({ id }: { id?: number }) {
  return (
    <div className="space-y-4 not-empty:mb-6">
      <Suspense fallback={null}>
        <BannerGagalBayar />
      </Suspense>
      <Suspense fallback={null}>
        <BannerKuota denganGagalBayar />
      </Suspense>
      <Suspense fallback={null}>
        <BannerVoucherDashboard />
      </Suspense>
      <PeringatanAi />
      {id !== undefined && <BannerSambungan id={id} />}
    </div>
  );
}

/** Angka tujuh hari semua nomor di akun (satu query lewat primary key stats), untuk daftar nomor dan maskot. */
const semuaNomorAkun = cache(async (userId: number, nomor: Nomor[]) => {
  const hari = hariTerakhir(tanggalWib(), 7);
  const [stat, berisi] = await Promise.all([statHarian(hari[0], { userId }), nomorBerisi(nomor.map((n) => n.id))]);
  return {
    tren: deretHarian(hari, stat),
    daftar: nomor.map((n) => {
      const d = deretHarian(hari, stat.filter((s) => s.number_id === n.id));
      return { id: n.id, label: n.label, bot_aktif: n.bot_aktif, adaKnowledge: berisi.has(n.id), tren: d.map((x) => x.masuk), dibalas: d[d.length - 1].dibalas };
    }),
  };
});

async function MaskotBeranda({ user, nama, nomor }: { user: { id: number; peran: string }; nama: string; nomor: Nomor[] }) {
  const [{ tren, daftar }, hak, sisa] = await Promise.all([semuaNomorAkun(user.id, nomor), hakAkunSekali(user), sisaKuotaAi(user.id)]);
  const kini = tren[tren.length - 1];
  const lalu = tren[tren.length - 2];
  return (
    <Maskot
      tur={{ nama: "dashboard", langkah: TUR_DASHBOARD }}
      data={{
        jenis: "pengguna",
        nama,
        hariIni: { masuk: kini.masuk, dibalas: kini.dibalas },
        kemarin: { masuk: lalu.masuk, dibalas: lalu.dibalas },
        pekan: { masuk: tren.reduce((a, x) => a + x.masuk, 0), dibalas: tren.reduce((a, x) => a + x.dibalas, 0) },
        nomor: daftar.map((n) => ({ id: n.id, label: n.label, botAktif: n.bot_aktif, knowledge: n.adaKnowledge })),
        kuota: { aktif: !(hak.sampai === null && hak.balasan === 0), sisa, batas: hak.balasan },
      }}
    />
  );
}

async function Isi() {
  await connection();
  const [user, { b, t }] = await Promise.all([requireUser(), teksHalaman()]);
  const { nomor, pilihan: n } = await nomorPilihan(user.id);
  const nama = (user.nama || user.email.split("@")[0]).split(/\s+/)[0];
  const judul = (
    <>
      {salam(t)}, <span data-analitik-privat>{nama}</span>
    </>
  );
  if (!n) {
    const tur = await turSelesai(user.id);
    return (
      <>
        <TurOtomatis nama="dashboard" langkah={TUR_DASHBOARD} sudah={tur.includes("dashboard")} />
        <Kabar />
        <KepalaHalaman judul={judul} teks={t("Tiga langkah lagi sampai AI membalas pelanggan Anda.", "Three steps until the AI replies to your customers.")} />
        <MulaiDariNol />
        <Suspense fallback={null}>
          <MaskotBeranda user={user} nama={nama} nomor={nomor} />
        </Suspense>
      </>
    );
  }

  // Semua angka diagregasi di database dan diambil bersamaan; nomornya dari cache memori.
  const [a, menunggu, { topik, terisi: adaKnowledge }, tur, sisaAi, semua] = await Promise.all([angkaBeranda(n.id, tanggalWib()), fiturBoleh("percakapan") ? daftarMenunggu([n.id]) : null, topikNomor(n.id), turSelesai(user.id), sisaKuotaAi(user.id), nomor.length > 1 ? semuaNomorAkun(user.id, nomor) : null]);
  const kini = a.chat[a.chat.length - 1].jumlah;
  const beda = kini - a.chat[a.chat.length - 2].jumlah;
  const dijawab = a.ai + a.admin;
  const adaKuota = syaratBotTerpenuhi(true, sisaAi);
  const membalas = n.bot_aktif && adaKnowledge && adaKuota;
  const kosong = topikKosong(topik);

  return (
    <>
      <TurOtomatis nama="dashboard" langkah={TUR_DASHBOARD} sudah={tur.includes("dashboard")} />
      <TurTampilan />
      <Kabar id={n.id} />
      <KepalaHalaman
        judul={judul}
        teks={<TeksStatusAi id={n.id} membalas={membalas} />}
        aksi={<SaklarAi key={n.id} id={n.id} aktif={n.bot_aktif} label={n.label} adaKnowledge={adaKnowledge} adaKuota={adaKuota} />}
      />
      <div className="space-y-5">
        <section aria-label={t("Kabar hari ini", "Today at a glance")} data-tur="ringkasan" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <KartuGrafik
            judul={t("Chat masuk hari ini", "Chats in today")}
            nilai={angka(kini, b)}
            kanan={
              beda !== 0 && (
                <span className={`t-lm inline-flex items-center gap-1 rounded-lg py-1 pr-2 pl-1.5 whitespace-nowrap ${beda > 0 ? "bg-accent-soft text-accent-hover" : "bg-subtle text-muted"}`}>
                  {beda > 0 ? <TrendingUp className="size-4" aria-hidden /> : <TrendingDown className="size-4" aria-hidden />}
                  {beda > 0 ? "+" : "−"}
                  {angka(Math.abs(beda), b)} {t("dari kemarin", "vs yesterday")}
                </span>
              )
            }
          >
            <BatangHari b={b} label={t("Chat masuk 7 hari terakhir", "Chats in, last 7 days")} data={a.chat.map((x) => ({ l: HARI[b].format(new Date(`${x.tanggal}T00:00:00Z`)).replace(".", ""), v: x.jumlah }))} />
          </KartuGrafik>
          <KartuGrafik
            latar="hijau"
            judul={t("Sudah dijawab", "Answered")}
            nilai={angka(dijawab, b)}
            warnaNilai="text-accent-hover"
            ket={t(`dari ${angka(kini)} chat`, `of ${angka(kini, b)} ${kini === 1 ? "chat" : "chats"}`)}
            kanan={<Cincin persen={persen(dijawab, kini)} label={t("Persentase chat hari ini yang sudah dijawab", "Share of today's chats answered")} />}
          >
            <p className="t-ik flex flex-wrap items-center gap-x-5 gap-y-1 text-muted">
              <span className="flex items-center gap-2">
                <RobotIsi className="size-[18px] text-accent" aria-hidden /> <b className="t-ln text-fg">{angka(a.ai, b)}</b> {t("oleh AI", "by the AI")}
              </span>
              <span className="flex items-center gap-2">
                <UserIsi className="size-[18px] text-kunyit-tua" aria-hidden /> <b className="t-ln text-fg">{angka(a.admin, b)}</b> {t("oleh Anda", "by you")}
              </span>
            </p>
          </KartuGrafik>
          <KartuProspek b={b} hot={a.hot} warm={a.warm} cold={a.cold} beli={a.beli} className="md:max-xl:col-span-2" />
        </section>

        {menunggu && <DaftarMenunggu key={n.id} daftar={menunggu} />}

        {adaKnowledge && kosong && (
          <div className="flex items-center gap-3.5 rounded-[14px] bg-santan px-5 py-4">
            <BukuIsi className="size-[22px] shrink-0 text-kunyit-tua" aria-hidden />
            <p className="t-in min-w-0 flex-1">{t(`AI belum tahu ${kosong.label.id.toLowerCase()}.`, `The AI doesn't know your ${kosong.label.en.toLowerCase()} yet.`)}</p>
            <TautanPanah href={`/nomor/${n.id}#knowledge`} data-analitik="Beranda: isi topik kosong">
              {t("Isi sekarang", "Add it now")}
            </TautanPanah>
          </div>
        )}

        {semua && <SemuaNomor nomor={semua.daftar} dipilih={n.id} adaKuota={adaKuota} />}
      </div>
      <Suspense fallback={null}>
        <MaskotBeranda user={user} nama={nama} nomor={nomor} />
      </Suspense>
    </>
  );
}

function KerangkaBeranda() {
  return (
    <div aria-hidden>
      <div className="mb-8 space-y-2">
        <div className="h-9 w-72 max-w-full animate-denyut rounded-lg bg-subtle" />
        <div className="h-5 w-64 animate-denyut rounded bg-subtle" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div className="h-[212px] animate-denyut rounded-[20px] bg-santan" />
        <div className="h-[212px] animate-denyut rounded-[20px] bg-accent-soft/60" />
        <div className="h-[212px] animate-denyut rounded-[20px] border-[1.5px] border-line md:max-xl:col-span-2" />
      </div>
      <div className="mt-5 h-7 w-64 animate-denyut rounded bg-subtle" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-20 animate-denyut border-b border-line" />
      ))}
    </div>
  );
}
