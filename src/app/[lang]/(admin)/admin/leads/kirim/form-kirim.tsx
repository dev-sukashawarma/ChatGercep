"use client";

import { useState, useTransition } from "react";
import { CircleAlert, Loader2, RefreshCw, Send } from "lucide-react";
import { type HasilLeads, leadsSetelanAction, leadsTemplatAction } from "@/app/actions-leads";
import { BATAS_LEADS, JEDA_PENGINGAT_HARI, type SetelanLeads } from "@/lib/leads/def";

const angka = (n: number) => n.toLocaleString("id-ID");
const JAM = Array.from({ length: BATAS_LEADS.jam[1] - BATAS_LEADS.jam[0] + 1 }, (_, i) => BATAS_LEADS.jam[0] + i);

const Pesan = ({ h }: { h: HasilLeads | null }) =>
  h?.pesan ? (
    <div role="status" className={`text-[12.5px] ${h.ok && !h.gagal ? "text-success" : "text-danger"}`}>
      <p>{h.pesan}</p>
      {h.gagal?.map((g) => (
        <p key={g} className="mt-1 break-words">
          {g}
        </p>
      ))}
    </div>
  ) : null;

export function TombolTemplat({ belum }: { belum: number }) {
  const [hasil, setHasil] = useState<HasilLeads | null>(null);
  const [aksi, setAksi] = useState<"ajukan" | "segarkan" | null>(null);
  const [sedang, mulai] = useTransition();
  const jalan = (a: "ajukan" | "segarkan") => {
    setAksi(a);
    mulai(async () => setHasil(await leadsTemplatAction(a)));
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={sedang} onClick={() => jalan("segarkan")} className="btn btn-ghost">
          <RefreshCw className={`size-4 ${sedang && aksi === "segarkan" ? "animate-spin" : ""}`} aria-hidden /> Perbarui status
        </button>
        {belum > 0 && (
          <button type="button" disabled={sedang} onClick={() => jalan("ajukan")} className="btn btn-primary">
            {sedang && aksi === "ajukan" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />} Ajukan {belum} pesan ke Meta
          </button>
        )}
      </div>
      <Pesan h={hasil} />
    </div>
  );
}

