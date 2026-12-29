import { Suspense } from "react";
import type { Metadata } from "next";
import { CheckCircle2, Clock, ShieldAlert, XCircle } from "@/components/ikon";
import { BarisBatang, KartuGrafik } from "@/components/kartu-grafik";
import { JudulBagian, KepalaHalaman, Pemberitahuan } from "@/components/pola";
import { hitungKomisiPaket, labelKomisiPaket, namaBankTampil, ringkasanAfiliasiUser } from "@/lib/afiliasi";
import type { JenisKomisi } from "@/lib/afiliasi-def";
import type { T } from "@/lib/bahasa";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { asalAplikasi } from "@/lib/batas";
import { angka, uang, waktuSingkatWib } from "@/lib/format";
import { kursUsd } from "@/lib/kurs";
import { daftarPaket } from "@/lib/langganan";
import { MEREK } from "@/lib/merek";
import { customTampil, paketCustom } from "@/lib/paket-custom";
import { requireUser } from "@/lib/session";
import { MASA_ID, MASA_EN } from "@/lib/jaminan-def";
import { FormGabungAfiliasi, FormTarikKomisi, KartuTautanReferral } from "./form-afiliasi";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await teksHalaman();
  return { title: `${t("Program Afiliasi", "Affiliate Program")} · ${MEREK}` };
}

const BADGE_PENARIKAN = (t: T): Record<string, { label: string; kelas: string }> => ({
  menunggu: { label: t("Menunggu diproses", "Pending"), kelas: "bg-kunyit-soft text-kunyit-tua" },
  selesai: { label: t("Sudah ditransfer", "Paid out"), kelas: "bg-accent-soft text-accent-hover" },
  ditolak: { label: t("Ditolak (Saldo kembali)", "Rejected (balance returned)"), kelas: "bg-danger-soft text-danger" },
});

