import type { ReactNode } from "react";
import Link from "next/link";
import { Avatar, JudulBagian, kelasButir, kelasSegmen, KotakInfo } from "@/components/pola";
import LinkNiat from "@/components/link-niat";
import { AlertTriangle, ArrowDown, CheckCircle2, ChevronRight, Info, Repeat } from "@/components/ikon";
import { angka, tanggal, waktuSingkatWib } from "@/lib/format";
import { type FilterPengguna, daftarLog, daftarPengguna, hitungPaketPengguna, hitungPengguna } from "@/lib/pengguna";
import { SaringPaket } from "./pengguna/saring-paket";
import { kuotaBawaan, pendaftaranDibuka, requireStaf } from "@/lib/session";
import { FormAi, FormPaket, FormPengaturan, TombolBuatAkun, TombolHapusPengguna } from "./form-admin";
import { customTampil, hargaAngka, paketCustom } from "@/lib/paket-custom";
import { labelKomisiPaket } from "@/lib/afiliasi-def";
import { PembangunCustom } from "./paket-custom";
import { PanelVoucherAdmin } from "./voucher-admin";
import { daftarVoucherAdmin, pengaturanVoucher, ringkasanVoucherAdmin } from "@/lib/voucher";
import { acuanHarga, aturanPercobaan, daftarPaket, pemakaianNyata } from "@/lib/langganan";
import { SimulasiHarga } from "./simulasi-harga";
import { konfigMidtrans } from "@/lib/midtrans";
import { GATEWAY, type Gateway, infoGateway, rencanaKanal, sumberStatus } from "@/lib/gateway";
import { labelKanal } from "@/lib/harga";
import { BarisKanal, type DataBarisKanal, FormModeGateway, TombolPerbaruiStatus } from "./transaksi/form-gateway";
import { kunciAnthropic, modelAnthropic, pengaturanAi, perkiraanPerBalasan, ringkasPakai } from "@/lib/ai";
import { infoKurs } from "@/lib/kurs";
import { sttTerkonfigurasi } from "@/lib/stt";
import { infoTarif, siapkanTarif, tarifModel } from "@/lib/tarif";
import type { OpsiModel } from "@/components/pilih-model";
import { TarifInfo } from "@/components/tarif-info";
import { sekarang } from "@/lib/db";
import { LencanaPaket } from "@/components/lencana-paket";
import { tingkatPaket } from "@/lib/tingkat-paket";
import { labelPeran, staf } from "@/lib/peran";

/** Bagian-bagian panel admin; tiap halaman di /admin/* menyusunnya. */

const FILTER: { nilai: FilterPengguna; label: string }[] = [
  { nilai: "semua", label: "Semua" },
  { nilai: "aktif", label: "Aktif" },
  { nilai: "reorder", label: "Re-order" },
  { nilai: "diblokir", label: "Diblokir" },
  { nilai: "admin", label: "Staf" },
];

export async function BuatAkun() {
  const pelaku = await requireStaf();
  return <TombolBuatAkun bolehStaf={pelaku.peran === "admin"} />;
}

