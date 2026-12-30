import { Suspense } from "react";
import type { Metadata } from "next";
import { CircleAlert, CircleCheck, ExternalLink } from "@/components/ikon";
import { JudulBagian, KotakInfo } from "@/components/pola";
import { formatNomor } from "@/lib/format";
import { FOOTER_LEADS, KODE_LEADS, KODE_PEMBUKA, PERKIRAAN_BIAYA, TEMPLAT_LEADS, potongTemplatLeads } from "@/lib/leads/def";
import { hasilTemplat, kesiapanLeads, ringkasanLeads, statusKirim } from "@/lib/leads/leads";
import { requireStaf } from "@/lib/session";
import { KepalaLeads } from "../kepala-leads";
import { CobaLagi, KartuKirim, TombolTemplat } from "./form-kirim";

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
  if (!k.nomor) return <p className="kosong t-in text-muted">Nomor CS ChatGerCep belum dipilih. Pilih dulu di menu Follow-up WA.</p>;
  const belum = KODE_LEADS.filter((x) => !k.templat[x] || ["REJECTED", "GAGAL_AJU", "DRAFT"].includes(k.templat[x].status)).length;
  return (
    <>
      <section>
        <JudulBagian
          judul={`Nomor pengirim: ${k.nomor.label}`}
          teks={k.nomor.wa ? formatNomor(k.nomor.wa) : "Nomor belum diketahui"}
          aksi={
            <span className={`t-lm inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 ${k.resmi && k.terhubung ? "bg-accent-soft text-accent-hover" : "bg-kunyit-soft text-kunyit-tua"}`}>
              {k.resmi && k.terhubung ? <CircleCheck className="size-4" aria-hidden /> : <CircleAlert className="size-4" aria-hidden />}
              {!k.resmi ? "Belum memakai WhatsApp resmi" : k.terhubung ? "Tersambung lewat WhatsApp resmi" : "Terputus di SendWia"}
            </span>
          }
        />
        {k.resmi ? (
          <KotakInfo
            kolom={2}
            data={[
              { label: "Saldo SendWia", nilai: k.saldo === null ? "Belum terbaca" : rp(k.saldo), ket: k.saldo === null ? <CobaLagi /> : `Cukup untuk sekitar ${Math.floor(k.saldo / PERKIRAAN_BIAYA).toLocaleString("id-ID")} pesan` },
              { label: "Terpakai bulan ini", nilai: rp(k.biayaBulan) },
            ]}
          />
        ) : (
          <p className="t-ik text-muted">{k.galatSambung ?? "Sedang disambungkan dari server. Muat ulang halaman ini sebentar lagi."}</p>
        )}
      </section>

      <KartuKirim
        key={s.rem ?? ""}
        awal={s.setelan}
        hari={s.hari}
        antre={r.status.antre}
        rem={s.rem}
        tahan={s.tahan}
        saldo={k.saldo}
        halangan={!k.resmi ? "Menunggu nomor WhatsApp resmi tersambung." : !KODE_PEMBUKA.some((x) => k.templat[x]?.status === "APPROVED") ? "Menunggu pesan pembuka disetujui Meta." : null}
      />

      <section>
        <JudulBagian judul="Isi pesan" teks="Pembuka dipilih otomatis dari data tiap usaha. Bagian berwarna putih diisi nama, kota, rating, dan jenis usahanya. Hanya yang disetujui Meta yang dikirim." aksi={k.resmi ? <TombolTemplat belum={belum} /> : undefined} />
        <ul>
          {KODE_LEADS.map((x) => {
            const t = TEMPLAT_LEADS[x];
            const ada = k.templat[x];
            const h = hasil[x];
            const st = ada ? (STATUS[ada.status] ?? { teks: ada.status, kelas: "bg-subtle text-muted" }) : { teks: "Belum diajukan", kelas: "bg-subtle text-muted" };
            return (
              <li key={x} className="grid gap-3 border-b border-line py-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-12">
                <div>
                <p className="flex flex-wrap items-center gap-2">
                  <span className="t-ln">{t.judul}</span>
                  <span className={`t-lm inline-flex h-7 items-center rounded-lg px-2.5 ${st.kelas}`}>{st.teks}</span>
                </p>
                <p className="t-ik mt-1 text-muted">
                  {t.untuk}
                  {x !== "pengingat" && h && (
                    <b className="t-ln text-fg tabular-nums">
                      {" "}
                      Dibalas {h.balas.toLocaleString("id-ID")} dari {h.kirim.toLocaleString("id-ID")} ({Math.round((h.balas / h.kirim) * 100)}%).
                    </b>
                  )}
                </p>
                {ada?.alasan && <p className="t-ik mt-1 text-danger">{ada.alasan}</p>}
                </div>
                <div className="t-ik max-w-lg rounded-2xl rounded-tl-md bg-accent-soft px-4 py-3">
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