export function KartuKirim({ awal, hari, antre, rem, tahan, perkiraan, halangan }: {
  awal: SetelanLeads;
  hari: { terkirim: number; dibalas: number };
  antre: number;
  rem: string | null;
  tahan: string | null;
  perkiraan: number;
  /** Yang masih kurang sebelum bisa dinyalakan; null = siap. */
  halangan: string | null;
}) {
  const [s, setS] = useState(awal);
  const [tersimpan, setTersimpan] = useState(awal);
  const [yakin, setYakin] = useState(false);
  const [hasil, setHasil] = useState<HasilLeads | null>(null);
  const [sibuk, mulai] = useTransition();
  const simpan = (baru: SetelanLeads) =>
    mulai(async () => {
      const r = await leadsSetelanAction(baru);
      setHasil(r);
      if (!r.ok) return;
      setS(baru);
      setTersimpan(baru);
      setYakin(false);
    });
  const nyala = tersimpan.aktif;
  const perHari = Math.min(antre, s.batasHari);
  const berubah = JSON.stringify(s) !== JSON.stringify(tersimpan);
  return (
    <section className="card overflow-hidden">
      <div className="flex items-start justify-between gap-4 p-5 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold tracking-tight">Kirim otomatis</h2>
          <p className="mt-0.5 max-w-xl text-[13px] text-muted">{halangan ?? "Leads di antrean disapa satu per satu dengan jeda acak 1 sampai 3 menit."}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={nyala}
          aria-label="Kirim otomatis"
          disabled={sibuk || (!nyala && !!halangan)}
          onClick={() => (nyala ? simpan({ ...tersimpan, aktif: false }) : setYakin(true))}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${nyala ? "bg-accent" : "bg-line-strong"}`}
        >
          <span className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform ${nyala ? "translate-x-5" : ""}`} />
        </button>
      </div>
      {rem && !nyala && (
        <p role="alert" className="mx-5 mb-4 flex items-start gap-2 rounded-xl bg-danger-soft px-3.5 py-3 text-[13px] text-danger sm:mx-6">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> Berhenti sendiri: {rem}. Cek isi pesan dan jenis usahanya sebelum menyalakan lagi.
        </p>
      )}
      {yakin && (
        <div className="mx-5 mb-4 rounded-xl bg-warning-soft px-4 py-3.5 sm:mx-6">
          <p className="text-[13.5px] font-semibold">Nyalakan pengiriman?</p>
          <p className="mt-1 text-[13px] text-muted">
            {antre > 0
              ? `${angka(antre)} lead di antrean. Sekitar ${angka(perHari)} pesan per hari, perkiraan Rp${angka(perHari * perkiraan)} per hari dari saldo SendWia.`
              : "Antrean masih kosong. Pesan mulai terkirim begitu ada lead yang diantrekan."}{" "}
            Mereka belum pernah menghubungi kita, jadi mulai dari jumlah kecil. Terlalu banyak yang memblokir bisa membuat Meta membatasi nomor ini.
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={sibuk} onClick={() => simpan({ ...s, aktif: true })} className="btn btn-primary">
              {sibuk && <Loader2 className="size-4 animate-spin" aria-hidden />} Ya, nyalakan
            </button>
            <button type="button" disabled={sibuk} onClick={() => setYakin(false)} className="btn btn-ghost">
              Batal
            </button>
          </div>
        </div>
      )}
      <dl className="grid grid-cols-3 gap-3 border-t border-line px-5 py-4 text-[13px] sm:px-6">
        {[
          ["Terkirim hari ini", `${angka(hari.terkirim)} / ${angka(tersimpan.batasHari)}`],
          ["Dibalas hari ini", angka(hari.dibalas)],
          ["Di antrean", angka(antre)],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-[12px] text-muted">{k}</dt>
            <dd className="mt-0.5 text-[16px] font-bold tabular-nums sm:text-[18px]">{v}</dd>
          </div>
        ))}
      </dl>
      {nyala && tahan && <p className="px-5 pb-4 text-[12.5px] text-warning sm:px-6">Sedang menunggu: {tahan}.</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          simpan(s);
        }}
        className="border-t border-line px-5 py-5 sm:px-6"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="leads-batas" className="label">
              Maksimal pesan per hari
            </label>
            <input id="leads-batas" type="number" min={BATAS_LEADS.batasHari[0]} max={BATAS_LEADS.batasHari[1]} required value={s.batasHari || ""} onChange={(e) => setS({ ...s, batasHari: Number(e.target.value) })} className="field tabular-nums" />
          </div>
          {(
            [
              ["jamMulai", "Mulai jam (WIB)"],
              ["jamAkhir", "Sampai jam (WIB)"],
            ] as const
          ).map(([k, label]) => (
            <div key={k}>
              <label htmlFor={`leads-${k}`} className="label">
                {label}
              </label>
              <select id={`leads-${k}`} value={s[k]} onChange={(e) => setS({ ...s, [k]: Number(e.target.value) })} className="field tabular-nums">
                {JAM.map((j) => (
                  <option key={j} value={j} disabled={k === "jamMulai" ? j >= s.jamAkhir : j <= s.jamMulai}>
                    {String(j).padStart(2, "0")}.00
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <label className="mt-4 flex min-h-10 cursor-pointer items-center gap-2.5 text-[13.5px]">
          <input type="checkbox" checked={s.pengingat} onChange={(e) => setS({ ...s, pengingat: e.target.checked })} className="size-4 shrink-0 accent-[var(--c-accent)]" />
          Kirim satu pengingat setelah {JEDA_PENGINGAT_HARI} hari ke yang sudah menerima tapi belum membalas
        </label>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!berubah || sibuk || yakin} className="btn btn-ghost border border-line">
            {sibuk && !yakin && <Loader2 className="size-4 animate-spin" aria-hidden />} Simpan setelan
          </button>
          <Pesan h={hasil} />
        </div>
        <p className="mt-3 text-[12.5px] text-muted">Pengguna ChatGerCep dan orang yang pernah chat dilewati. Yang membalas STOP tidak pernah dihubungi lagi.</p>
      </form>
    </section>
  );
}