export async function MesinAi() {
  await requireStaf();
  const kunci = kunciAnthropic();
  const [atur, pakai, kursI, tarifI] = await Promise.all([pengaturanAi(), ringkasPakai(sekarang() - 7 * 86400), infoKurs(), infoTarif()]);
  const KURS = kursI.kurs;
  // Daftar model resmi dari akun Anthropic (sekaligus bukti kuncinya masih berlaku).
  const daftarModel = kunci ? await modelAnthropic(kunci) : null;
  const dasar = daftarModel?.length ? daftarModel : MODEL_SARAN;
  const opsi = [...dasar, ...[atur.model, atur.cadangan].filter((id) => id && !dasar.some((m) => m.id === id)).map((id) => ({ id, nama: id }))].map((m) => opsiModel(m, KURS));
  const total = pakai.reduce((a, p) => ({ n: a.n + p.balasan, usd: a.usd + p.biaya_usd }), { n: 0, usd: 0 });
  const rata = total.usd > 0 ? Math.round((total.usd * KURS) / Math.max(1, pakai.filter((p) => p.biaya_usd > 0).reduce((a, p) => a + p.balasan, 0))) : null;
  const suara = sttTerkonfigurasi();
  return (
    <div className="space-y-5">
      <KotakInfo
        data={[
          {
            label: "Yang menjawab sekarang",
            nilai: atur.mode === "anthropic" ? "Claude API" : atur.mode === "per_paket" ? "Menurut paket" : "Hermes",
            ket: atur.mode === "anthropic" ? atur.model : atur.mode === "per_paket" ? `Gratis: Hermes. Berbayar: ${atur.model}` : "Untuk semua nomor",
            nada: "hijau",
          },
          {
            label: "Kunci Claude API",
            nilai: !kunci ? "Belum dipasang" : daftarModel === null ? "Ditolak" : "Terpasang",
            ket: !kunci ? "Developer: ANTHROPIC_API_KEY di .env" : daftarModel === null ? "Hubungi developer" : "Siap dipakai",
            nada: kunci && daftarModel === null ? "merah" : "biasa",
          },
          { label: "Pesan suara", nilai: suara ? "Bisa dibaca AI" : "Belum bisa", ket: suara ? "Transkripsi aktif" : "AI meminta pelanggan mengetik. Developer: STT_API_KEY di .env", nada: suara ? "biasa" : "kuning" },
          { label: "Balasan 7 hari terakhir", nilai: angka(total.n), ket: rata === null ? "Tanpa biaya API" : `Rata-rata Rp${angka(rata)} per balasan` },
        ]}
      />
      <section>
        <JudulBagian samping judul="Penyedia AI" teks="Dipakai semua nomor. Untuk satu akun saja, atur di Pengguna, tab Pengaturan; pilihan di sana menang atas yang ini." />
        <FormAi penyedia={atur.mode} model={atur.model} cadangan={atur.cadangan} adaKunci={!!kunci} opsi={opsi} />
      </section>
      <section>
        <JudulBagian samping judul="Biaya 7 hari terakhir" teks={`Kurs pasar Rp${angka(KURS)} per USD (${kursI.cadangan ? "perkiraan cadangan" : kursI.sumber}).`} />
        {pakai.length === 0 ? (
          <p className="kosong t-in text-muted">Belum ada balasan AI tercatat.</p>
        ) : (
          <ul>
            {pakai.map((p) => (
              <li key={`${p.penyedia}-${p.model}`} className="flex items-center justify-between gap-3 border-b border-line py-3 first:pt-0">
                <span className="t-ln truncate">{p.model ?? p.penyedia}</span>
                <span className="t-in shrink-0 text-muted tabular-nums">
                  {angka(p.balasan)} balasan{p.biaya_usd > 0 && ` · Rp${angka(Math.round(p.biaya_usd * KURS))}`}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4">
          <TarifInfo info={tarifI} />
        </div>
      </section>
    </div>
  );
}

export async function Pengaturan() {
  await requireStaf();
  const [buka, kuota, percobaan, kurs] = await Promise.all([pendaftaranDibuka(), kuotaBawaan(), aturanPercobaan(), infoKurs()]);
  return (
    <section>
      <JudulBagian judul="Aturan pendaftaran" teks="Berlaku langsung setelah disimpan, untuk semua akun yang belum berlangganan." />
      <div>
        <FormPengaturan buka={buka} kuota={kuota} percobaan={percobaan} kurs={kurs} />
      </div>
    </section>
  );
}

/** Saran model bila daftar dari Anthropic belum bisa diambil (kunci belum dipasang). */
const MODEL_SARAN = [
  { id: "claude-haiku-5-5", nama: "Claude Haiku 5.5" },
  { id: "claude-sonnet-5-5", nama: "Claude Sonnet 5.5" },
];

/** Satu pilihan model untuk pemilih model: biaya per balasan (Rp) dan tarif resmi per 1 juta token, bila tercantum. */
function opsiModel(m: { id: string; nama: string }, kurs: number, tambahan = 0): OpsiModel {
  const usd = perkiraanPerBalasan(m.id);
  const t = tarifModel(m.id);
  return { id: m.id, nama: m.nama, rpBalasan: usd === null ? null : usd * kurs * (1 + tambahan), masuk: t?.masuk ?? null, keluar: t?.keluar ?? null };
}

/**
 * Model acuan biaya untuk simulasi paket & paket Custom: semua model di akun Anthropic yang tarifnya tercantum di halaman
 * harga resmi (tanpa kunci: tiga model yang tarifnya dicek manual).
 */
async function modelAcuan(): Promise<{ id: string; nama: string; usd: number; masuk: number; keluar: number }[]> {
  await siapkanTarif();
  const daftar = (kunciAnthropic() && (await modelAnthropic())) || MODEL_ACUAN;
  return daftar.flatMap((m) => {
    const usd = perkiraanPerBalasan(m.id);
    const t = tarifModel(m.id);
    return usd === null || !t ? [] : [{ id: m.id, nama: m.nama, usd, masuk: t.masuk, keluar: t.keluar }];
  });
}

/** Cadangan daftar model acuan bila kunci Anthropic belum dipasang (tarifnya ada di TARIF_CADANGAN, tarif.ts). */
const MODEL_ACUAN = [
  { id: "claude-haiku-5-5", nama: "Claude Haiku 5.5" },
  { id: "claude-sonnet-5-5", nama: "Claude Sonnet 5.5" },
  { id: "claude-haiku-4-5", nama: "Claude Haiku 4.5" },
];

export async function KelolaPaket() {
  await requireStaf();
  const [paket, acuan, nyata, kursI, custom, daftarAcuan, tarifI] = await Promise.all([daftarPaket({ semua: true }), acuanHarga(), pemakaianNyata(), infoKurs(), paketCustom(), modelAcuan(), infoTarif()]);
  return (
    <div className="space-y-5">
      <section aria-label="Paket langganan">
      <JudulBagian judul="Paket langganan" teks="Perubahan berlaku untuk pembelian berikutnya; pelanggan yang sedang aktif tetap memakai kuota saat ia membeli." />
      <ul>
        {paket.map((p) => (
          <li key={p.id} className="border-b border-line">
            <details className="group">
              <summary className="flex min-h-20 cursor-pointer list-none items-center gap-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="t-lb flex flex-wrap items-center gap-2">
                    {p.nama}
                    {!p.aktif && <span className="t-lm inline-flex h-7 items-center rounded-lg bg-subtle px-2.5 text-muted">tidak dijual</span>}
                    {p.unggulan && <span className="t-lm inline-flex h-7 items-center rounded-lg bg-accent-soft px-2.5 text-accent-hover">unggulan</span>}
                  </span>
                  <span className="t-in block text-muted tabular-nums">
                    Rp{angka(p.harga)} · {p.durasi_hari} hari · {angka(p.kuota_nomor)} nomor · {angka(p.kuota_balasan)} balasan · komisi {labelKomisiPaket(p.komisi_jenis, p.komisi_nilai, p.harga)}
                  </span>
                </span>
                <span className="btn btn-ghost btn-kecil shrink-0">
                  <span className="group-open:hidden">Ubah</span>
                  <span className="hidden group-open:inline">Tutup</span>
                </span>
              </summary>
              <div className="pt-1 pb-6">
                <FormPaket paket={p} />
              </div>
            </details>
          </li>
        ))}
        <li className="flex min-h-20 items-center gap-4 border-b border-line py-3">
          <div className="min-w-0 flex-1">
            <p className="t-lb flex flex-wrap items-center gap-2">
              {custom.nama} <span className="t-lm inline-flex h-7 items-center rounded-lg bg-accent-soft px-2.5 text-accent-hover">custom · {customTampil(custom) ? "tampil" : "tidak tampil"}</span>
            </p>
            <p className="t-in text-muted tabular-nums">
              {custom.kurs > 0 ? `Rp${angka(custom.harga)} · ${custom.durasi_hari} hari · ${angka(custom.kuota_nomor)} nomor · ${angka(custom.kuota_balasan)} balasan` : "belum dihitung"}
              {!hargaAngka(custom) && ` · kartu: "${custom.teks_harga}"`}
            </p>
          </div>
          <a href="#paket-custom" className="btn btn-ghost btn-kecil shrink-0">
            Atur <ArrowDown aria-hidden />
          </a>
        </li>
      </ul>
      </section>
      <Lipatan judul="Buat paket baru">
        <div>
          <FormPaket />
        </div>
      </Lipatan>
      <Lipatan judul="Margin keuntungan dan simulasi paket" teks="Pratinjau langsung harga, kuota, dan komisi dari data biaya nyata.">
        <SimulasiHarga
          paket={paket.map((p) => ({
            id: p.id,
            nama: p.nama,
            harga: p.harga,
            durasi_hari: p.durasi_hari,
            kuota_nomor: p.kuota_nomor,
            kuota_balasan: p.kuota_balasan,
            unggulan: p.unggulan,
            komisi_jenis: p.komisi_jenis,
            komisi_nilai: p.komisi_nilai,
          }))}
          model={daftarAcuan}
          acuan={acuan}
          nyata={nyata}
          kursInfo={kursI}
        />
        <div className="mt-3">
          <TarifInfo info={tarifI} />
        </div>
      </Lipatan>
    </div>
  );
}

/** Bagian yang jarang dipakai: judul bagian yang dibuka saat diperlukan. */
function Lipatan({ judul, teks, label, children }: { judul: string; teks?: string; label?: ReactNode; children: ReactNode }) {
  return (
    // suppressHydrationWarning: tautan #paket-custom membuat peramban membuka lipatan sebelum React hidup.
    <details suppressHydrationWarning className="group border-b border-line">
      <summary className="flex min-h-20 cursor-pointer list-none items-center gap-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-2 sm:flex-row sm:items-center">
          <span className="min-w-0 flex-1">
            <span className="t-k block">{judul}</span>
            {teks && <span className="t-ik mt-0.5 block text-muted">{teks}</span>}
          </span>
          {label && <span className="flex">{label}</span>}
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted transition-transform group-open:rotate-90" aria-hidden />
      </summary>
      <div className="pt-1 pb-6">{children}</div>
    </details>
  );
}

/** Paket Custom: kuota → harga otomatis (margin & asumsi biaya bisa diatur, harga bisa ditimpa), lihat paket-custom.tsx. */
export async function KelolaPaketCustom() {
  await requireStaf();
  const [custom, acuan, nyata, kursI, paket, midtrans, model] = await Promise.all([paketCustom(), acuanHarga(), pemakaianNyata(), infoKurs(), daftarPaket(), konfigMidtrans(), modelAcuan()]);
  // Model tersimpan yang tidak ada di daftar acuan (mis. diganti di versi lama) tetap bisa dipilih bila tarifnya diketahui.
  const usdTersimpan = perkiraanPerBalasan(custom.model);
  const tarifTersimpan = tarifModel(custom.model);
  if (usdTersimpan !== null && tarifTersimpan && !model.some((m) => m.id === custom.model))
    model.push({ id: custom.model, nama: custom.model, usd: usdTersimpan, masuk: tarifTersimpan.masuk, keluar: tarifTersimpan.keluar });
  const tampil = customTampil(custom);
  return (
    <section aria-label="Paket Custom">
      <Lipatan
        judul="Paket Custom"
        teks="Isi kuota balasan AI, harga dihitung otomatis dari modal nyata dan margin."
        label={<span className={`t-lm inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 ${tampil ? "bg-accent-soft text-accent-hover" : "bg-subtle text-muted"}`}>{tampil ? "Tampil di daftar harga" : "Tidak tampil"}</span>}
      >
        {/* id di dalam lipatan: tautan #paket-custom membuka lipatannya sendiri. */}
        <div id="paket-custom" className="scroll-mt-24">
          <p className="t-ik mb-4 max-w-2xl text-muted">Harga bisa Anda timpa sendiri bila perlu. Kurs USD diambil langsung dari data pasar dan diperbarui otomatis.</p>
          <PembangunCustom
            awal={custom}
            acuan={{ margin: acuan.margin, pemakaian: acuan.pemakaian, metode: acuan.metode, biayaServerNomor: acuan.biayaServerNomor, model: model.some((m) => m.id === acuan.model) ? acuan.model : (model[0]?.id ?? acuan.model) }}
            model={model}
            nyata={nyata}
            kursInfo={kursI}
            paketLain={paket.filter((p) => p.harga > 0).map((p) => ({ nama: p.nama, harga: p.harga, durasi_hari: p.durasi_hari, kuota_balasan: p.kuota_balasan }))}
            midtrans={!!midtrans}
          />
        </div>
      </Lipatan>
    </section>
  );
}

/** Voucher Panduan Produk Digital (akbaralatas.com) & Voucher Promo Admin: atur kuota, buat kode manual, dan pantau klaim. */
export async function KelolaVoucher() {
  await requireStaf();
  const [pengaturan, ringkasan, daftar] = await Promise.all([
    pengaturanVoucher(),
    ringkasanVoucherAdmin(),
    daftarVoucherAdmin({ batas: 50 }),
  ]);
  return (
    <section aria-label="Voucher">
      <Lipatan
        judul="Voucher Panduan Produk Digital dan Promo"
        teks="Spesifikasi paket voucher pembeli Panduan, kode manual, dan pantauan klaim."
        label={<span className={`t-lm inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 ${pengaturan.aktif ? "bg-accent-soft text-accent-hover" : "bg-subtle text-muted"}`}>{pengaturan.aktif ? "Klaim aktif" : "Klaim nonaktif"}</span>}
      >
        <div id="voucher-panduan" className="scroll-mt-24">
          <p className="t-ik mb-4 max-w-2xl text-muted">
            Atur spesifikasi paket dan kuota balasan AI yang didapatkan pembeli Panduan ChatGerCep di akbaralatas.com saat mengklaim voucher, atau buat kode voucher manual untuk kebutuhan promo.
          </p>
          <PanelVoucherAdmin pengaturanAwal={pengaturan} ringkasanAwal={ringkasan} daftarAwal={daftar} />
        </div>
      </Lipatan>
    </section>
  );
}


/**
 * Payment gateway: mode (hanya Midtrans / hanya iPaymu / hybrid per metode, bisa diganti kapan saja) dan metode bayar di
 * halaman bayar beserta providernya. Metode yang ditolak provider tersembunyi sendiri; admin bisa menampilkan/menyembunyikan.
 */
export async function MetodeBayar() {
  await requireStaf();
  const [info, rencana] = await Promise.all([infoGateway(), rencanaKanal()]);
  const sumber = await sumberStatus(); // setelah rencanaKanal: hasil baca provider sudah tersimpan
  const jam = (ms: number) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
  const kini = sekarang();
  const baris: DataBarisKanal[] = rencana.kanal.map((r) => {
    const m = r.mati;
    const asal = r.penyedia ? GATEWAY[r.penyedia].label : "";
    return {
      kanal: r.kanal,
      label: labelKanal(r.kanal, "id", r.penyedia),
      penyedia: r.penyedia,
      pilihan: r.pilihan,
      status: r.status,
      tampil: !m,
      keterangan: m ? `Disembunyikan admin ${waktuSingkatWib(m.waktu, kini)} · ${asal}` : "",
    };
  });
  return (
    <section aria-label="Payment gateway dan metode pembayaran">
      <JudulBagian judul="Payment gateway dan metode pembayaran" teks="Pilih lewat mana pembeli membayar. Bisa diganti kapan saja." />
      <FormModeGateway mode={info.mode} opsi={info.daftar} />
      <details className="mt-4">
        <summary className="t-lk cursor-pointer text-accent">Cara kerja pilihan ini</summary>
        <ul className="t-ik mt-2 max-w-2xl space-y-1.5 text-muted [&_b]:text-fg">
          <li>
            <b>Hanya Midtrans / Hanya iPaymu:</b> semua metode bayar lewat satu provider.
          </li>
          <li>
            <b>Hybrid:</b> tiap metode lewat provider yang Anda pilih di daftar bawah, misalnya BCA VA, ShopeePay, dan DANA lewat iPaymu, sisanya lewat Midtrans. Metode yang tidak ada di satu provider otomatis lewat provider lainnya.
          </li>
          <li>
            <b>Tagihan lama aman:</b> mengganti pilihan hanya berlaku untuk tagihan baru; tagihan yang sudah dibuat tetap diproses provider asalnya.
          </li>
          <li>
            <b>Uang kembali:</b> pembayaran lewat Midtrans bisa dikembalikan otomatis; lewat iPaymu ditransfer manual oleh admin.
          </li>
          <li>
            Status tiap metode dibaca dari dashboard provider (iPaymu &amp; Midtrans, diperbarui tiap 10 menit). Metode yang belum aktif di provider otomatis nonaktif; di mode hybrid, metode itu lewat provider lain yang sudah aktif.
          </li>
        </ul>
      </details>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <ul className="t-ik min-w-0 flex-1 space-y-2">
          {(["ipaymu", "midtrans"] as Gateway[]).map((g) => {
            const s = sumber[g];
            const nama = `${GATEWAY[g].label} (${s.produksi ? "production" : "sandbox"})`;
            const sumberNya = g === "ipaymu" ? "daftar metode di akun iPaymu" : "pengaturan metode bayar di dashboard Midtrans";
            if (!s.terpasang)
              return (
                <li key={g} className="flex gap-2 text-muted">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    <b className="t-lk text-fg">{GATEWAY[g].label}</b> belum dipasang di server ({g === "ipaymu" ? "IPAYMU_VA & IPAYMU_API_KEY" : "MIDTRANS_SERVER_KEY"} di .env), jadi metodenya tidak dipakai.
                  </span>
                </li>
              );
            if (s.galat)
              return (
                <li key={g} className="flex gap-2 rounded-[14px] bg-kunyit-soft px-4 py-3">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-kunyit-tua" aria-hidden />
                  <span>
                    <b className="t-lk">{nama}: status GAGAL dibaca.</b> {s.galat}{" "}
                    {s.dibaca ? `Terakhir berhasil dibaca pukul ${jam(s.dibaca)} WIB. ` : ""}
                    Sampai terbaca, metode {GATEWAY[g].label} tetap ditawarkan dan baru ketahuan aktif atau tidak saat pembeli membuat tagihan.
                  </span>
                </li>
              );
            return (
              <li key={g} className="flex gap-2 text-muted">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                <span>
                  <b className="t-lk text-fg">{nama}:</b> status dibaca langsung dari {sumberNya}
                  {s.dibaca ? ` pukul ${jam(s.dibaca)} WIB` : ""}.
                </span>
              </li>
            );
          })}
        </ul>
        <TombolPerbaruiStatus />
      </div>
      <ul>
        {baris.map((d) => (
          <BarisKanal key={`${info.mode}-${d.kanal}-${d.penyedia}`} d={d} mode={info.mode} />
        ))}
      </ul>
    </section>
  );
}

export async function TabelPengguna({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requireStaf();
  const sp = await searchParams;
  const cari = typeof sp.q === "string" ? sp.q : "";
  const filter = (FILTER.find((f) => f.nilai === sp.f)?.nilai ?? "semua") as FilterPengguna;
  const paket = typeof sp.p === "string" ? sp.p.slice(0, 122) : "";
  const sebelum = Number(sp.sebelum);
  const [{ daftar, adaLagi }, jumlah, perPaket] = await Promise.all([
    daftarPengguna({ cari, filter, paket, sebelumId: Number.isInteger(sebelum) && sebelum > 0 ? sebelum : undefined }),
    hitungPengguna({ cari, paket }),
    hitungPaketPengguna({ cari, filter }),
  ]);
  const angkaId = (n: number) => n.toLocaleString("id-ID");
  const opsiPaket = [
    { id: "", label: "Semua paket" },
    { id: "g", label: "Gratis", lencana: angkaId(perPaket.gratis) },
    { id: "b", label: "Berbayar (semua paket)", lencana: angkaId(perPaket.berbayar) },
    ...perPaket.paket.map((x) => ({ id: `n:${x.nama}`, label: x.nama, sub: "Berbayar", lencana: angkaId(x.n) })),
  ];
  // Paket yang sedang disaring tapi tidak punya pelanggan di saringan ini tetap tampil sebagai pilihan aktif.
  if (paket.startsWith("n:") && !opsiPaket.some((o) => o.id === paket)) opsiPaket.push({ id: paket, label: paket.slice(2), sub: "Berbayar", lencana: "0" });
  const tautan = (ubah: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const semua = { q: cari || undefined, f: filter === "semua" ? undefined : filter, p: paket || undefined, ...ubah };
    for (const [k, v] of Object.entries(semua)) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `/admin/pengguna?${s}` : "/admin/pengguna";
  };

  const grid = "lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_72px_132px_auto] lg:items-center lg:gap-4";
  return (
    <section aria-label="Daftar pengguna" className="kartu-bagian">
      <div className="flex flex-col gap-3 pb-5">
        <nav aria-label="Saring pengguna" className={`${kelasSegmen} self-start`}>
          {FILTER.map((f) => (
            <Link
              key={f.nilai}
              data-analitik={`Saring pengguna: ${f.label}`}
              prefetch={false}
              href={tautan({ f: f.nilai === "semua" ? undefined : f.nilai })}
              aria-current={filter === f.nilai ? "page" : undefined}
              className={kelasButir(filter === f.nilai)}
            >
              {f.label}
              <span className="tabular-nums">{jumlah[f.nilai].toLocaleString("id-ID")}</span>
            </Link>
          ))}
        </nav>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <form action="/admin/pengguna" className="flex w-full gap-2.5 sm:max-w-md">
            {filter !== "semua" && <input type="hidden" name="f" value={filter} />}
            {paket && <input type="hidden" name="p" value={paket} />}
            <label htmlFor="cari-pengguna" className="sr-only">
              Cari pengguna
            </label>
            <input id="cari-pengguna" name="q" defaultValue={cari} placeholder="Cari nama atau email…" className="field" />
            <button type="submit" className="btn btn-ghost shrink-0">
              Cari
            </button>
          </form>
          <SaringPaket nilai={paket} opsi={opsiPaket} param={Object.fromEntries(Object.entries({ q: cari, f: filter === "semua" ? "" : filter }).filter(([, v]) => v))} />
        </div>
      </div>
      <div aria-hidden className={`t-ik hidden border-b border-line pb-2 text-muted ${grid}`}>
        <span>Pengguna</span>
        <span>Paket</span>
        <span>Nomor</span>
        <span>Login terakhir</span>
        <span className="w-[136px]" />
      </div>
      <ul data-analitik-privat>
        {daftar.map((u) => (
          <li key={u.id} className={`flex min-h-20 items-center gap-3 border-b border-line py-3 ${grid}`}>
            <LinkNiat href={`/admin/pengguna/${u.id}`} data-analitik="Buka pengguna" className="group flex min-w-0 flex-1 items-center gap-3">
              <Avatar nama={u.nama || u.email} />
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="t-lb truncate group-hover:underline">{u.nama || "(tanpa nama)"}</span>
                  {staf(u.peran) && <span className="t-lm inline-flex h-6 shrink-0 items-center rounded-lg bg-accent-soft px-2 text-accent-hover">{labelPeran(u.peran)}</span>}
                  {u.ai_penyedia && <span className="t-lm inline-flex h-6 shrink-0 items-center rounded-lg bg-subtle px-2 text-muted">{u.ai_penyedia === "anthropic" ? "Claude API" : "Hermes"}</span>}
                </span>
                <span className="t-ik block truncate text-muted">{u.email}</span>
                {/* HP & tablet: keterangan kolom lain diringkas di bawah nama. */}
                <span className="t-im block text-muted lg:hidden">
                  {u.paket_nama ?? (staf(u.peran) ? "Staf" : "Gratis")} · {u.jumlah_nomor} / {staf(u.peran) ? "∞" : (u.kuota_nomor ?? "bawaan")} nomor · {u.login_terakhir ? waktuSingkatWib(u.login_terakhir) : `Daftar ${tanggal(u.created_at)}`}
                  {u.jumlah_order >= 2 && ` · Re-order ${u.jumlah_order - 1}x`}
                  {u.status !== "aktif" && <span className="t-lm text-danger"> · Diblokir</span>}
                </span>
              </span>
            </LinkNiat>
            <div className="hidden min-w-0 flex-col items-start gap-1 lg:flex">
              <span className="flex flex-wrap items-center gap-2">
                {u.paket_nama ? <LencanaPaket tingkat={tingkatPaket(u.paket_kode, u.paket_nama)} nama={u.paket_nama} ukuran="sm" /> : <span className="t-ik text-muted">{staf(u.peran) ? "Staf" : "Gratis"}</span>}
                {u.paket_nama && u.paket_sampai && <span className="t-im text-muted">s.d. {tanggal(u.paket_sampai)}</span>}
              </span>
              {u.jumlah_order > 0 && (
                <Link href={`/admin/transaksi?q=${u.id}&s=lunas`} prefetch={false} data-analitik="Lihat transaksi pengguna" className="t-im inline-flex items-center gap-1 text-muted tabular-nums hover:underline">
                  {u.jumlah_order >= 2 ? (
                    <>
                      <Repeat className="size-3.5 shrink-0 text-accent" aria-hidden /> Re-order {u.jumlah_order - 1}x · total {u.jumlah_order}x order
                    </>
                  ) : (
                    "1x order"
                  )}
                </Link>
              )}
            </div>
            <span className="t-ik hidden tabular-nums lg:block">
              {u.jumlah_nomor}
              <span className="text-muted"> / {staf(u.peran) ? "∞" : (u.kuota_nomor ?? "bawaan")}</span>
            </span>
            <span className="t-ik hidden lg:block">
              <span className="block text-muted">{u.login_terakhir ? waktuSingkatWib(u.login_terakhir) : `Daftar ${tanggal(u.created_at)}`}</span>
              <span className={u.status === "aktif" ? "t-im text-accent" : "t-lm text-danger"}>{u.status === "aktif" ? "Aktif" : "Diblokir"}</span>
            </span>
            <div className="flex w-auto shrink-0 items-center justify-end gap-2 lg:w-[136px]">
              {u.id !== admin.id && !(u.peran === "admin" && admin.peran !== "admin") && <TombolHapusPengguna id={u.id} nama={u.nama} email={u.email} jumlahNomor={u.jumlah_nomor} mode="baris" />}
              <LinkNiat href={`/admin/pengguna/${u.id}`} data-analitik="Kelola pengguna" aria-label={`Kelola ${u.email}`} className="btn btn-ghost btn-kecil max-sm:hidden">
                Kelola
              </LinkNiat>
            </div>
          </li>
        ))}
        {daftar.length === 0 && <li className="kosong t-in text-muted">Tidak ada pengguna yang cocok.</li>}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
        <p className="t-ik text-muted">
          Menampilkan <b className="t-lk text-fg tabular-nums">{daftar.length.toLocaleString("id-ID")}</b> dari{" "}
          <b className="t-lk text-fg tabular-nums">{jumlah[filter].toLocaleString("id-ID")}</b> pengguna
          {cari ? ` yang cocok dengan "${cari}"` : ""}
          {paket ? ` · paket: ${opsiPaket.find((o) => o.id === paket)?.label ?? paket.slice(2)}` : ""}
        </p>
        {(adaLagi || sp.sebelum) && (
          <div className="flex gap-2">
            <Link prefetch={false} href={tautan({})} className="btn btn-ghost btn-kecil">
              Ke awal
            </Link>
            {adaLagi && (
              <Link prefetch={false} href={tautan({ sebelum: String(daftar[daftar.length - 1].id) })} className="btn btn-ghost btn-kecil">
                Berikutnya
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export async function Log({ batas = 25 }: { batas?: number } = {}) {
  await requireStaf();
  const log = await daftarLog(batas);
  return (
    <section className="kartu-bagian">
      <ol data-analitik-privat className="-my-2">
        {log.map((l) => (
          <li key={l.id} className="border-b border-line py-3">
            <p className="t-in">
              <span className="t-ln">{l.admin}</span> <span className="text-muted">{l.aksi}</span>
              {l.sasaran && <span className="t-ln"> {l.sasaran}</span>}
            </p>
            <p className="t-ik text-muted">
              {waktuSingkatWib(l.waktu)}
              {l.detail && ` · ${l.detail}`}
            </p>
          </li>
        ))}
        {log.length === 0 && <li className="kosong t-in text-muted">Belum ada tindakan.</li>}
      </ol>
    </section>
  );
}
