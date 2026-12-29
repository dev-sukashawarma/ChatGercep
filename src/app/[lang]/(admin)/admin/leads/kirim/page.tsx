import { Suspense } from "react";
import type { Metadata } from "next";
import { CircleAlert, CircleCheck, ExternalLink } from "lucide-react";
import { formatNomor } from "@/lib/format";
import { FOOTER_LEADS, KODE_LEADS, KODE_PEMBUKA, PERKIRAAN_BIAYA, TEMPLAT_LEADS, potongTemplatLeads } from "@/lib/leads/def";
import { hasilTemplat, kesiapanLeads, ringkasanLeads, statusKirim } from "@/lib/leads/leads";
import { requireStaf } from "@/lib/session";
import { KepalaLeads } from "../kepala-leads";
import { KartuKirim, TombolTemplat } from "./form-kirim";

export const metadata: Metadata = { title: "Pengiriman leads" };

export default function HalamanKirim() {
  return (
    <div className="space-y-6">
      <KepalaLeads aktif="kirim">Nomor pengirim, jadwal, dan isi pesan untuk leads yang masuk antrean.</KepalaLeads>
      <Suspense fallback={<div aria-hidden className="card h-[480px] animate-denyut" />}>
        <Isi />
      </Suspense>
    </div>
  );
}

const STATUS: Record<string, { teks: string; kelas: string }> = {
  APPROVED: { teks: "Disetujui", kelas: "bg-success-soft text-success" },
  REJECTED: { teks: "Ditolak", kelas: "bg-danger-soft text-danger" },
  GAGAL_AJU: { teks: "Gagal diajukan", kelas: "bg-danger-soft text-danger" },
  PENDING: { teks: "Menunggu Meta", kelas: "bg-warning-soft text-warning" },
};
const rp = (n: number) => `Rp${Math.floor(n).toLocaleString("id-ID")}`;

async function Isi() {
  await requireStaf();
  const [k, s, r, hasil] = await Promise.all([kesiapanLeads(), statusKirim(), ringkasanLeads(), hasilTemplat()]);
  if (!k.nomor) return <p className="card p-6 text-[13.5px] text-muted">Nomor CS ChatGerCep belum dipilih. Pilih dulu di menu Follow-up WA.</p>;
  const belum = KODE_LEADS.filter((x) => !k.templat[x] || ["REJECTED", "GAGAL_AJU", "DRAFT"].includes(k.templat[x].status)).length;
  return (
    <>
      <section className="card p-5 sm:p-6">
        <div className={k.resmi ? "grid gap-6 lg:grid-cols-2 lg:gap-10" : ""}>
          <div>
            <p className={`flex items-center gap-1.5 text-[13px] font-semibold ${k.resmi && k.terhubung ? "text-success" : "text-warning"}`}>
              {k.resmi && k.terhubung ? <CircleCheck className="size-4" aria-hidden /> : <CircleAlert className="size-4" aria-hidden />}
              {!k.resmi ? "Belum memakai WhatsApp resmi" : k.terhubung ? "Tersambung lewat WhatsApp resmi" : "Terputus di SendWia"}
            </p>
            <h2 className="mt-1 text-[18px] font-bold tracking-tight">{k.nomor.label}</h2>
            <p className="text-[13px] text-muted tabular-nums">{k.nomor.wa ? formatNomor(k.nomor.wa) : "Nomor belum diketahui"}</p>
            {!k.resmi && <p className="mt-3 max-w-xl text-[13px] text-muted">{k.galatSambung ?? "Sedang disambungkan dari server. Muat ulang halaman ini sebentar lagi."}</p>}
          </div>
          {k.resmi && (
            <dl className="grid grid-cols-2 gap-4 text-[13px] lg:border-l lg:border-line lg:pl-10">
              <div>
                <dt className="text-muted">Saldo SendWia</dt>
                <dd className="mt-0.5 text-[18px] font-bold tabular-nums">{k.saldo === null ? "Tidak terbaca" : rp(k.saldo)}</dd>
                {k.saldo !== null && <dd className="text-[12px] text-muted">Cukup untuk sekitar {Math.floor(k.saldo / PERKIRAAN_BIAYA).toLocaleString("id-ID")} pesan</dd>}
              </div>
              <div>
                <dt className="text-muted">Terpakai bulan ini</dt>
                <dd className="mt-0.5 text-[18px] font-bold tabular-nums">{rp(k.biayaBulan)}</dd>
              </div>
            </dl>
          )}
        </div>
      </section>

      <KartuKirim
        key={s.rem ?? ""}
        awal={s.setelan}
        hari={s.hari}
        antre={r.status.antre}
        rem={s.rem}
        tahan={s.tahan}
        perkiraan={PERKIRAAN_BIAYA}
        halangan={!k.resmi ? "Menunggu nomor WhatsApp resmi tersambung." : !KODE_PEMBUKA.some((x) => k.templat[x]?.status === "APPROVED") ? "Menunggu pesan pembuka disetujui Meta." : null}
      />

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line p-5 sm:px-6">
          <div className="max-w-xl min-w-0">
            <h2 className="text-[17px] font-semibold tracking-tight">Isi pesan</h2>
            <p className="mt-0.5 text-[13px] text-muted">
              Pembuka dipilih otomatis dari data tiap usaha. Bagian <span className="rounded bg-accent-soft px-1 font-medium text-accent">berwarna</span> diisi nama, kota, rating, dan jenis usahanya. Hanya yang disetujui Meta yang dikirim.
            </p>
          </div>
          {k.resmi && <TombolTemplat belum={belum} />}
        </div>
        <ul className="grid gap-px bg-line lg:grid-cols-2">
          {KODE_LEADS.map((x) => {
            const t = TEMPLAT_LEADS[x];
            const ada = k.templat[x];
            const h = hasil[x];
            const st = ada ? (STATUS[ada.status] ?? { teks: ada.status, kelas: "bg-subtle text-muted" }) : { teks: "Belum diajukan", kelas: "bg-subtle text-muted" };
            return (
              <li key={x} className="bg-surface p-5 sm:p-6">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="text-[14px] font-semibold">{t.judul}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${st.kelas}`}>{st.teks}</span>
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {t.untuk}
                  {x !== "pengingat" && h && (
                    <b className="font-semibold text-fg tabular-nums">
                      {" "}
                      Dibalas {h.balas.toLocaleString("id-ID")} dari {h.kirim.toLocaleString("id-ID")} ({Math.round((h.balas / h.kirim) * 100)}%).
                    </b>
                  )}
                </p>
                {ada?.alasan && <p className="mt-1 text-[12.5px] text-danger">{ada.alasan}</p>}
                <div className="mt-3 max-w-md rounded-2xl rounded-tl-md bg-subtle p-4 text-[13.5px] leading-relaxed">
                  <p className="whitespace-pre-line">
                    {potongTemplatLeads(t).map((p, i) =>
                      p.berubah ? (
                        <span key={i} className="rounded bg-accent-soft box-decoration-clone px-1 py-0.5 font-medium text-accent">
                          {p.teks}
                        </span>
                      ) : (
                        p.teks
                      ),
                    )}
                  </p>
                  <p className="mt-2 text-[12px] text-muted">{FOOTER_LEADS}</p>
                  <p className="mt-3 flex items-center justify-center gap-1.5 border-t border-line pt-3 text-[13px] font-semibold text-accent">
                    <ExternalLink className="size-3.5" aria-hidden /> {t.tombol.teks}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
