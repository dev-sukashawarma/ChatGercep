import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarClock, ChevronRight, Gauge, WifiOff, Clock } from "@/components/ikon";
import { LencanaUbah, Meter, emberHari } from "@/components/stat";
import { GrafikAktivitas } from "@/components/grafik-aktivitas";
import { BatangHari, GarisIsi, KartuGrafik } from "@/components/kartu-grafik";
import { JudulBagian, TautanPanah, kelasBaris } from "@/components/pola";
import { angka, rupiahRingkas, tanggal, waktuSingkatWib } from "@/lib/format";
import { HARI_GRAFIK, MIN_TUNAI, PILIHAN_PERIODE, kpiAdminSemuaPeriode, labelPeriode, type KpiAdmin, type Periode } from "@/lib/kpi";
import { infoKurs } from "@/lib/kurs";
import { daftarLog } from "@/lib/pengguna";
import { requireStaf } from "@/lib/session";
import { deretHarian, persen } from "@/lib/tren";
import { infoSesi } from "@/lib/wa";
import { sekarang } from "@/lib/db";
import type { DataMaskot } from "@/components/maskot/pesan";
import { MaskotPeriode, PanelPeriode } from "./periode-klien";
import { TUR_ADMIN_RINCIAN } from "@/components/isi-tur";
import { TurOtomatis } from "@/components/tur";
import { WaStatusProvider } from "@/components/wa-status";
import { turSelesai } from "@/lib/pengguna";

/**
 * Angka lengkap panel admin: empat kartu grafik untuk periode pilihan (dibanding periode sama panjang sebelumnya,
 * kecuali semua waktu), angka pendukung sebagai baris, grafik aktivitas 14 hari, daftar yang perlu ditindaklanjuti,
 * sebaran paket, dan tindakan admin terakhir.
 */

