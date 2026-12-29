import { Suspense } from "react";
import Link from "next/link";
import { TrendingDown, TrendingUp } from "@/components/ikon";
import { TUR_ADMIN } from "@/components/isi-tur";
import { BatangHari, GarisIsi, KartuGrafik } from "@/components/kartu-grafik";
import { TurOtomatis } from "@/components/tur";
import { sekarang } from "@/lib/db";
import { angka, rupiahRingkas } from "@/lib/format";
import { type KpiAdmin, kpiAdminSemuaPeriode } from "@/lib/kpi";
import { turSelesai } from "@/lib/pengguna";
import { ringkasanAdmin } from "@/lib/ringkasan-admin";
import { requireStaf } from "@/lib/session";
import { infoSesi } from "@/lib/wa";
import { type PeriodeRingkas, RingkasanPeriode } from "./periode-klien";

/** Ringkasan panel admin: tiga kartu angka kunci, lalu apa yang perlu ditindak. Angka selengkapnya di /admin/rincian. */
export default function HalamanRingkasan() {
  return (
    <Suspense fallback={<Kerangka />}>
      <Isi />
    </Suspense>
  );
}

/** Jumlahkan deret harian menjadi `n` kelompok berurutan yang hampir sama panjang. */
function kelompokkan(nilai: number[], n: number): number[] {
  if (nilai.length <= n) return nilai;
  return Array.from({ length: n }, (_, i) => nilai.slice(Math.round((i * nilai.length) / n), Math.round(((i + 1) * nilai.length) / n)).reduce((a, x) => a + x, 0));
}

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const HARI = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "short" });

/** Batang pendaftar: per hari (7 hari), per pekan (30 hari), atau per bulan (tahun ini). */
function batang(id: PeriodeRingkas, hari: string[], daftar: Record<string, number>): { l: string; v: number }[] {
  const nilai = hari.map((t) => daftar[t] ?? 0);
  if (id === "7") return hari.map((t, i) => ({ l: HARI.format(new Date(`${t}T00:00:00Z`)).replace(".", ""), v: nilai[i] }));
  if (id === "30") return kelompokkan(nilai, 4).map((v, i) => ({ l: `Mgg ${i + 1}`, v }));
  const bulan = Number(hari[hari.length - 1].slice(5, 7));
  const per = Array<number>(bulan).fill(0);
  hari.forEach((t, i) => (per[Number(t.slice(5, 7)) - 1] += nilai[i]));
  return per.map((v, i) => ({ l: bulan > 6 ? BULAN[i].charAt(0) : BULAN[i], v }));
}

const WARNA_PAKET = ["bg-accent", "bg-kunyit", "bg-nila", "bg-sambal"];

function Kartu({ id, k, daftar }: { id: PeriodeRingkas; k: KpiAdmin; daftar: Record<string, number> }) {
  const beda = k.pendapatan.kini - k.pendapatan.lalu;
  const garis = kelompokkan(k.pendapatan.harian.map((d) => d.nilai), 10);
  // Urut harga paket (Starter, Bisnis, Pro) supaya warnanya tetap walau jumlahnya bergeser.
  const paket = [...k.berbayar.perPaket].sort((a, b) => urutPaket(a.nama) - urutPaket(b.nama)).slice(0, 4);
  const total = Math.max(1, paket.reduce((a, p) => a + p.jumlah, 0));
  const kelas = "rounded-[20px] outline-offset-2 transition-shadow hover:shadow-[0_0_0_2px_var(--c-line-strong)]";
  return (
    <section data-tur="admin-kpi" aria-label="Angka kunci" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <Link href={`/admin/rincian?periode=${id}`} className={kelas}>
        <KartuGrafik
          latar="kuning"
          className="h-full"
          judul="Pendapatan"
          nilai={rupiahRingkas(k.pendapatan.kini)}
          kanan={
            k.banding &&
            beda !== 0 && (
              <span className={`t-lm inline-flex items-center gap-1 rounded-lg bg-white py-1 pr-2 pl-1.5 whitespace-nowrap ${beda > 0 ? "text-accent-hover" : "text-danger"}`}>
                {beda > 0 ? <TrendingUp className="size-4" aria-hidden /> : <TrendingDown className="size-4" aria-hidden />}
                {beda > 0 ? "+" : "−"}
                {rupiahRingkas(Math.abs(beda))}
                <span className="sr-only"> dibanding periode sebelumnya</span>
              </span>
            )
          }
        >
          <GarisIsi label="Pendapatan sepanjang periode ini" data={garis} />
        </KartuGrafik>
      </Link>
      <Link href={`/admin/rincian?periode=${id}`} className={kelas}>
        <KartuGrafik latar="hijau" className="h-full" judul="Pelanggan berbayar" nilai={angka(k.berbayar.kini)} warnaNilai="text-accent-hover" ket={`dari ${angka(k.akun.pengguna)} akun`}>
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
      </Link>
      <Link href="/admin/pengguna" className={`${kelas} md:max-xl:col-span-2`}>
        <KartuGrafik className="h-full" judul="Pendaftar baru" nilai={angka(k.akun.baruKini)}>
          <BatangHari label="Pendaftar baru sepanjang periode ini" tinggi={70} data={batang(id, k.hari, daftar)} />
        </KartuGrafik>
      </Link>
    </section>
  );
}

