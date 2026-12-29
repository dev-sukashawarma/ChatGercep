import type { ReactNode } from "react";
import { type Bahasa, pembuatT } from "@/lib/bahasa";
import { angka } from "@/lib/format";
import { ApiIsi, CentangIsi, MatahariIsi, Snowflake } from "@/components/ikon";

/**
 * Kartu ringkas dashboard (ukuran dari FigCraft): tiap kartu menjawab satu pertanyaan lewat gambar, bukan angka polos.
 * Murni (tanpa state), jadi dipakai Server maupun Client Component, di Beranda, halaman Pelanggan, dan panel admin.
 */

const LATAR = { santan: "bg-santan px-[22px] py-5", hijau: "bg-accent-soft px-[22px] py-5", kuning: "bg-kunyit-soft px-[22px] py-5", putih: "border-[1.5px] border-line bg-surface px-[20.5px] py-[18.5px]" } as const;

export function KartuGrafik({
  judul,
  nilai,
  warnaNilai = "",
  ket,
  kanan,
  latar = "santan",
  children,
  className = "",
}: {
  judul: ReactNode;
  nilai?: ReactNode;
  warnaNilai?: string;
  ket?: ReactNode;
  /** Sudut kanan atas: perubahan, cincin persen, atau keterangan pendek. */
  kanan?: ReactNode;
  latar?: keyof typeof LATAR;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex min-h-[212px] min-w-0 flex-col rounded-[20px] ${LATAR[latar]} ${className}`}>
      <div className="flex items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="t-ln">{judul}</p>
          {nilai !== undefined && <p className={`t-ab whitespace-nowrap ${warnaNilai}`}>{nilai}</p>}
          {ket && <p className="t-ik text-muted">{ket}</p>}
        </div>
        {kanan && <div className="shrink-0">{kanan}</div>}
      </div>
      {children && <div className="mt-auto">{children}</div>}
    </div>
  );
}

/** Batang per hari/pekan; batang terakhir (sekarang) berwarna, sisanya redup. Nilainya terbaca pembaca layar. */
export function BatangHari({ data, label, b = "id", tinggi = 66 }: { data: { l: string; v: number }[]; label: string; b?: Bahasa; tinggi?: number }) {
  const maks = Math.max(1, ...data.map((d) => d.v));
  return (
    <ul aria-label={label} className="flex items-end">
      {data.map((d, i) => {
        const kini = i === data.length - 1;
        return (
          <li key={`${d.l}-${i}`} title={`${d.l}: ${angka(d.v, b)}`} className="min-w-0 flex-1 px-1 text-center">
            <span aria-hidden className={`block rounded-t-md rounded-b-[2px] ${kini ? "bg-accent" : "bg-batang"}`} style={{ height: Math.max(3, (tinggi * d.v) / maks) }} />
            <span className={`-mx-1 mt-1 block truncate ${kini ? "t-lm" : "t-im text-muted"}`}>{d.l}</span>
            <span className="sr-only">: {angka(d.v, b)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Garis berisi (pendapatan); titik di ujung = sekarang. */
export function GarisIsi({ data, label, tinggi = 80 }: { data: number[]; label: string; tinggi?: number }) {
  const L = 292;
  const maks = Math.max(1, ...data) * 1.05;
  const p = data.map((v, i) => [(L * i) / Math.max(1, data.length - 1), tinggi - ((tinggi - 8) * v) / maks] as const);
  const d = p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const akhir = p[p.length - 1];
  return (
    <div role="img" aria-label={label} className="relative" style={{ height: tinggi }}>
      <svg viewBox={`0 0 ${L} ${tinggi}`} preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full overflow-visible">
        <path d={`${d}L${L} ${tinggi}L0 ${tinggi}Z`} fill="#ffe4a3" />
        <path d={d} fill="none" stroke="var(--c-accent)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      </svg>
      {akhir && <span aria-hidden className="absolute size-3 rounded-full border-2 border-white bg-accent" style={{ right: -4, top: akhir[1] - 6 }} />}
    </div>
  );
}

/** Cincin persentase; null = belum ada yang bisa dihitung. */
export function Cincin({ persen, label }: { persen: number | null; label: string }) {
  const r = 41.5;
  const keliling = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, persen ?? 0));
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} className="relative size-24">
      <svg viewBox="0 0 96 96" aria-hidden className="size-full -rotate-90">
        <circle cx="48" cy="48" r={r} fill="none" stroke="#fff" strokeWidth="13" />
        {p > 0 && <circle cx="48" cy="48" r={r} fill="none" stroke="var(--c-accent)" strokeWidth="13" strokeLinecap={p >= 100 ? "butt" : "round"} strokeDasharray={`${(p / 100) * keliling} ${keliling}`} />}
      </svg>
      <span className="t-k absolute inset-0 grid place-items-center">{persen === null ? "–" : `${persen}%`}</span>
    </div>
  );
}

/** Baris bernama dengan batang sebanding dan jumlahnya. */
export function BarisBatang({ data, b = "id" }: { data: { nama: string; nilai: number; warna: string; ikon?: ReactNode }[]; b?: Bahasa }) {
  const maks = Math.max(1, ...data.map((d) => d.nilai));
  return (
    <dl className="flex flex-col gap-1.5">
      {data.map((d) => (
        <div key={d.nama} className="flex h-7 items-center">
          <dt className="t-lk flex w-[114px] shrink-0 items-center gap-2">
            {d.ikon}
            <span className="truncate">{d.nama}</span>
          </dt>
          <dd className="flex min-w-0 flex-1 items-center">
            <span aria-hidden className="h-3 min-w-0 flex-1 overflow-hidden rounded-md bg-subtle">
              {d.nilai > 0 && <span className="block h-full min-w-3 rounded-md" style={{ width: `${(d.nilai / maks) * 100}%`, background: d.warna }} />}
            </span>
            <span className="t-ln min-w-7 shrink-0 pl-2 text-right">{angka(d.nilai, b)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Status prospek: seberapa dekat tiap pelanggan dengan membeli, dinilai AI dari isi chatnya. */
export function KartuProspek({ hot, warm, cold, beli, ket, b, className }: { hot: number; warm: number; cold: number; beli: number; ket?: string; b: Bahasa; className?: string }) {
  const t = pembuatT(b);
  const total = hot + warm + cold + beli;
  return (
    <KartuGrafik latar="putih" className={className} judul={t("Status prospek", "Prospect status")} kanan={<p className="t-ik text-muted">{ket ?? t(`${angka(total)} orang hari ini`, `${angka(total, b)} ${total === 1 ? "person" : "people"} today`)}</p>}>
      <BarisBatang
        b={b}
        data={[
          { nama: t("Panas", "Hot"), nilai: hot, warna: "#bf3a21", ikon: <ApiIsi className="size-[18px] shrink-0 text-sambal" aria-hidden /> },
          { nama: t("Hangat", "Warm"), nilai: warm, warna: "#e5a41c", ikon: <MatahariIsi className="size-[18px] shrink-0 text-[#e5a41c]" aria-hidden /> },
          { nama: t("Dingin", "Cold"), nilai: cold, warna: "#3a5ba6", ikon: <Snowflake className="size-[18px] shrink-0 text-nila" aria-hidden /> },
          { nama: t("Sudah beli", "Bought"), nilai: beli, warna: "#0a7a58", ikon: <CentangIsi className="size-[18px] shrink-0 text-accent" aria-hidden /> },
        ]}
      />
    </KartuGrafik>
  );
}
