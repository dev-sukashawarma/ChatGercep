import { JudulBagian, KotakInfo } from "@/components/pola";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, CircleAlert, CircleCheck, ExternalLink } from "@/components/ikon";
import { INFO_KEADAAN, KEADAAN_CRM } from "@/lib/crm-def";
import { type TemplatTersimpan, petaTemplat, statusAiCrm, statusCrmWa } from "@/lib/crm-wa";
import { statusOtomatis } from "@/lib/crm-wa-otomatis";
import { FOOTER_TEMPLAT, INFO_FOLLOWUP, KODE_FOLLOWUP, KODE_TEMPLAT, PERKIRAAN_TEMPLAT, TEMPLAT_CRM, TEMPLAT_FOLLOWUP, type TemplatDasar, potongTemplat } from "@/lib/crm-wa-def";
import { formatNomor, tanggal } from "@/lib/format";
import { requireStaf } from "@/lib/session";
import { KepalaCrm } from "../kepala-crm";
import { TombolTemplat } from "./form-resmi";
import { KartuOtomatis, PilihBalasan } from "./kartu-otomatis";

export const metadata: Metadata = { title: "WhatsApp resmi CRM" };

export default function HalamanResmi() {
  return (
    <div>
      <KepalaCrm aktif="resmi">Nomor WhatsApp resmi yang menyapa pemilik akun otomatis. Setelah dibalas, chat dilanjutkan ChatGerCep.</KepalaCrm>
      <Suspense fallback={<div aria-hidden className="h-[420px] animate-denyut rounded-[20px] bg-santan" />}>
        <Isi />
      </Suspense>
    </div>
  );
}

const STATUS: Record<string, { teks: string; kelas: string }> = {
  APPROVED: { teks: "Disetujui", kelas: "bg-accent-soft text-accent-hover" },
  REJECTED: { teks: "Ditolak", kelas: "bg-danger-soft text-danger" },
  PENDING: { teks: "Menunggu Meta", kelas: "bg-kunyit-soft text-kunyit-tua" },
  DRAFT: { teks: "Draf", kelas: "bg-subtle text-muted" },
};

