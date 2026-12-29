import { Suspense } from "react";
import type { Metadata } from "next";
import { CircleAlert, CircleCheck, ExternalLink } from "@/components/ikon";
import { JudulBagian } from "@/components/pola";
import { formatNomor } from "@/lib/format";
import { FOOTER_LEADS, KODE_LEADS, KODE_PEMBUKA, PERKIRAAN_BIAYA, TEMPLAT_LEADS, potongTemplatLeads } from "@/lib/leads/def";
import { hasilTemplat, kesiapanLeads, ringkasanLeads, statusKirim } from "@/lib/leads/leads";
import { requireStaf } from "@/lib/session";
import { KepalaLeads } from "../kepala-leads";
import { KartuKirim, TombolTemplat } from "./form-kirim";

export const metadata: Metadata = { title: "Pengiriman leads" };

export default function HalamanKirim() {
  return (
    <div className="space-y-8">
      <KepalaLeads aktif="kirim">Nomor pengirim, jadwal, dan isi pesan untuk leads yang masuk antrean.</KepalaLeads>
      <Suspense fallback={<div aria-hidden className="h-[480px] animate-denyut rounded-[20px] bg-subtle/60" />}>
        <Isi />
      </Suspense>
    </div>
  );
}

const STATUS: Record<string, { teks: string; kelas: string }> = {
  APPROVED: { teks: "Disetujui", kelas: "bg-accent-soft text-accent-hover" },
  REJECTED: { teks: "Ditolak", kelas: "bg-danger-soft text-danger" },
  GAGAL_AJU: { teks: "Gagal diajukan", kelas: "bg-danger-soft text-danger" },
  PENDING: { teks: "Menunggu Meta", kelas: "bg-kunyit-soft text-kunyit-tua" },
};
const rp = (n: number) => `Rp${Math.floor(n).toLocaleString("id-ID")}`;

async function Isi() {
  await requireStaf();
  const [k, s, r, hasil] = await Promise.all([kesiapanLeads(), statusKirim(), ringkasanLeads(), hasilTemplat()]);
  if (!k.nomor) return <p className="t-in border-y border-line py-7 text-muted">Nomor CS ChatGerCep belum dipilih. Pilih dulu di menu Follow-up WA.</p>;
  const belum = KODE_LEADS.filter((x) => !k.templat[x] || ["REJECTED", "GAGAL_AJU", "DRAFT"].includes(k.templat[x].status)).length;
  return (
    <>
      <section>
        <JudulBagian judul="Nomor pengirim" />
        <div className="flex min-h-20 flex-wrap items-center gap-4 border-y border-line py-3">
          <div className="min-w-0 flex-1">
            <p className="t-lb">{k.nomor.label}</p>
            <p className="t-in text-muted tabular-nums">{k.nomor.wa ? formatNomor(k.nomor.wa) : "Nomor belum diketahui"}</p>
          </div>
          <span className={`t-lm inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 ${k.resmi && k.terhubung ? "bg-accent-soft text-accent-hover" : "bg-kunyit-soft text-kunyit-tua"}`}>
            {k.resmi && k.terhubung ? <CircleCheck className="size-4" aria-hidden /> : <CircleAlert className="size-4" aria-hidden />}
            {!k.resmi ? "Belum memakai WhatsApp resmi" : k.terhubung ? "Tersambung lewat WhatsApp resmi" : "Terputus di SendWia"}
          </span>
        </div>
        {!k.resmi && <p className="t-ik mt-3 max-w-xl text-muted">{k.galatSambung ?? "Sedang disambungkan dari server. Muat ulang halaman ini sebentar lagi."}</p>}
        {k.resmi && (
          <dl>
            <div className="flex min-h-20 items-center justify-between gap-4 border-b border-line py-3">
              <dt>
                <span className="t-lb block">Saldo SendWia</span>
                {k.saldo !== null && <span className="t-in block text-muted">Cukup untuk sekitar {Math.floor(k.saldo / PERKIRAAN_BIAYA).toLocaleString("id-ID")} pesan</span>}
              </dt>
              <dd className="t-k tabular-nums">{k.saldo === null ? "Tidak terbaca" : rp(k.saldo)}</dd>
            </div>
            <div className="flex min-h-20 items-center justify-between gap-4 border-b border-line py-3">
              <dt className="t-lb">Terpakai bulan ini</dt>
              <dd className="t-k tabular-nums">{rp(k.biayaBulan)}</dd>
            </div>
          </dl>
        )}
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

      <section>
        <JudulBagian judul="Isi pesan" teks="Pembuka dipilih otomatis dari data tiap usaha. Bagian berwarna putih diisi nama, kota, rating, dan jenis usahanya. Hanya yang disetujui Meta yang dikirim." />
        {k.resmi && (
          <div className="pb-3">
            <TombolTemplat belum={belum} />
          </div>
        )}
        <ul>
          {KODE_LEADS.map((x) => {
            const t = TEMPLAT_LEADS[x];
            const ada = k.templat[x];
            const h = hasil[x];
            const st = ada ? (STATUS[ada.status] ?? { teks: ada.status, kelas: "bg-subtle text-muted" }) : { teks: "Belum diajukan", kelas: "bg-subtle text-muted" };
            return (
              <li key={x} className="border-b border-line py-4">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="t-lb">{t.judul}</span>
                  <span className={`t-lm inline-flex h-7 items-center rounded-lg px-2.5 ${st.kelas}`}>{st.teks}</span>
                </p>
                <p className="t-in text-muted">
                  {t.untuk}
                  {x !== "pengingat" && h && (
                    <b className="t-ln text-fg tabular-nums">
                      {" "}
                      Dibalas {h.balas.toLocaleString("id-ID")} dari {h.kirim.toLocaleString("id-ID")} ({Math.round((h.balas / h.kirim) * 100)}%).
                    </b>
                  )}
                </p>
                {ada?.alasan && <p className="t-ik mt-1 text-danger">{ada.alasan}</p>}
                <div className="t-ik mt-3 ml-auto max-w-md rounded-2xl rounded-br-md bg-accent-soft px-4 py-3">
                  <p className="whitespace-pre-line">
                    {potongTemplatLeads(t).map((p, i) =>
                      p.berubah ? (
                        <span key={i} className="t-lk rounded bg-white box-decoration-clone px-1 py-0.5 text-accent-hover">
                          {p.teks}
                        </span>
                      ) : (
                        p.teks
                      ),
                    )}
                  </p>
                  <p className="t-im mt-2 text-muted">{FOOTER_LEADS}</p>
                  <p className="t-lk mt-3 flex items-center justify-center gap-1.5 border-t border-white pt-3 text-accent">
                    <ExternalLink className="size-4" aria-hidden /> {t.tombol.teks}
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
