import type { ReactNode } from "react";

/** Panel langkah di halaman Cari leads (FigCraft: Panel admin, "Cari leads"): latar berwarna, isinya kotak putih di atasnya. */
const NADA = { hijau: ["bg-accent-soft", "bg-accent text-white"], santan: ["bg-santan", "bg-kunyit text-fg"] } as const;
export const bayangKartu = "shadow-[0_1px_2px_rgba(74,46,24,0.08),0_6px_18px_rgba(74,46,24,0.06)]";

export function PanelLangkah({ nomor, nada, judul, teks, kanan, children }: { nomor: number; nada: keyof typeof NADA; judul: string; teks: string; kanan?: ReactNode; children: ReactNode }) {
  const [latar, lencana] = NADA[nada];
  return (
    <section aria-label={judul} className={`@container min-w-0 rounded-[20px] p-4 sm:p-6 ${latar}`}>
      <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-3.5">
        <div className="flex min-w-0 flex-1 basis-64 items-center gap-3.5">
          <span aria-hidden className={`t-k grid size-10 shrink-0 place-items-center rounded-xl ${lencana}`}>
            {nomor}
          </span>
          <div className="min-w-0">
            <h2 className="t-k">{judul}</h2>
            <p className="t-ik mt-0.5 text-muted">{teks}</p>
          </div>
        </div>
        {kanan}
      </div>
      {children}
    </section>
  );
}
