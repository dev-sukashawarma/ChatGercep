import { FlaskConical } from "@/components/ikon";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { tanggal } from "@/lib/format";
import { modeMesin } from "@/lib/mode";
import { requireUser } from "@/lib/session";
import { alasanTerbatas, infoLisensi, muatLisensi, sandboxAktif } from "@/lib/mesin/lisensi";
import { Pemberitahuan } from "@/components/pola";
import { TombolPerbaruiLisensi } from "./tombol-perbarui-lisensi";

/**
 * Banner mesin sandbox (key cg_test_) di atas dashboard mesin self-host: nomor penguji, sisa balasan AI hari ini, masa
 * berlaku, alasan mode terbatas, dan tombol Perbarui lisensi. Di pusat & mesin production: tidak tampil, tanpa query.
 */
export async function BannerSandbox() {
  if (!modeMesin()) return null;
  // Akses dinamis (cookie sesi) lebih dulu: banner membaca jam & lisensi saat permintaan, bukan saat prerender.
  await requireUser();
  await muatLisensi().catch(() => {});
  if (!sandboxAktif()) return null;
  const { b, t } = await teksHalaman();
  const l = infoLisensi();
  const terbatas = alasanTerbatas();
  return (
    <div className="mb-6">
      <Pemberitahuan
        jenis={terbatas ? "merah" : "kuning"}
        ikon={<FlaskConical aria-hidden />}
        judul={
          <>
            {t("Mode sandbox", "Sandbox mode")}
            <span className="t-ik text-muted">
              {" · "}
              {l.nomor_uji
                ? t(`hanya dengan nomor penguji ${l.nomor_uji}`, `only with tester number ${l.nomor_uji}`)
                : t("nomor penguji belum didaftarkan (kirim UJI <kode> dari HP penguji)", "tester number not registered yet (send UJI <code> from the tester's phone)")}
            </span>
          </>
        }
        teks={
          <>
            {l.berlaku_sampai ? t(`Berlaku s.d. ${tanggal(l.berlaku_sampai)}`, `Valid until ${tanggal(l.berlaku_sampai, b)}`) : ""}
            {terbatas && <span className="t-lk mt-1 block text-danger">{terbatas.pesan}</span>}
          </>
        }
        aksi={<TombolPerbaruiLisensi />}
      />
    </div>
  );
}
