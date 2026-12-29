import Link from "@/components/link";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { angka, tanggal } from "@/lib/format";
import { balasanTerpakai, hakAkunSekali } from "@/lib/langganan";
import { nomorMilik } from "@/lib/numbers";
import { requireUser } from "@/lib/session";
import { tingkatPaket } from "@/lib/tingkat-paket";
import { sekarang } from "@/lib/db";
import { Cincin, KartuGrafik } from "./kartu-grafik";
import { LencanaPaket } from "./lencana-paket";
import { JudulBagian, kelasBaris } from "./pola";
import { Meter } from "./stat";
import { MASA_ID, MASA_EN_ADJ } from "@/lib/jaminan-def";

/**
 * Paket aktif, pemakaian kuota balasan AI, dan kuota nomor. Di halaman Langganan tampil sebagai tiga kartu bergambar;
 * `tautan` (Akun saya) menampilkannya sebagai baris dengan tombol ke halaman Langganan.
 */
export async function KartuLangganan({ tautan = false }: { tautan?: boolean }) {
  const [user, { b, t }] = await Promise.all([requireUser(), teksHalaman()]);
  const hak = await hakAkunSekali(user);
  const [terpakai, nomor] = await Promise.all([hak.balasan === null ? Promise.resolve(0) : balasanTerpakai(user.id, hak.periodeMulai), nomorMilik(user.id)]);
  const persenBalasan = hak.balasan ? Math.min(100, Math.round((terpakai / hak.balasan) * 100)) : 0;
  const berakhir = hak.percobaanBerakhir;
  // Tanpa free trial: akun yang belum (atau tidak lagi) berlangganan, AI tidak membalas pelanggan.
  const tanpaPaket = hak.sampai === null && hak.balasan === 0 && hak.paket !== "Admin";
  const habis = !tanpaPaket && (berakhir || (hak.balasan !== null && terpakai >= hak.balasan));
  const tipis = !habis && !tanpaPaket && hak.balasan !== null && persenBalasan >= 80;
  const kini = sekarang();
  const namaPaket = hak.paket === "Gratis" ? t("Gratis", "Free") : hak.paket;
  const lencana = hak.sampai ? <LencanaPaket tingkat={tingkatPaket(hak.kodePaket, hak.paket)} nama={hak.paket} ukuran="lg" /> : null;
  const ketPaket = tanpaPaket
    ? ""
    : hak.sampai ? t(`Aktif sampai ${tanggal(hak.sampai)}`, `Active until ${tanggal(hak.sampai, b)}`) : hak.paket === "Admin" ? t("Tanpa batas", "Unlimited") : hak.percobaan
              ? hak.percobaanBelumMulai
                ? t("Free trial dimulai saat nomor WhatsApp pertama tersambung", "Your free trial starts when your first WhatsApp number connects")
                : hak.percobaanSampai === null
                ? t("Kuota percobaan gratis, sekali pakai", "Free trial quota, one-time")
                : berakhir
                  ? t(`Masa percobaan berakhir ${tanggal(hak.percobaanSampai)}`, `Trial ended ${tanggal(hak.percobaanSampai, b)}`)
                  : t(`Masa percobaan sampai ${tanggal(hak.percobaanSampai)}`, `Trial until ${tanggal(hak.percobaanSampai, b)}`)
              : t("Kuota gratis, diperbarui tiap awal bulan", "Free quota, renewed at the start of each month");
  const ketBelum = tanpaPaket
    ? hak.percobaanDitolak
              ? t(
                  `Nomor WhatsApp Anda sudah pernah memakai free trial di akun lain, jadi akun ini tanpa trial. Pilih paket supaya AI mulai membalas. Pembayaran pertama lewat GoPay, ShopeePay, atau QRIS dilindungi jaminan uang kembali ${MASA_ID}.`,
                  `Your WhatsApp number has already used a free trial on another account, so this account has no trial. Pick a plan so the AI starts replying. A first payment with GoPay, ShopeePay, or QRIS is covered by a ${MASA_EN_ADJ} money-back guarantee.`,
                )
              : t(
                  `AI belum membalas pelanggan. Sambungkan nomor, isi Informasi Usaha, lalu pilih paket supaya AI mulai membalas. Pembayaran pertama lewat GoPay, ShopeePay, atau QRIS dilindungi jaminan uang kembali ${MASA_ID}.`,
                  `The AI isn't replying to customers yet. Connect your number, add Business Info, then pick a plan so the AI starts replying. A first payment with GoPay, ShopeePay, or QRIS is covered by a ${MASA_EN_ADJ} money-back guarantee.`,
                )
    : "";
  const judulBalasan = hak.sampai ? t("Balasan AI masa ini", "AI replies this period") : hak.percobaan ? t("Balasan AI percobaan", "Trial AI replies") : t("Balasan AI bulan ini", "AI replies this month");
  const tambahan =
    hak.nomorTambahan > 0
      ? `${t(`termasuk ${hak.nomorTambahan} nomor tambahan`, `includes ${hak.nomorTambahan} extra`)}${hak.nomorTambahanSampai ? t(` s.d. ${tanggal(hak.nomorTambahanSampai)}`, ` until ${tanggal(hak.nomorTambahanSampai, b)}`) : ""}`
      : "";
  const peringatan = habis ? (
          <p className="t-lk mt-2 text-danger">
            {berakhir
              ? t("Masa percobaan sudah berakhir: AI berhenti membalas. Pilih paket untuk melanjutkan.", "Your trial has ended: the AI has stopped replying. Choose a plan to continue.")
              : hak.percobaan
                ? t("Kuota percobaan habis: AI berhenti membalas. Pilih paket untuk melanjutkan.", "Your trial quota is used up: the AI has stopped replying. Choose a plan to continue.")
                : t("Kuota habis: AI berhenti membalas sampai paket diperpanjang.", "Quota used up: the AI has stopped replying until you renew your plan.")}
          </p>
        ) : tipis ? (
          <p className="t-lk mt-2 text-warning">{t(`Sisa ${angka(hak.balasan! - terpakai)} balasan lagi.`, `${angka(hak.balasan! - terpakai, b)} ${hak.balasan! - terpakai === 1 ? "reply" : "replies"} left.`)}</p>
        ) : null;
  // Akun gratis yang AI-nya berhenti: ke halaman hasil trial + pilihan paket (/trial-habis), bukan langsung ke tagihan.
  const tombol = tautan && hak.paket !== "Admin" && (
    <Link href={habis && hak.sampai === null ? "/trial-habis" : "/langganan"} className={`btn btn-kecil ${habis || tipis || tanpaPaket ? "btn-primary" : "btn-ghost"}`}>
      {hak.paket === "Gratis" || tanpaPaket ? t("Pilih paket", "Choose a plan") : habis ? t("Perpanjang paket", "Renew plan") : t("Kelola paket", "Manage plan")}
    </Link>
  );
  const belumAda = t("Belum ada paket aktif", "No active plan");

  if (tautan)
    return (
      <section aria-label={t("Langganan dan kuota", "Subscription and quota")}>
        <JudulBagian judul={t("Paket sekarang", "Current plan")} aksi={tombol} />
        <div className={kelasBaris}>
          <div className="min-w-0 flex-1">
            <p className="t-lb">{tanpaPaket ? belumAda : namaPaket}</p>
            <p className="t-in text-muted">{tanpaPaket ? ketBelum : ketPaket}</p>
          </div>
          {lencana && <div className="shrink-0">{lencana}</div>}
        </div>
        {!tanpaPaket && (
          <div className={kelasBaris}>
            <div className="min-w-0 flex-1">
              <p className="t-lb">{judulBalasan}</p>
              {peringatan}
              {hak.balasan !== null && (
                <div className="mt-2 max-w-xl">
                  <Meter persen={persenBalasan} label={t("Pemakaian kuota balasan AI", "AI reply quota usage")} nada={habis ? "bahaya" : tipis ? "waspada" : "normal"} />
                </div>
              )}
            </div>
            <p className="t-lb shrink-0 tabular-nums">
              {angka(terpakai, b)} / {hak.balasan === null ? "∞" : angka(hak.balasan, b)}
            </p>
          </div>
        )}
        <div className={kelasBaris}>
          <div className="min-w-0 flex-1">
            <p className="t-lb">{t("Nomor WhatsApp", "WhatsApp numbers")}</p>
            <p className="t-in text-muted">
              {hak.nomor === null ? t("Admin: tanpa batas nomor.", "Admin: unlimited numbers.") : t("Butuh lebih banyak nomor? Hubungi admin.", "Need more numbers? Contact the admin.")}
              {tambahan && ` (${tambahan})`}
            </p>
          </div>
          <p className="t-lb shrink-0 tabular-nums">
            {nomor.length} / {hak.nomor === null ? "∞" : hak.nomor}
          </p>
        </div>
      </section>
    );

  const slot = Math.min(hak.nomor ?? nomor.length, 10);
  const kartuNomor = (
    <KartuGrafik
      latar="putih"
      judul={t("Nomor WhatsApp", "WhatsApp numbers")}
      nilai={nomor.length}
      ket={hak.nomor === null ? t("tanpa batas nomor", "unlimited numbers") : t(`dari ${hak.nomor} nomor`, `of ${hak.nomor} ${hak.nomor === 1 ? "number" : "numbers"}`)}
    >
      {tambahan && <p className="t-im mb-2 text-muted">{tambahan}</p>}
      <div aria-hidden className="flex gap-1.5">
        {Array.from({ length: slot }, (_, i) => (
          <span key={i} className={`h-3 flex-1 rounded-md ${i < nomor.length ? "bg-accent" : "bg-subtle"}`} />
        ))}
      </div>
    </KartuGrafik>
  );

  if (tanpaPaket)
    return (
      <section aria-label={t("Langganan dan kuota", "Subscription and quota")} className="grid gap-4 lg:grid-cols-3">
        <KartuGrafik latar="santan" className="lg:col-span-2" judul={t("Paket sekarang", "Current plan")}>
          <p className="t-g mt-3">{belumAda}</p>
          <p className="t-in mt-1 text-muted">{ketBelum}</p>
        </KartuGrafik>
        {kartuNomor}
      </section>
    );

  // Sisa masa paket (atau masa percobaan) dan bagian yang sudah lewat, untuk gambar batangnya.
  const akhir = hak.sampai ?? (berakhir ? null : hak.percobaanSampai);
  const sisaHari = akhir === null ? null : Math.max(0, Math.ceil((akhir - kini) / 86400));
  const lewat = hak.sampai && hak.sampai > hak.periodeMulai ? Math.max(0, Math.min(100, Math.round(((kini - hak.periodeMulai) / (hak.sampai - hak.periodeMulai)) * 100))) : null;

  return (
    <section aria-label={t("Langganan dan kuota", "Subscription and quota")} className="grid gap-4 lg:grid-cols-3">
      <KartuGrafik
        latar="hijau"
        judul={judulBalasan}
        nilai={angka(terpakai, b)}
        warnaNilai={habis ? "text-danger" : "text-accent"}
        ket={hak.balasan === null ? t("tanpa batas", "unlimited") : t(`dari ${angka(hak.balasan)} balasan`, `of ${angka(hak.balasan, b)} replies`)}
        kanan={hak.balasan === null ? undefined : <Cincin persen={persenBalasan} label={t("Pemakaian kuota balasan AI", "AI reply quota usage")} />}
      >
        {peringatan || (hak.balasan !== null && <p className="t-ik text-muted">{t(`Sisa ${angka(hak.balasan - terpakai)} balasan`, `${angka(hak.balasan - terpakai, b)} left`)}</p>)}
      </KartuGrafik>
      <KartuGrafik
        latar="santan"
        judul={sisaHari === null ? t("Paket sekarang", "Current plan") : hak.sampai ? t("Sisa masa paket", "Plan time left") : t("Sisa masa percobaan", "Trial time left")}
        nilai={sisaHari === null ? <span className="t-h">{namaPaket}</span> : angka(sisaHari, b)}
        ket={sisaHari === null ? undefined : t("hari lagi", sisaHari === 1 ? "day left" : "days left")}
        kanan={lencana}
      >
        <p className="t-ik text-muted">{ketPaket}</p>
        {lewat !== null && (
          <div role="meter" aria-label={t("Masa paket terpakai", "Plan period used")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={lewat} className="mt-2 h-3 overflow-hidden rounded-md bg-surface">
            <span className="block h-full rounded-md bg-kunyit" style={{ width: `${lewat}%` }} />
          </div>
        )}
      </KartuGrafik>
      {kartuNomor}
    </section>
  );
}
