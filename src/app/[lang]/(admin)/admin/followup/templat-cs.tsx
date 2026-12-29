import { ExternalLink } from "lucide-react";
import { type KodeCs, TEMPLAT_CS, potongCs } from "@/lib/followup-templat";
import { statusMesinFollowup } from "@/lib/followup";
import { requireStaf } from "@/lib/session";

const STATUS: Record<string, { teks: string; kelas: string }> = {
  APPROVED: { teks: "Disetujui", kelas: "bg-success-soft text-success" },
  REJECTED: { teks: "Ditolak", kelas: "bg-danger-soft text-danger" },
  GAGAL_AJU: { teks: "Gagal diajukan", kelas: "bg-danger-soft text-danger" },
  PENDING: { teks: "Menunggu Meta", kelas: "bg-warning-soft text-warning" },
};

/** Template follow-up nomor CS di WhatsApp resmi beserta status persetujuannya; kosong selama nomor CS masih scan QR. */
export async function TemplatCs({ kode }: { kode: readonly KodeCs[] }) {
  await requireStaf();
  const m = await statusMesinFollowup();
  if (!m.csResmi || !m.nomor) return null;
  const { daftarTemplat } = await import("@/lib/wa-resmi");
  const ada = new Map((await daftarTemplat(m.nomor.id)).map((t) => [t.nama, t]));
  return (
    <section className="card overflow-hidden">
      <div className="border-b border-line p-5 sm:px-6">
        <h2 className="text-[15px] font-bold">Template di luar 24 jam</h2>
        <p className="mt-0.5 max-w-2xl text-[12.5px] text-muted">
          Dalam 24 jam sejak orangnya chat, pesan ditulis AI dan tidak memakai template. Bagian <span className="rounded bg-accent-soft px-1 font-medium text-accent">berwarna</span> diisi dari chat dan akun tiap orang.
        </p>
      </div>
      <ul className={`grid gap-px bg-line ${kode.length > 2 ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
        {kode.map((k) => {
          const t = TEMPLAT_CS[k];
          const x = ada.get(t.nama);
          const st = x ? (STATUS[x.status.toUpperCase()] ?? { teks: x.status, kelas: "bg-subtle text-muted" }) : { teks: "Belum diajukan", kelas: "bg-subtle text-muted" };
          return (
            <li key={k} className="bg-surface p-5 sm:p-6">
              <p className="flex flex-wrap items-center gap-2">
                <span className="text-[13.5px] font-semibold">{t.judul}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${st.kelas}`}>{st.teks}</span>
              </p>
              <p className="mt-0.5 text-[12.5px] text-muted">{t.untuk}</p>
              {x?.alasan && <p className="mt-1 text-[12.5px] text-danger">{x.alasan}</p>}
              <div className="mt-3 rounded-2xl rounded-tl-md bg-subtle p-4 text-[13px] leading-relaxed">
                <p className="whitespace-pre-line">
                  {potongCs(t).map((p, i) =>
                    p.berubah ? (
                      <span key={i} className="rounded bg-accent-soft box-decoration-clone px-1 py-0.5 font-medium text-accent">
                        {p.teks}
                      </span>
                    ) : (
                      p.teks
                    ),
                  )}
                </p>
                <p className="mt-2 text-[12px] text-muted">{t.ekstra.footer}</p>
                {t.ekstra.tombol && (
                  <p className="mt-3 flex items-center justify-center gap-1.5 border-t border-line pt-3 font-semibold text-accent">
                    <ExternalLink className="size-3.5" aria-hidden /> {t.ekstra.tombol.teks}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