const urutPaket = (nama: string): number => {
  const i = ["starter", "bisnis", "pro"].indexOf(nama.toLowerCase());
  return i < 0 ? 9 : i;
};

async function Isi() {
  const admin = await requireStaf();
  const [semua, r, tur] = await Promise.all([kpiAdminSemuaPeriode(), ringkasanAdmin(), turSelesai(admin.id)]);
  const k = semua.semua;
  // Nomor yang sudah tertaut tetapi tidak tersambung sekarang (STARTING = sedang menyambung, dianggap wajar).
  const terputus = k.nomor.tertaut.filter((n) => !["WORKING", "STARTING"].includes(infoSesi(n.sesi).status));
  const lama = r.pengembalian.tertua === null ? 0 : Math.floor((sekarang() - r.pengembalian.tertua) / 86400);
  const tindak = [
    { n: r.pengembalian.jumlah, judul: "pengembalian dana", teks: lama > 0 ? `Paling lama menunggu ${lama} hari` : "Masuk hari ini", tombol: "Proses", href: "/admin/transaksi#pengembalian" },
    { n: terputus.length, judul: "nomor pelanggan terputus", teks: "AI mereka tidak bisa membalas", tombol: "Lihat", href: terputus.length === 1 ? `/admin/pengguna/${terputus[0].userId}` : "/admin/rincian" },
    { n: k.berakhir.length, judul: "paket habis minggu ini", teks: "Belum diperpanjang", tombol: "Sapa", href: "/admin/crm" },
    { n: k.menunggu.jumlah, judul: "tagihan belum dibayar", teks: `Total Rp${angka(k.menunggu.nilai)}`, tombol: "Lihat", href: "/admin/transaksi" },
    { n: k.kuotaMenipis.length, judul: "kuota balasan hampir habis", teks: "AI berhenti membalas begitu kuotanya habis", tombol: "Lihat", href: "/admin/rincian" },
  ].filter((x) => x.n > 0);
  return (
    <>
      <TurOtomatis nama="admin" langkah={TUR_ADMIN} sudah={tur.includes("admin")} />
      <RingkasanPeriode
        judul={<h1 className="t-h max-lg:text-[28px]">Ringkasan</h1>}
        isi={{ "7": <Kartu id="7" k={semua["7"]} daftar={r.daftar} />, "30": <Kartu id="30" k={semua["30"]} daftar={r.daftar} />, tahun: <Kartu id="tahun" k={semua.tahun} daftar={r.daftar} /> }}
      />
      <section data-tur="admin-perhatian" aria-labelledby="judul-tindak" className="mt-8">
        <h2 id="judul-tindak" className="t-g pb-3">
          Perlu ditindak
        </h2>
        {tindak.length === 0 ? (
          <p className="t-in border-y border-line py-7 text-muted">Tidak ada yang perlu ditindak sekarang.</p>
        ) : (
          <ul className="space-y-1">
            {tindak.map((x) => (
              <li key={x.judul} className="flex h-20 items-center gap-4 border-b border-line">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="t-lb truncate">
                    {angka(x.n)} {x.judul}
                  </p>
                  <p className="t-in truncate text-muted">{x.teks}</p>
                </div>
                <Link href={x.href} className="btn btn-ghost shrink-0">
                  {x.tombol}
                  <span className="sr-only"> {x.judul}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Kerangka() {
  return (
    <div aria-hidden>
      <div className="mb-8 h-[42px] w-44 animate-denyut rounded-lg bg-subtle" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div className="h-[212px] animate-denyut rounded-[20px] bg-kunyit-soft" />
        <div className="h-[212px] animate-denyut rounded-[20px] bg-accent-soft/60" />
        <div className="h-[212px] animate-denyut rounded-[20px] bg-santan md:max-xl:col-span-2" />
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="mt-4 h-20 animate-denyut border-b border-line" />
      ))}
    </div>
  );
}
