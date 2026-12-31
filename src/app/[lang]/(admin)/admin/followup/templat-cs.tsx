import { ExternalLink } from "@/components/ikon";
import { type KodeCs, TEMPLAT_CS, potongCs } from "@/lib/followup-templat";
import { statusMesinFollowup } from "@/lib/followup";
import { requireStaf } from "@/lib/session";
import { JudulBagian } from "@/components/pola";
import { kelasLabel } from "./tab-followup";

const STATUS: Record<string, { teks: string; kelas: string }> = {
  APPROVED: { teks: "Disetujui", kelas: "bg-accent-soft text-accent-hover" },
  REJECTED: { teks: "Ditolak", kelas: "bg-danger-soft text-danger" },
  GAGAL_AJU: { teks: "Gagal diajukan", kelas: "bg-danger-soft text-danger" },
  PENDING: { teks: "Menunggu Meta", kelas: "bg-kunyit-soft text-kunyit-tua" },
};

/** Template follow-up nomor CS di WhatsApp resmi beserta status persetujuannya; kosong selama nomor CS masih scan QR. */
export async function TemplatCs({ kode }: { kode: readonly KodeCs[] }) {
  await requireStaf();
  const m = await statusMesinFollowup();
  if (!m.csResmi || !m.nomor) return null;
  const { daftarTemplat } = await import("@/lib/wa-resmi");
  const daftar = await daftarTemplat(m.nomor.id);
  const ada = new Map(daftar.map((t) => [t.nama, t]));
  return (
    <section>
      <JudulBagian
        judul="Template di luar 24 jam"
        teks="Dalam 24 jam sejak orangnya chat, pesan ditulis AI dan tidak memakai template. Bagian berwarna putih diisi dari chat dan akun tiap orang."
      />
      <ul>
        {kode.map((k) => {
          const t = TEMPLAT_CS[k];
          const x = ada.get(t.nama);
          const st = x ? (STATUS[x.status.toUpperCase()] ?? { teks: x.status, kelas: "bg-subtle text-muted" }) : { teks: "Belum diajukan", kelas: "bg-subtle text-muted" };
          const lama = x?.status.toUpperCase() !== "APPROVED" && daftar.some((d) => d.kode_tahap === k && d.nama !== t.nama && d.status.toUpperCase() === "APPROVED");
          return (
            <li key={k} className="grid gap-3 border-b border-line py-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-12">
              <div>
              <p className="flex flex-wrap items-center gap-2">
                <span className="t-ln">{t.judul}</span>
                <span className={`${kelasLabel} ${st.kelas}`}>{st.teks}</span>
              </p>
              <p className="t-ik mt-1 text-muted">{t.untuk}</p>
              {lama && <p className="t-ik mt-1 text-kunyit-tua">Versi sebelumnya tetap dipakai sampai yang ini disetujui.</p>}
              {x?.alasan && <p className="t-ik mt-1 text-danger">{x.alasan}</p>}
              </div>
              <div className="t-ik max-w-lg rounded-2xl rounded-tl-md bg-accent-soft px-4 py-3">
                <p className="whitespace-pre-line">
                  {potongCs(t).map((p, i) =>
                    p.berubah ? (
                      <span key={i} className="t-lk rounded bg-white box-decoration-clone px-1 py-0.5 text-accent-hover">
                        {p.teks}
                      </span>
                    ) : (
                      p.teks
                    ),
                  )}
                </p>
                <p className="t-im mt-2 text-muted">{t.ekstra.footer}</p>
                {t.ekstra.tombol && (
                  <p className="t-lk mt-3 flex items-center justify-center gap-1.5 border-t border-white pt-3 text-accent">
                    <ExternalLink className="size-4" aria-hidden /> {t.ekstra.tombol.teks}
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