async function Isi() {
  await requireStaf();
  const [s, peta] = await Promise.all([statusCrmWa(), petaTemplat()]);
  if (!s)
    return (
      <section className="rounded-[20px] bg-santan px-[22px] py-5">
        <h2 className="t-k">Nomor WhatsApp resmi belum tersambung</h2>
        <p className="t-in mt-1 max-w-2xl text-muted">CRM memakai nomor GercepBot. Halaman ini aktif otomatis setelah GercepBot tersambung ke WhatsApp resmi lewat SendWia. API key-nya dipasang di server.</p>
      </section>
    );

  const [oto, ai] = await Promise.all([statusOtomatis(), statusAiCrm()]);
  // Nomor bersama: follow-up memakai template GercepBot sendiri (menu Follow-up WA).
  const belum = (s.bersama ? KEADAAN_CRM : KODE_TEMPLAT).filter((k) => !peta[k] || ["REJECTED", "DRAFT"].includes(peta[k].status.toUpperCase())).length;
  return (
    <div className="space-y-5">
      <section>
        <JudulBagian
          judul={s.nama}
          teks={s.nomor ? formatNomor(s.nomor) : "Nomor tidak diketahui"}
          aksi={
            <span className={`t-lm inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 ${s.terhubung ? "bg-accent-soft text-accent-hover" : "bg-kunyit-soft text-kunyit-tua"}`}>
              {s.terhubung ? <CircleCheck className="size-4" aria-hidden /> : <CircleAlert className="size-4" aria-hidden />}
              {s.terhubung === null ? "SendWia tidak menjawab" : s.terhubung ? "Tersambung" : "Nomor terputus di SendWia"}
            </span>
          }
        />
        <KotakInfo
          kolom={3}
          data={[
            { label: "Saldo SendWia", nilai: s.saldo === null ? "Tidak terbaca" : `Rp${Math.floor(s.saldo).toLocaleString("id-ID")}` },
            { label: "API key", nilai: s.key, ket: s.uji ? "Mode uji, tidak benar-benar mengirim" : undefined, nada: s.uji ? "kuning" : "biasa" },
            s.bersama ? { label: "Dipakai bersama", nilai: ai?.otak ?? "GercepBot", ket: "Juga untuk Follow-up WA dan Cari leads" } : { label: "Disambungkan", nilai: tanggal(s.sejak) },
          ]}
        />
        {ai && (
          <div className="mt-5">
            {s.bersama ? (
              <p className="t-in text-muted">
                <b className="t-ln text-fg">Kalau pelanggan membalas,</b> AI {ai.otak} langsung menjawab di chat yang sama. Percakapannya juga tampil di Inbox.
              </p>
            ) : (
              <PilihBalasan otak={ai.otak} pindah={ai.pindah} />
            )}
          </div>
        )}
      </section>

      <KartuOtomatis key={oto.rem?.pada ?? 0} awal={oto.setelan} menunggu={oto.menunggu} hari={oto.hari} rem={oto.rem?.alasan ?? null} tahan={oto.tahan} perkiraan={PERKIRAAN_TEMPLAT} />

      <section>
        <JudulBagian
          judul="Template pesan"
          teks={
            <>
              Template dipilih dari keadaan akun. Bagian <span className="rounded bg-accent-soft px-1 text-accent-hover">berwarna</span> diisi dari data tiap akun saat dikirim. Meta harus menyetujui templatenya dulu, dan
              bisa mengubah kategorinya.
            </>
          }
          aksi={<TombolTemplat belum={belum} />}
        />
        <ul className="border-t border-line">
          {KEADAAN_CRM.map((k) => (
            <BarisTemplat key={k} judul={INFO_KEADAAN[k].label} t={TEMPLAT_CRM[k]} ada={peta[k]} />
          ))}
        </ul>
        <div className="pt-6">
          <h3 className="t-k">Follow-up</h3>
          <p className="t-ik mt-0.5 text-muted">
            Dikirim menu{" "}
            <Link href="/admin/followup" className="t-lk text-accent hover:underline">
              Follow-up WA
            </Link>
            . {s.bersama ? "Template dan batas hariannya diatur di sana." : "Batas, anggaran, dan jeda per hari dihitung bersama sapaan di atas."}
          </p>
        </div>
        {!s.bersama && (
          <ul className="border-t border-line">
            {KODE_FOLLOWUP.map((k) => (
              <BarisTemplat key={k} judul={INFO_FOLLOWUP[k]} t={TEMPLAT_FOLLOWUP[k]} ada={peta[k]} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function BarisTemplat({ judul, t, ada }: { judul: string; t: TemplatDasar; ada: TemplatTersimpan | undefined }) {
  const st = ada ? (STATUS[ada.status.toUpperCase()] ?? { teks: ada.status, kelas: "bg-subtle text-muted" }) : { teks: "Belum diajukan", kelas: "bg-subtle text-muted" };
  return (
    <li className="border-b border-line">
      <details className="group">
        <summary className="flex min-h-20 cursor-pointer list-none items-center gap-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="t-lb block">{judul}</span>
            <span className="t-ik block truncate text-muted">
              {(ada?.kategori ?? t.kategori) === "UTILITY" ? "Utility" : "Marketing"}
              {ada?.alasan ? <span className="text-danger"> · Alasan Meta: {ada.alasan}</span> : null}
            </span>
          </span>
          <span className={`t-lm inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 ${st.kelas}`}>{st.teks}</span>
          <ChevronRight className="size-5 shrink-0 text-muted transition-transform group-open:rotate-90" aria-hidden />
        </summary>
        <div className="max-w-2xl min-w-0 pb-5">
          <div className="rounded-[14px] bg-santan px-5 py-4">
            <p className="t-ik whitespace-pre-line">
              {potongTemplat(t).map((p, i) =>
                p.label ? (
                  <span key={i} title={p.label} className="rounded bg-accent-soft box-decoration-clone px-1 py-0.5 text-accent-hover">
                    {p.teks}
                  </span>
                ) : (
                  p.teks
                ),
              )}
            </p>
            <p className="t-im mt-1.5 text-muted">{FOOTER_TEMPLAT}</p>
          </div>
          {t.tombol && (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="t-lk inline-flex items-center gap-1.5 text-accent">
                <ExternalLink className="size-4" aria-hidden /> {t.tombol}
              </span>
              <span className="t-im text-muted">Membuka halaman bayar akun itu, tanpa login.</span>
            </p>
          )}
          <p className="t-lk mt-4">Contoh isi yang bisa muncul</p>
          <dl className="t-ik mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-[150px_minmax(0,1fr)]">
            {t.variabel.map((v) => (
              <div key={v.label} className="contents">
                <dt className="text-muted">{v.label}</dt>
                <dd className="mb-1.5 sm:mb-0">
                  {v.contoh.map((c) => (
                    <span key={c} className="block">
                      {c}
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
          {ada?.alasan && <p className="t-ik mt-2 text-danger">Alasan Meta: {ada.alasan}</p>}
        </div>
      </details>
    </li>
  );
}