async function IsiAfiliasi() {
  const [user, { b, t, href }] = await Promise.all([requireUser(), teksHalaman()]);
  const [data, daftarPkt, custom, asal, kurs] = await Promise.all([
    ringkasanAfiliasiUser(user.id),
    daftarPaket(),
    paketCustom(),
    asalAplikasi(),
    b === "en" ? kursUsd() : Promise.resolve(undefined),
  ]);
  const u = (rp: number) => uang(rp, b, kurs);
  const hari = (n: number) => t(`${n} hari`, `${n} ${n === 1 ? "day" : "days"}`);
  /** Acuan komisi tercatat: "10%" atau nominal tetap (versi Indonesia memakai labelKomisiPaket apa adanya). */
  const labelKomisi = (jenis: JenisKomisi, nilai: number) =>
    b === "en" ? (nilai <= 0 ? "No commission" : jenis === "persen" ? `${nilai}%` : u(nilai)) : labelKomisiPaket(jenis, nilai);

  const semuaPaket = [
    ...daftarPkt.filter((p) => p.harga > 0),
    ...(customTampil(custom) && custom.harga > 0
      ? [
          {
            id: -1,
            kode: "_custom",
            nama: custom.nama,
            harga: custom.harga,
            durasi_hari: custom.durasi_hari,
            kuota_nomor: custom.kuota_nomor,
            kuota_balasan: custom.kuota_balasan,
            deskripsi: custom.deskripsi,
            aktif: true,
            unggulan: false,
            urutan: 9999,
            komisi_jenis: custom.komisi_jenis,
            komisi_nilai: custom.komisi_nilai,
          },
        ]
      : []),
  ];

  const { pengaturan, profil } = data;

  // Baris komisi per paket (dipakai calon afiliator maupun yang sudah terdaftar).
  const barisKomisi = (
    <ul>
      {semuaPaket.map((p) => {
        const nominal = hitungKomisiPaket(p.harga, p.komisi_jenis, p.komisi_nilai);
        return (
          <li key={p.id} className="flex min-h-[76px] items-center justify-between gap-3 border-b border-line py-3">
            <div className="min-w-0">
              <p className="t-lb">{p.nama}</p>
              <p className="t-ik text-muted tabular-nums">{t(`Harga paket Rp${angka(p.harga)} / ${p.durasi_hari} hari`, `Plan price ${u(p.harga)} / ${hari(p.durasi_hari)}`)}</p>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              {nominal > 0 ? (
                <>
                  <p className="t-lb text-accent">+{u(nominal)}</p>
                  {p.komisi_jenis === "persen" && <p className="t-im text-muted">{t(`(${p.komisi_nilai}% dari harga)`, `(${p.komisi_nilai}% of the price)`)}</p>}
                </>
              ) : (
                <p className="t-ik text-muted">{t("Tanpa komisi", "No commission")}</p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );

  // 1. Belum bergabung -> penjelasan singkat, formulir, lalu komisi per paket
  if (!profil) {
    const langkah = [
      [t("Bagikan Tautan Unik", "Share Your Unique Link"), t(
                  "Sistem membuat kode referral acak otomatis untuk akun Anda yang siap langsung dibagikan ke calon pelanggan.",
                  "We automatically generate a random referral code for your account, ready to share with potential customers.",
                )],
      [t("Komisi Masuk Otomatis", "Commission Added Automatically"), t(
                  "Begitu pembayaran paket pelanggan referral lunas, komisi langsung dihitung dan ditambahkan ke saldo Anda sesuai ketentuan aplikasi.",
                  "As soon as a referred customer's plan payment is complete, the commission is calculated and added to your balance under the program terms.",
                )],
      [t("Tarik ke Bank / E-Wallet", "Withdraw to Bank / E-Wallet"), t(
                  `Ajukan pencairan kapan saja setelah mencapai minimal Rp${angka(pengaturan.minTarik)}.`,
                  `Request a payout any time once you reach the ${u(pengaturan.minTarik)} minimum.`,
                )],
    ];
    return (
      <div className="space-y-10">
        <section>
          <JudulBagian judul={t("Bagikan tautan, dapatkan komisi dari setiap pembelian paket", "Share your link, earn commission on every plan purchase")} />
          <p className="t-in max-w-2xl text-muted">
              {t(
                "Daftar menjadi afiliator hanya dalam 1 langkah. Setiap kali ada pelanggan baru yang mendaftar lewat tautan Anda dan membeli paket langganan, komisi langsung masuk otomatis ke saldo Anda",
                "Become an affiliate in just 1 step. Every time a new customer signs up through your link and buys a subscription plan, the commission is added to your balance automatically",
              )}{" "}
              {pengaturan.siklus === "berulang"
                ? t("(berlaku juga saat perpanjangan paket sesuai pengaturan admin).", "(renewals count too, as set by the admin).")
                : t(
                    "pada pembelian paket mereka (1 kali per pelanggan referral sesuai ketentuan pihak aplikasi).",
                    "on their plan purchase (once per referred customer, under the program terms).",
                  )}
          </p>
          <ol className="mt-4">
            {langkah.map(([judul, isi], i) => (
              <li key={judul} className="flex min-h-20 items-center gap-4 border-b border-line py-3">
                <span aria-hidden className="t-lk grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-hover">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="t-lb">{judul}</p>
                  <p className="t-in text-muted">{isi}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <JudulBagian
            judul={t("Formulir Pendaftaran Afiliasi", "Affiliate Sign-up Form")}
            teks={
              pengaturan.persetujuan === "otomatis"
                ? t("Langsung aktif setelah disimpan tanpa perlu menunggu verifikasi.", "Active right after you save, no verification wait.")
                : t("Pendaftaran akan ditinjau dan diaktifkan oleh admin.", "Your application will be reviewed and activated by the admin.")
            }
          />
          <div className="mt-2">
            {pengaturan.aktif ? (
              <FormGabungAfiliasi />
            ) : (
              <p className="t-in rounded-[14px] bg-santan px-5 py-4 text-muted">
                {t("Pendaftaran program afiliasi baru sedang ditutup sementara oleh admin.", "New affiliate sign-ups are temporarily closed by the admin.")}
              </p>
            )}
          </div>
        </section>

        <section>
          <JudulBagian
            className="pb-2"
            judul={t("Rincian Komisi per Paket", "Commission per Plan")}
            teks={
              <>
                {t("Ketentuan komisi saat ini:", "Current commission terms:")}{" "}
                <strong className="t-ln text-fg">
                  {pengaturan.siklus === "berulang"
                    ? t("Berulang setiap pembelian / perpanjangan", "Recurring on every purchase / renewal")
                    : t("1x per pelanggan referral yang membeli paket", "Once per referred customer who buys a plan")}
                </strong>
              </>
            }
          />
          {barisKomisi}
          <p className="t-im mt-3 text-muted">
              {t(
                "* Besaran komisi per paket, siklus pemberian komisi, serta proses pencairan saldo dapat diatur sewaktu-waktu oleh admin dan mengikuti ketentuan dari pihak aplikasi.",
                "* Commission amounts per plan, the commission cycle, and the payout process may be changed by the admin at any time and follow the program terms.",
              )}
              {b === "en" && " Amounts in USD are approximate; commissions are credited and paid out in Indonesian rupiah (IDR)."}
          </p>
        </section>
      </div>
    );
  }

  // 2. Sudah terdaftar
  const tautanUtama = `${asal}${href(`/?ref=${encodeURIComponent(profil.kode)}`)}`;
  const tautanDaftar = `${asal}${href(`/daftar?ref=${encodeURIComponent(profil.kode)}`)}`;
  const badge = BADGE_PENARIKAN(t);
  const waktu = (d: number) => waktuSingkatWib(d, undefined, b);

  const saldo = profil.saldo - data.tertahan;
  const persenTarik = pengaturan.minTarik > 0 ? Math.max(0, Math.min(100, Math.round((saldo / pengaturan.minTarik) * 100))) : 100;
  const angkaBesar = (teks: string) => (teks.length > 11 ? <span className="t-h">{teks}</span> : teks);

  return (
    <div className="space-y-10">
      {profil.status === "menunggu" && (
        <Pemberitahuan
          ikon={<Clock aria-hidden />}
          judul={t("Menunggu Persetujuan Admin", "Awaiting Admin Approval")}
          teks={t(
            "Pendaftaran afiliasi Anda sedang ditinjau oleh admin. Tautan Anda akan langsung aktif mencatat komisi begitu disetujui.",
            "Your affiliate application is being reviewed by the admin. Your link will start tracking commissions as soon as it's approved.",
          )}
        />
      )}

      {profil.status === "nonaktif" && (
        <Pemberitahuan
          jenis="merah"
          ikon={<ShieldAlert aria-hidden />}
          judul={t("Akun Afiliasi Dinonaktifkan", "Affiliate Account Deactivated")}
          teks={t(
            "Status afiliasi Anda sedang dinonaktifkan oleh admin. Hubungi admin untuk informasi lebih lanjut.",
            "Your affiliate status has been deactivated by the admin. Contact the admin for more information.",
          )}
        />
      )}

      <KartuTautanReferral
        tautanUtama={tautanUtama}
        tautanDaftar={tautanDaftar}
        kode={profil.kode}
        bankNama={profil.bank_nama}
        bankNomor={profil.bank_nomor}
        bankPemilik={profil.bank_pemilik}
      />

      {/* Metrik Utama */}
      <section aria-label={t("Statistik Afiliasi", "Affiliate statistics")} className="grid gap-4 lg:grid-cols-3">
        <KartuGrafik
          latar="hijau"
          judul={t("Saldo Bisa Ditarik", "Available Balance")}
          nilai={angkaBesar(u(saldo))}
          warnaNilai="text-accent"
          ket={
            data.sedangMenungguCair > 0
              ? t(`Rp${angka(data.sedangMenungguCair)} sedang diproses cair`, `${u(data.sedangMenungguCair)} payout in progress`)
              : t(`Sudah dicairkan Rp${angka(profil.total_ditarik)}`, `${u(profil.total_ditarik)} paid out so far`)
          }
        >
          <p className="t-im mb-2 text-muted">{t(`Minimal tarik Rp${angka(pengaturan.minTarik)}`, `Minimum payout ${u(pengaturan.minTarik)}`)}</p>
          <div aria-hidden className="h-3 overflow-hidden rounded-md bg-surface">
            <span className="block h-full rounded-md bg-accent" style={{ width: `${persenTarik}%` }} />
          </div>
        </KartuGrafik>

        <KartuGrafik
          latar="santan"
          judul={t("Total Komisi Diperoleh", "Total Commission Earned")}
          nilai={angkaBesar(u(profil.total_komisi))}
          ket={pengaturan.siklus === "berulang" ? t("Komisi berulang tiap perpanjangan", "Recurring commission on every renewal") : t("Komisi pembelian pertama", "First-purchase commission")}
        >
          {data.tertahan > 0 && (
            <p className="t-ik text-kunyit-tua tabular-nums">
              {t(`+ Rp${angka(data.tertahan)} tertahan ${MASA_ID} (masa jaminan uang kembali pembeli)`, `+ ${u(data.tertahan)} on hold for ${MASA_EN} (buyer's money-back guarantee period)`)}
            </p>
          )}
          <p className="t-ik text-muted tabular-nums">
            {t(
              `${data.riwayatKomisi.length} transaksi komisi tercatat`,
              `${data.riwayatKomisi.length} commission ${data.riwayatKomisi.length === 1 ? "transaction" : "transactions"} recorded`,
            )}
          </p>
        </KartuGrafik>

        <KartuGrafik latar="putih" judul={t("Dari klik sampai beli", "From click to purchase")}>
          <BarisBatang
            b={b}
            data={[
              { nama: t("Klik tautan", "Link clicks"), nilai: profil.klik, warna: "#3a5ba6" },
              { nama: t("Akun daftar", "Sign-ups"), nilai: data.totalPendaftar, warna: "#e5a41c" },
              { nama: t("Pembeli", "Buyers"), nilai: data.totalPembeli, warna: "#0a7a58" },
            ]}
          />
        </KartuGrafik>
      </section>

      <FormTarikKomisi
        saldo={saldo}
        minTarik={pengaturan.minTarik}
        sedangMenunggu={data.sedangMenungguCair}
        bankNama={profil.bank_nama}
        bankNomor={profil.bank_nomor}
        bankPemilik={profil.bank_pemilik}
        kurs={kurs}
      />

      <section>
        <JudulBagian className="pb-2" judul={t("Riwayat Komisi Masuk", "Commission History")} teks={t("Otomatis tercatat saat referral Anda melunasi paket.", "Recorded automatically when your referral pays for a plan.")} />
        {data.riwayatKomisi.length === 0 ? (
          <p className="t-in border-b border-line py-8 text-center text-muted">
            {t("Belum ada komisi masuk. Bagikan tautan afiliasi Anda untuk mulai menghasilkan komisi.", "No commission yet. Share your affiliate link to start earning.")}
          </p>
        ) : (
          <ul data-analitik-privat>
            {data.riwayatKomisi.map((k) => (
              <li key={k.id} className="flex min-h-[76px] items-center justify-between gap-3 border-b border-line py-3">
                <div className="min-w-0">
                  <p className="t-lb truncate">
                    {t(`Paket ${k.nama_paket}`, `${k.nama_paket} plan`)} · <span className="text-muted">{k.referred_email}</span>
                  </p>
                  <p className="t-ik text-muted tabular-nums">
                    {waktu(k.created_at)} · {t(`Pembelian Rp${angka(k.jumlah_bayar)}`, `Purchase ${u(k.jumlah_bayar)}`)} ({labelKomisi(k.komisi_jenis, k.komisi_acuan)})
                  </p>
                </div>
                <span className="t-lb shrink-0 text-accent tabular-nums">+{u(k.nominal)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <JudulBagian className="pb-2" judul={t("Riwayat Penarikan Dana", "Payout History")} teks={t("Status pencairan saldo komisi ke rekening Anda.", "Status of commission payouts to your account.")} />
        {data.riwayatPenarikan.length === 0 ? (
          <p className="t-in border-b border-line py-8 text-center text-muted">{t("Belum ada riwayat penarikan komisi.", "No payouts yet.")}</p>
        ) : (
          <ul data-analitik-privat>
            {data.riwayatPenarikan.map((p) => {
              const infoStatus = badge[p.status] ?? badge.menunggu;
              return (
                <li key={p.id} className="flex min-h-[76px] flex-wrap items-center justify-between gap-3 border-b border-line py-3">
                  <div className="min-w-0">
                    <p className="t-lb tabular-nums">
                      {u(p.nominal)}{" "}
                      <span className="t-in text-muted">
                        → {namaBankTampil(p.bank_nama)} {p.bank_nomor}
                      </span>
                    </p>
                    <p className="t-ik text-muted">
                      {t(`Diajukan ${waktu(p.dibuat)}`, `Requested ${waktu(p.dibuat)}`)}
                      {p.diproses ? t(` · Diproses ${waktu(p.diproses)}`, ` · Processed ${waktu(p.diproses)}`) : ""}
                      {p.referensi ? ` · Ref: ${p.referensi}` : ""}
                      {p.catatan ? ` · ${p.catatan}` : ""}
                    </p>
                  </div>
                  <span className={`t-lm inline-flex h-7 items-center gap-1 rounded-lg px-2.5 ${infoStatus.kelas}`}>
                    {p.status === "selesai" ? (
                      <CheckCircle2 className="size-4" aria-hidden />
                    ) : p.status === "ditolak" ? (
                      <XCircle className="size-4" aria-hidden />
                    ) : (
                      <Clock className="size-4" aria-hidden />
                    )}
                    {infoStatus.label}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <JudulBagian
          className="pb-2"
          judul={t("Besaran Komisi per Paket", "Commission per Plan")}
          teks={t("Komisi yang Anda terima setiap kali referral membeli paket di bawah ini.", "The commission you earn each time a referral buys one of the plans below.")}
        />
        {barisKomisi}
        <p className="t-im mt-3 text-muted">
            {b === "en"
              ? `* Commission amounts per plan, the commission cycle (${pengaturan.siklus === "berulang" ? "recurring" : "once per customer"}), and payouts are set by the admin and follow the program terms. Amounts in USD are approximate; commissions are credited and paid out in Indonesian rupiah (IDR).`
              : `* Besaran komisi per paket, siklus komisi (${pengaturan.siklus === "berulang" ? "berulang" : "1 kali per pelanggan"}), serta pencairan saldo diatur oleh admin dan mengikuti ketentuan dari pihak aplikasi.`}
        </p>
      </section>
    </div>
  );
}

export default async function HalamanAfiliasi() {
  const { t } = await teksHalaman();
  return (
    <div>
      <KepalaHalaman
        judul={t("Program Afiliasi & Komisi", "Affiliate Program & Commissions")}
        teks={t(
          "Rekomendasikan layanan ini kepada pemilik usaha lain dan dapatkan komisi dari setiap pembelian paket.",
          "Recommend this service to other business owners and earn commission on every plan purchase.",
        )}
      />
      <Suspense fallback={<div aria-hidden className="h-96 animate-denyut rounded-[20px] bg-subtle" />}>
        <IsiAfiliasi />
      </Suspense>
    </div>
  );
}