export async function KpiRingkasan() {
  const admin = await requireStaf();
  const [semua, kursI, log, tur] = await Promise.all([kpiAdminSemuaPeriode(), infoKurs(), daftarLog(6), turSelesai(admin.id)]);
  // Bagian yang tidak bergantung periode (nomor, tagihan, langganan berakhir, grafik 14 hari, per paket) sama di semua
  // periode; ambil dari "semua". Bagian yang bergantung periode dirender untuk keenam periode lalu dipilih di browser.
  const k = semua.semua;
  const kini = sekarang();
  const kurs = kursI.kurs;
  const per = Object.fromEntries(PILIHAN_PERIODE.map((p) => [p.id, angkaPeriode(semua[p.id], kurs)])) as Record<Periode, AngkaPeriode>;

  // Nomor yang sudah tertaut tetapi tidak tersambung sekarang (STARTING = sedang menyambung, dianggap wajar).
  const terputus = k.nomor.tertaut.filter((n) => !["WORKING", "STARTING"].includes(infoSesi(n.sesi).status));
  const terhubung = k.nomor.tertaut.length - terputus.length;

  const grafik = deretHarian(k.aktivitas.map((a) => a.tanggal), k.aktivitas);
  const hariIni = k.aktivitas.at(-1) ?? { masuk: 0, dibalas: 0 };
  const namaAdmin = (admin.nama || "Admin").split(/\s+/)[0];
  const dataMaskot = Object.fromEntries(
    PILIHAN_PERIODE.map(({ id }) => {
      const a = per[id];
      const kp = a.k;
      return [
        id,
        {
          jenis: "admin" as const,
          nama: namaAdmin,
          periode: a.lbl,
          banding: a.banding,
          // Hanya angka yang dipakai maskot (tanpa deret harian): data keenam periode ikut terkirim ke browser.
          pendapatan: { kini: kp.pendapatan.kini, lalu: kp.pendapatan.lalu, transaksi: kp.pendapatan.transaksi },
          berbayar: { kini: kp.berbayar.kini, lalu: kp.berbayar.lalu },
          balasan: { kini: kp.balasan.kini, lalu: kp.balasan.lalu, masuk: kp.balasan.masuk },
          hariIni: { masuk: hariIni.masuk, dibalas: hariIni.dibalas },
          biaya: a.biaya,
          laba: a.laba,
          margin: a.margin,
          menunggu: k.menunggu,
          berakhir: k.berakhir.length,
          kuotaMenipis: k.kuotaMenipis.length,
          nomor: { total: k.nomor.total, tertaut: k.nomor.tertaut.length, terputus: terputus.length },
          akunBaru: { kini: kp.akun.baruKini, lalu: kp.akun.baruLalu },
          pengguna: k.akun.pengguna,
        } satisfies DataMaskot,
      ];
    }),
  ) as unknown as Record<Periode, DataMaskot>;

  return (
    <div className="space-y-5">
      <TurOtomatis nama="admin-rincian" langkah={TUR_ADMIN_RINCIAN} sudah={tur.includes("admin-rincian")} />
      {/* Poller status hanya untuk maskot (koneksi, kesehatan AI, detak balasan semua nomor): satu permintaan ringan per 20 dtk. */}
      <WaStatusProvider>
        <MaskotPeriode tur={{ nama: "admin-rincian", langkah: TUR_ADMIN_RINCIAN }} data={dataMaskot} />
      </WaStatusProvider>
      <section data-tur="admin-kpi" aria-label="Angka kunci" className="grid gap-4 md:grid-cols-2">
        {PILIHAN_PERIODE.map(({ id }) => (
          <PanelPeriode key={id} id={id}>
            <KartuKunci a={per[id]} />
          </PanelPeriode>
        ))}
      </section>

      <section data-tur="admin-pendukung" aria-labelledby="judul-pendukung">
        <JudulBagian id="judul-pendukung" judul="Angka pendukung" teks="Klik salah satu untuk membuka daftarnya." />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {PILIHAN_PERIODE.map(({ id }) => {
          const { k: kp, banding, lbl } = per[id];
          return (
            <PanelPeriode key={id} id={id}>
              <Pendukung
                href="/admin/pengguna"
                label={banding ? `Pendaftar baru · ${lbl}` : "Total pendaftar"}
                nilai={angka(kp.akun.baruKini)}
                ubah={banding && <LencanaUbah kini={kp.akun.baruKini} lalu={kp.akun.baruLalu} latar="bg-subtle" />}
              >
                Total {angka(k.akun.total)} akun · {angka(k.akun.diblokir)} diblokir
              </Pendukung>
              <Pendukung href="/admin/transaksi" label="Pembayaran lunas" nilai={angka(kp.pendapatan.transaksi)}>
                {[
                  `Rp${angka(kp.pendapatan.kini)}`,
                  kp.pendapatan.transaksiVoucher ? `termasuk ${angka(kp.pendapatan.transaksiVoucher)} voucher ${rupiahRingkas(kp.pendapatan.voucher)}` : "",
                  kp.pendapatan.simbolis ? `${angka(kp.pendapatan.simbolis)} transaksi Rp1 (gratis/tes) tidak dihitung` : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Pendukung>
            </PanelPeriode>
          );
        })}
        <Pendukung href="/admin/pengguna" label="Nomor terhubung" nilai={`${angka(terhubung)} / ${angka(k.nomor.tertaut.length)}`}>
          {terputus.length > 0 ? (
            <span className="text-danger">{angka(terputus.length)} tertaut tapi terputus</span>
          ) : k.nomor.tertaut.length === 0 ? (
            "Belum ada nomor tertaut"
          ) : (
            <span className="text-accent-hover">Semua tersambung</span>
          )}{" "}
          · total {angka(k.nomor.total)} nomor dibuat pengguna
        </Pendukung>
        <Pendukung href="/admin/pengguna" label="Langganan berakhir" nilai={angka(k.berakhir.length)}>
          {k.berakhir.length ? "Belum diperpanjang" : "Tidak ada yang berakhir"} dalam 7 hari ke depan · {angka(k.kuotaMenipis.length)} kuota menipis
        </Pendukung>
        <Pendukung href="/admin/transaksi" label="Pembayaran menunggu" nilai={angka(k.menunggu.jumlah)}>
          {k.menunggu.jumlah ? `Rp${angka(k.menunggu.nilai)} belum dibayar` : "Tidak ada tagihan tertunda"} · dibuat 7 hari terakhir
        </Pendukung>
        {k.berbayar.gratis > 0 && (
          <Pendukung href="/admin/pengguna" label="Paket gratis" nilai={angka(k.berbayar.gratis)}>
            Tidak dihitung sebagai pelanggan berbayar
          </Pendukung>
        )}
        </div>
      </section>

      <GrafikAktivitas titik={grafik} judul={`Aktivitas semua nomor · ${HARI_GRAFIK} hari`} />
      <PerluPerhatian k={k} terputus={terputus} kini={kini} />
      <PerPaket k={k} per={per} />

      <section aria-labelledby="judul-log">
        <JudulBagian id="judul-log" judul="Tindakan admin terakhir" aksi={<TautanPanah href="/admin/log">Lihat semua</TautanPanah>} />
        {log.length === 0 ? (
          <p className="kosong t-in text-muted">Belum ada tindakan.</p>
        ) : (
          <ol data-analitik-privat>
            {log.map((l) => (
              <li key={l.id} className={`${kelasBaris} justify-between`}>
                <div className="min-w-0">
                  <p className="t-lb">
                    {l.admin} <span className="t-in text-muted">{l.aksi}</span>
                    {l.sasaran && ` ${l.sasaran}`}
                  </p>
                  {l.detail && <p className="t-in truncate text-muted">{l.detail}</p>}
                </div>
                <time className="t-ik shrink-0 text-muted tabular-nums">{waktuSingkatWib(l.waktu, kini)}</time>
              </li>
            ))}
          </ol>
        )}
      </section>

      <details>
        <summary data-analitik="Cara angka dihitung" className="t-lk cursor-pointer text-accent select-none">
          Cara angka dihitung
        </summary>
        <p className="t-ik mt-2 max-w-2xl text-muted">
          {PILIHAN_PERIODE.map(({ id }) => (
            <PanelPeriode key={id} id={id} sebaris>
              {per[id].banding ? `Angka ${per[id].lbl} dibanding rentang sama panjang tepat sebelumnya` : "Angka sepanjang waktu sejak layanan berjalan"}
            </PanelPeriode>
          ))}
          , tanggal menurut WIB. Pendapatan = pembayaran lunas bernilai minimal Rp{angka(MIN_TUNAI)} (Midtrans, iPaymu, voucher berbayar, dan pembayaran
          yang dicatat admin); paket gratis dari admin, voucher gratis, dan transaksi tes Rp1 tidak dihitung. Pelanggan berbayar = akun dengan langganan
          aktif hasil pembayaran. Biaya AI dalam Rp memakai kurs Rp{angka(kurs)}/USD, sumber: {kursI.cadangan ? "perkiraan cadangan" : kursI.sumber}.
        </p>
      </details>
    </div>
  );
}

/** Angka turunan satu periode (biaya AI dalam Rp, laba, margin, konversi, deret kumulatif). */
interface AngkaPeriode {
  k: KpiAdmin;
  lbl: string;
  banding: boolean;
  biaya: number;
  laba: number;
  labaLalu: number;
  margin: number | null;
  rasioBalas: number | null;
  konversi: number | null;
  pendapatanKumulatif: number[];
}

function angkaPeriode(k: KpiAdmin, kurs: number): AngkaPeriode {
  const biaya = Math.round(k.biayaAiUsd.kini * kurs);
  const biayaLalu = Math.round(k.biayaAiUsd.lalu * kurs);
  const laba = k.pendapatan.kini - biaya;
  // Pendapatan kumulatif: deret harian transaksi biasanya jarang dan bergerigi; garis kumulatif memperlihatkan laju.
  // Deret dibatasi MAKS_HARI_DERET hari: pendapatan sebelum deret dimulai jadi titik awal, supaya ujung garis = total.
  const dasar = k.pendapatan.kini - k.pendapatan.harian.reduce((a, d) => a + d.nilai, 0);
  const pendapatanKumulatif: number[] = [];
  for (const d of k.pendapatan.harian) pendapatanKumulatif.push((pendapatanKumulatif.at(-1) ?? dasar) + d.nilai);
  return {
    k,
    lbl: labelPeriode(k.periode),
    banding: k.banding,
    biaya,
    laba,
    labaLalu: k.pendapatan.lalu - biayaLalu,
    margin: persen(laba, k.pendapatan.kini),
    rasioBalas: persen(k.balasan.kini, k.balasan.masuk),
    konversi: persen(k.berbayar.kini, k.akun.pengguna),
    pendapatanKumulatif,
  };
}

const WARNA_PAKET = ["bg-accent", "bg-kunyit", "bg-nila", "bg-sambal"];
const urutPaket = (nama: string): number => {
  const i = ["starter", "bisnis", "pro"].indexOf(nama.toLowerCase());
  return i < 0 ? 9 : i;
};

/** Empat kartu grafik satu periode (anak langsung grid section "Angka kunci"). */
function KartuKunci({ a }: { a: AngkaPeriode }) {
  const { k, banding, biaya, laba, labaLalu, margin, rasioBalas, konversi, pendapatanKumulatif } = a;
  // Urut harga paket supaya warnanya tetap walau jumlahnya bergeser.
  const paket = [...k.berbayar.perPaket].sort((x, y) => urutPaket(x.nama) - urutPaket(y.nama)).slice(0, 4);
  const total = Math.max(1, paket.reduce((n, p) => n + p.jumlah, 0));
  return (
    <>
      <KartuGrafik
        latar="kuning"
        judul="Pendapatan"
        nilai={rupiahRingkas(k.pendapatan.kini)}
        kanan={banding && <LencanaUbah kini={k.pendapatan.kini} lalu={k.pendapatan.lalu} mode="selisih" format={rupiahRingkas} />}
      >
        <GarisIsi label="Pendapatan kumulatif sepanjang periode ini" data={pendapatanKumulatif} />
      </KartuGrafik>
      <KartuGrafik
        latar="hijau"
        judul="Pelanggan berbayar"
        nilai={angka(k.berbayar.kini)}
        warnaNilai="text-accent-hover"
        ket={konversi === null ? "Belum ada akun pengguna" : `${konversi}% dari ${angka(k.akun.pengguna)} akun pengguna`}
        kanan={banding && <LencanaUbah kini={k.berbayar.kini} lalu={k.berbayar.lalu} mode="selisih" pembanding="awal periode" />}
      >
        <div aria-hidden className="flex h-5 gap-[3px]">
          {paket.map((p, i) => (
            <span key={p.nama} className={`min-w-1.5 rounded-[2px] first:rounded-l-lg last:rounded-r-lg ${WARNA_PAKET[i]}`} style={{ flexGrow: p.jumlah / total, flexBasis: 0 }} />
          ))}
        </div>
        <p className="t-ik mt-3 flex flex-wrap gap-x-3.5 gap-y-1 text-muted">
          {paket.length === 0 && "Belum ada pelanggan berbayar"}
          {paket.map((p, i) => (
            <span key={p.nama} className="inline-flex items-center gap-1.5">
              <span aria-hidden className={`size-2.5 rounded-[3px] ${WARNA_PAKET[i]}`} /> {p.nama} {angka(p.jumlah)}
            </span>
          ))}
        </p>
      </KartuGrafik>
      <KartuGrafik
        judul="Balasan AI"
        nilai={angka(k.balasan.kini)}
        ket={rasioBalas === null ? "Belum ada pesan masuk" : `${rasioBalas}% dari ${angka(k.balasan.masuk)} pesan masuk`}
        kanan={banding && <LencanaUbah kini={k.balasan.kini} lalu={k.balasan.lalu} />}
      >
        <BatangHari label="Balasan AI sepanjang periode ini" tinggi={60} data={emberHari(k.balasan.harian.map((d) => ({ tanggal: d.tanggal, nilai: d.dibalas })))} />
      </KartuGrafik>
      <KartuGrafik
        latar="putih"
        judul="Laba kotor"
        nilai={rupiahRingkas(laba)}
        warnaNilai={laba < 0 ? "text-danger" : ""}
        ket={margin === null ? "Belum ada pendapatan" : `Margin ${margin}%, pendapatan dikurangi biaya AI`}
        kanan={banding && <LencanaUbah kini={laba} lalu={labaLalu} mode="selisih" format={rupiahRingkas} latar="bg-subtle" />}
      >
        {/* Bukan BarisBatang: angka rupiah panjang menimpa batangnya di HP. */}
        <dl className="flex flex-col gap-1.5">
          {[
            { nama: "Pendapatan", nilai: k.pendapatan.kini, warna: "bg-accent" },
            { nama: "Biaya AI", nilai: biaya, warna: "bg-kunyit" },
          ].map((d) => (
            <div key={d.nama} className="flex h-7 items-center gap-3">
              <dt className="t-lk w-24 shrink-0">{d.nama}</dt>
              <dd className="flex min-w-0 flex-1 items-center gap-3">
                <span aria-hidden className="h-3 min-w-0 flex-1 overflow-hidden rounded-md bg-subtle">
                  {d.nilai > 0 && <span className={`block h-full min-w-3 rounded-md ${d.warna}`} style={{ width: `${(d.nilai / Math.max(1, k.pendapatan.kini, biaya)) * 100}%` }} />}
                </span>
                <span className="t-ln w-24 shrink-0 text-right tabular-nums">{rupiahRingkas(d.nilai)}</span>
              </dd>
            </div>
          ))}
        </dl>
      </KartuGrafik>
    </>
  );
}

const LBLX = (l: string) => l.charAt(0).toUpperCase() + l.slice(1);

/** Satu baris angka pendukung; seluruh barisnya tautan ke halaman terkait. */
function Pendukung({ href, label, nilai, ubah, children }: { href: string; label: string; nilai: ReactNode; ubah?: ReactNode; children: ReactNode }) {
  return (
    <Link href={href} data-analitik={label} className="group flex min-w-0 flex-col rounded-[14px] bg-santan px-4 py-3.5 transition-colors hover:bg-subtle">
      <span className="t-ik flex items-center justify-between gap-2 text-muted">
        {label}
        <ChevronRight className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" aria-hidden />
      </span>
      <span className="mt-1 flex flex-wrap items-center gap-2">
        <span className="t-k tabular-nums">{nilai}</span>
        {ubah}
      </span>
      <span className="t-ik mt-1 text-muted">{children}</span>
    </Link>
  );
}

type Nada = "bahaya" | "waspada";
const WARNA_NADA: Record<Nada, string> = { bahaya: "text-danger", waspada: "text-kunyit-tua" };
const LABEL_NADA: Record<Nada, string> = { bahaya: "Penting", waspada: "Perhatian" };

function Butir({ nada, ikon, judul, isi, href, children }: { nada: Nada; ikon: ReactNode; judul: ReactNode; isi: ReactNode; href: string; children?: ReactNode }) {
  return (
    <li className={kelasBaris}>
      <span className={`shrink-0 [&>svg]:size-6 ${WARNA_NADA[nada]}`}>
        {ikon}
        <span className="sr-only">{LABEL_NADA[nada]}:</span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="t-lb truncate">{judul}</p>
        <p className="t-in text-muted">{isi}</p>
        {children}
      </div>
      <Link href={href} data-analitik="Buka butir perhatian" className="btn btn-ghost btn-kecil shrink-0">
        Lihat<span className="sr-only"> {judul}</span>
      </Link>
    </li>
  );
}

function sisaWaktu(sampai: number, kini: number): string {
  const jam = (sampai - kini) / 3600;
  if (jam < 24) return jam < 1 ? "kurang dari 1 jam lagi" : `${Math.floor(jam)} jam lagi`;
  return `${Math.floor(jam / 24)} hari lagi`;
}

function PerluPerhatian({ k, terputus, kini }: { k: KpiAdmin; terputus: KpiAdmin["nomor"]["tertaut"]; kini: number }) {
  const jumlah = (terputus.length ? 1 : 0) + (k.menunggu.jumlah ? 1 : 0) + k.berakhir.length + k.kuotaMenipis.length;
  return (
    <section data-tur="admin-perhatian" aria-labelledby="judul-perhatian">
      <JudulBagian id="judul-perhatian" judul="Perlu perhatian" aksi={jumlah > 0 && <span className="t-lm inline-flex h-7 items-center rounded-lg bg-kunyit-soft px-2.5 text-kunyit-tua">{angka(jumlah)} butir</span>} />
      {jumlah === 0 ? (
        <p className="kosong t-in text-muted">Semua aman. Tidak ada nomor terputus, tagihan tertunda, langganan hampir habis, atau kuota menipis.</p>
      ) : (
        <ul data-analitik-privat>
          {terputus.length > 0 && (
            <Butir
              nada="bahaya"
              ikon={<WifiOff aria-hidden />}
              judul={`${angka(terputus.length)} nomor WhatsApp terputus`}
              isi={`AI tidak membalas di sana: ${terputus
                .slice(0, 2)
                .map((n) => n.email)
                .join(", ")}${terputus.length > 2 ? `, +${terputus.length - 2} lainnya` : ""}`}
              href={terputus.length === 1 ? `/admin/pengguna/${terputus[0].userId}` : "/admin/pengguna"}
            />
          )}
          {k.menunggu.jumlah > 0 && (
            <Butir
              nada="waspada"
              ikon={<Clock aria-hidden />}
              judul={`${angka(k.menunggu.jumlah)} pembayaran menunggu`}
              isi={`Rp${angka(k.menunggu.nilai)} belum dibayar (7 hari terakhir)`}
              href="/admin/transaksi"
            />
          )}
          {k.kuotaMenipis.map((q) => {
            const p = Math.round((q.terpakai / q.kuota) * 100);
            const habis = q.terpakai >= q.kuota;
            return (
              <Butir
                key={`kuota-${q.userId}`}
                nada={habis ? "bahaya" : "waspada"}
                ikon={<Gauge aria-hidden />}
                judul={q.email}
                isi={`${habis ? "Kuota habis" : `Kuota ${p}% terpakai`} · ${angka(q.terpakai)}/${angka(q.kuota)} balasan ${q.paket}`}
                href={`/admin/pengguna/${q.userId}`}
              >
                <span className="mt-1.5 block max-w-xs">
                  <Meter persen={p} label={`Kuota balasan ${q.email} terpakai`} nada={habis ? "bahaya" : "waspada"} />
                </span>
              </Butir>
            );
          })}
          {k.berakhir.map((b) => (
            <Butir
              key={`akhir-${b.userId}`}
              nada="waspada"
              ikon={<CalendarClock aria-hidden />}
              judul={b.email}
              isi={`${b.paket} berakhir ${tanggal(b.sampai)} · ${sisaWaktu(b.sampai, kini)}`}
              href={`/admin/pengguna/${b.userId}`}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Batang horizontal satu rona (besaran, bukan identitas): panjang = jumlah pelanggan aktif per paket. */
function PerPaket({ k, per }: { k: KpiAdmin; per: Record<Periode, AngkaPeriode> }) {
  const maks = Math.max(1, ...k.berbayar.perPaket.map((p) => p.jumlah));
  const gratis = Math.max(0, k.akun.pengguna - k.berbayar.kini);
  const konversi = persen(k.berbayar.kini, k.akun.pengguna);
  return (
    <section data-tur="admin-paket" aria-labelledby="judul-paket">
      <JudulBagian
        id="judul-paket"
        judul="Pelanggan aktif per paket"
        teks={`${angka(k.berbayar.kini)} berbayar · ${angka(gratis)} masih Gratis`}
        aksi={<TautanPanah href="/admin/paket">Paket & harga</TautanPanah>}
      />
      {k.berbayar.perPaket.length === 0 ? (
        <p className="kosong t-in text-muted">Belum ada pelanggan berbayar. Paket bisa diberikan manual dari halaman Pengguna.</p>
      ) : (
        <ul>
          {k.berbayar.perPaket.map((p) => {
            const bagian = persen(p.jumlah, k.berbayar.kini) ?? 0;
            return (
              <li key={p.nama} title={`${p.nama}: ${angka(p.jumlah)} pelanggan (${bagian}% dari berbayar)`} className="flex h-12 items-center gap-4">
                <span className="t-lk w-28 shrink-0 truncate">{p.nama}</span>
                <span aria-hidden className="h-3 min-w-0 flex-1 overflow-hidden rounded-md bg-subtle">
                  <span className="block h-full min-w-3 rounded-md bg-accent" style={{ width: `${(p.jumlah / maks) * 100}%` }} />
                </span>
                <span className="w-24 shrink-0 text-right tabular-nums">
                  <span className="t-ln">{angka(p.jumlah)}</span> <span className="t-ik text-muted">· {bagian}%</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <dl className="mt-3">
        <div className={`${kelasBaris} justify-between border-t`}>
          <dt>
            <span className="t-lb block">Konversi ke berbayar</span>
            <span className="t-in block text-muted">dari semua akun pengguna</span>
          </dt>
          <dd className="t-k">{konversi === null ? "–" : `${konversi}%`}</dd>
        </div>
        {PILIHAN_PERIODE.map(({ id }) => (
          <PanelPeriode key={id} id={id}>
            <div className={`${kelasBaris} justify-between`}>
              <dt>
                <span className="t-lb block">Pendapatan per pelanggan</span>
                <span className="t-in block text-muted">{LBLX(per[id].lbl)}</span>
              </dt>
              <dd className="t-k">{k.berbayar.kini ? rupiahRingkas(Math.round(per[id].k.pendapatan.kini / k.berbayar.kini)) : "–"}</dd>
            </div>
          </PanelPeriode>
        ))}
      </dl>
    </section>
  );
}

export function KerangkaKpi() {
  return (
    <div aria-hidden className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-[212px] animate-denyut rounded-[20px] bg-kunyit-soft" />
        <div className="h-[212px] animate-denyut rounded-[20px] bg-accent-soft/60" />
        <div className="h-[212px] animate-denyut rounded-[20px] bg-santan" />
        <div className="h-[212px] animate-denyut rounded-[20px] bg-subtle/60" />
      </div>
      <div>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="mt-4 h-20 animate-denyut border-b border-line" />
        ))}
      </div>
    </div>
  );
}
