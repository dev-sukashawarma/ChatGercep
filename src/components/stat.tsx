import { Minus, TrendingDown, TrendingUp } from "@/components/ikon";
import { angka } from "@/lib/format";

/** Kepingan statistik murni (tanpa state): dipakai Server maupun Client Component. */

/** Bilah persentase: isi aksen, jalur = langkah lebih terang dari rona yang sama. */
const NADA_METER = {
  normal: ["bg-accent-soft", "bg-accent"],
  waspada: ["bg-warning-soft", "bg-warning"],
  bahaya: ["bg-danger-soft", "bg-danger"],
} as const;

export function Meter({ persen, label, nada = "normal" }: { persen: number; label: string; nada?: keyof typeof NADA_METER }) {
  const p = Math.max(0, Math.min(100, persen));
  const [jalur, isi] = NADA_METER[nada];
  return (
    <div role="meter" aria-label={label} aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} className={`h-1.5 overflow-hidden rounded-full ${jalur}`}>
      <div className={`h-full rounded-full ${isi} transition-[width] duration-700`} style={{ width: `${p}%` }} />
    </div>
  );
}

/** Perubahan ringkas di sudut kartu atau baris: panah + angka; pembandingnya terbaca pembaca layar dan saat disorot. */
export function LencanaUbah({
  kini,
  lalu,
  mode = "persen",
  format = (n: number) => angka(n),
  pembanding = "periode sebelumnya",
  latar = "bg-white",
}: {
  kini: number;
  lalu: number;
  mode?: "persen" | "selisih";
  format?: (n: number) => string;
  pembanding?: string;
  latar?: string;
}) {
  const beda = kini - lalu;
  const persen = mode === "persen" && lalu > 0 ? (beda / lalu) * 100 : null;
  const teks =
    beda === 0
      ? "Sama"
      : `${beda > 0 ? "+" : "−"}${persen !== null ? `${Math.abs(persen) < 10 ? Math.abs(persen).toLocaleString("id-ID", { maximumFractionDigits: 1 }) : angka(Math.round(Math.abs(persen)))}%` : format(Math.abs(beda))}`;
  return (
    <span title={`Dibanding ${pembanding}`} className={`t-lm inline-flex items-center gap-1 rounded-lg py-1 pr-2 pl-1.5 whitespace-nowrap ${latar} ${beda > 0 ? "text-accent-hover" : beda < 0 ? "text-danger" : "text-muted"}`}>
      {beda > 0 ? <TrendingUp className="size-4" aria-hidden /> : beda < 0 ? <TrendingDown className="size-4" aria-hidden /> : <Minus className="size-4" aria-hidden />}
      {teks}
      <span className="sr-only"> dibanding {pembanding}</span>
    </span>
  );
}

const TANGGAL_PENDEK = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", day: "numeric", month: "short" });
const HARI_PENDEK = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "short" });

/** Deret harian jadi batang BatangHari: sampai 7 hari per hari, lebih panjang dijumlah menjadi 6 kelompok berurutan. */
export function emberHari(data: { tanggal: string; nilai: number }[]): { l: string; v: number }[] {
  const tgl = (t: string) => new Date(`${t}T00:00:00Z`);
  if (data.length <= 7) return data.map((d) => ({ l: HARI_PENDEK.format(tgl(d.tanggal)).replace(".", ""), v: d.nilai }));
  return Array.from({ length: 6 }, (_, i) => {
    const bagian = data.slice(Math.round((i * data.length) / 6), Math.round(((i + 1) * data.length) / 6));
    return { l: TANGGAL_PENDEK.format(tgl(bagian[0].tanggal)), v: bagian.reduce((a, d) => a + d.nilai, 0) };
  });
}
