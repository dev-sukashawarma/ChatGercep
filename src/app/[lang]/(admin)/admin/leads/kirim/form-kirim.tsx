"use client";

import { PilihOpsi } from "@/components/pilih-opsi";
import { JudulBagian } from "@/components/pola";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Loader2, RefreshCw, Send } from "@/components/ikon";
import { type HasilLeads, leadsSetelanAction, leadsTemplatAction } from "@/app/actions-leads";
import { BATAS_LEADS, JEDA_PENGINGAT_HARI, PERKIRAAN_BIAYA, type SetelanLeads, estimasiBiaya } from "@/lib/leads/def";

const angka = (n: number) => n.toLocaleString("id-ID");
const JAM = Array.from({ length: BATAS_LEADS.jam[1] - BATAS_LEADS.jam[0] + 1 }, (_, i) => BATAS_LEADS.jam[0] + i);

const Pesan = ({ h }: { h: HasilLeads | null }) =>
  h?.pesan ? (
    <div role="status" className={`t-ik ${h.ok && !h.gagal ? "text-accent-hover" : "text-danger"}`}>
      <p>{h.pesan}</p>
      {h.gagal?.map((g) => (
        <p key={g} className="mt-1 break-words">
          {g}
        </p>
      ))}
    </div>
  ) : null;

/** Saldo gagal dibaca (SendWia sedang lambat): ambil lagi tanpa memuat ulang seluruh halaman. */
export function CobaLagi() {
  const router = useRouter();
  const [sibuk, mulai] = useTransition();
  return (
    <button type="button" disabled={sibuk} onClick={() => mulai(() => router.refresh())} className="t-lk inline-flex min-h-8 items-center gap-1.5 text-accent hover:underline disabled:opacity-60">
      <RefreshCw className={`size-4 ${sibuk ? "animate-spin" : ""}`} aria-hidden /> SendWia belum menjawab, coba lagi
    </button>
  );
}

const rp = (n: number) => `Rp${angka(Math.abs(n))}`;
/** Berapa yang akan terpotong dari saldo SendWia, dihitung ulang langsung saat batas harian atau pengingat diubah. */
function Estimasi({ antre, batasHari, saldo, pengingat }: { antre: number; batasHari: number; saldo: number | null; pengingat: boolean }) {
  const e = estimasiBiaya(antre, batasHari, saldo, pengingat);
  const kurang = e.sisa !== null && e.sisa < 0;
  const semua = e.total + e.pengingat;
  return (
    <div className={`mt-3 rounded-[14px] px-4 py-4 sm:px-5 ${kurang ? "bg-danger-soft" : "bg-accent-soft"}`}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="t-ik text-muted">Perkiraan biaya antrean</p>
          <p className="t-g mt-0.5 tabular-nums">{rp(e.total)}</p>
          <p className="t-ik mt-0.5 text-muted tabular-nums">{antre > 0 ? `${angka(antre)} pesan, sekitar ${rp(PERKIRAAN_BIAYA)} per pesan` : `Antrean kosong. Tiap pesan sekitar ${rp(PERKIRAAN_BIAYA)}.`}</p>
        </div>
        {antre > 0 && (
          <dl className="flex flex-wrap gap-x-8 gap-y-2.5">
            {[
              ["Per hari", rp(e.perHari)],
              ["Selesai dalam", `${angka(e.hari)} hari`],
              ...(e.pengingat ? [["Pengingat, paling banyak", rp(e.pengingat)]] : []),
              [kurang ? "Saldo kurang" : "Sisa saldo", e.sisa === null ? "Belum terbaca" : rp(e.sisa)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="t-im text-muted">{k}</dt>
                <dd className={`t-ln tabular-nums ${kurang && k === "Saldo kurang" ? "text-danger" : ""}`}>{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {antre > 0 && saldo !== null && (
        <div aria-hidden className="mt-3.5 h-2 overflow-hidden rounded-full bg-surface">
          <span className={`block h-full rounded-full ${kurang ? "bg-danger" : "bg-accent"}`} style={{ width: `${saldo > 0 ? Math.min(100, Math.max(1, (semua / saldo) * 100)) : 100}%` }} />
        </div>
      )}
      {antre > 0 && <p className={`t-ik mt-2.5 ${kurang ? "text-danger" : "text-muted"}`}>
        {kurang
          ? `Saldo hanya cukup untuk ${angka(e.cukup ?? 0)} dari ${angka(antre)} pesan${e.pengingat && e.cukup === antre ? ", belum termasuk pengingat" : ""}. Isi saldo di SendWia supaya pengiriman tidak berhenti di tengah.`
          : "Ini batas atas: yang sudah jadi pengguna atau pernah chat dilewati tanpa biaya."}
      </p>}
    </div>
  );
}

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
      <div className="flex flex-wrap gap-2.5">
        <button type="button" disabled={sedang} onClick={() => jalan("segarkan")} className="btn btn-ghost">
          <RefreshCw className={sedang && aksi === "segarkan" ? "animate-spin" : ""} aria-hidden /> Perbarui status
        </button>
        {belum > 0 && (
          <button type="button" disabled={sedang} onClick={() => jalan("ajukan")} className="btn btn-primary">
            {sedang && aksi === "ajukan" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send aria-hidden />} Ajukan {belum} pesan ke Meta
          </button>
        )}
      </div>
      <Pesan h={hasil} />
    </div>
  );
}

export function KartuKirim({ awal, hari, antre, rem, tahan, saldo, halangan }: {
  awal: SetelanLeads;
  hari: { terkirim: number; dibalas: number };
  antre: number;
  rem: string | null;
  tahan: string | null;
  saldo: number | null;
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
    <section>
      <JudulBagian
        judul="Kirim antrean"
        teks={halangan ?? "Leads yang Anda antrekan disapa satu per satu dengan jeda acak 1 sampai 3 menit. Yang dicari otomatis punya sakelar sendiri di tab Leads."}
        aksi={
        <button
          type="button"
          role="switch"
          aria-checked={nyala}
          aria-label="Kirim antrean"
          disabled={sibuk || (!nyala && !!halangan)}
          onClick={() => (nyala ? simpan({ ...tersimpan, aktif: false }) : setYakin(true))}
          className={`relative h-[34px] w-[60px] shrink-0 rounded-full transition-colors before:absolute before:-inset-2 disabled:opacity-60 ${nyala ? "bg-accent" : "bg-line-strong"}`}
        >
          <span className={`absolute top-1 left-1 size-[26px] rounded-full bg-white transition-transform ${nyala ? "translate-x-[26px]" : ""}`} />
        </button>
        }
      />
      {rem && !nyala && (
        <p role="alert" className="t-ik mt-4 flex items-start gap-2 rounded-[14px] bg-danger-soft px-5 py-4 text-danger">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> Berhenti sendiri: {rem}. Cek isi pesan dan jenis usahanya sebelum menyalakan lagi.
        </p>
      )}
      {yakin && (
        <div className="mb-3 rounded-[14px] bg-kunyit-soft px-5 py-4">
          <p className="t-ln">Nyalakan pengiriman?</p>
          <p className="t-ik mt-1 text-muted">
            {antre > 0
              ? `${angka(antre)} lead di antrean, perkiraan ${rp(antre * PERKIRAAN_BIAYA)} dari saldo SendWia.${antre > s.batasHari ? ` Sekitar ${angka(perHari)} pesan (${rp(perHari * PERKIRAAN_BIAYA)}) per hari.` : ""}`
              : "Antrean masih kosong. Pesan mulai terkirim begitu ada lead yang diantrekan."}{" "}
            Mereka belum pernah menghubungi kita, jadi mulai dari jumlah kecil. Terlalu banyak yang memblokir bisa membuat Meta membatasi nomor ini.
          </p>
          <div className="mt-3 flex gap-2.5">
            <button type="button" disabled={sibuk} onClick={() => simpan({ ...s, aktif: true })} className="btn btn-primary">
              {sibuk && <Loader2 className="size-4 animate-spin" aria-hidden />} Ya, nyalakan
            </button>
            <button type="button" disabled={sibuk} onClick={() => setYakin(false)} className="btn btn-ghost">
              Batal
            </button>
          </div>
        </div>
      )}
      <dl className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          ["Terkirim hari ini", `${angka(hari.terkirim)} / ${angka(tersimpan.batasHari)}`],
          ["Dibalas hari ini", angka(hari.dibalas)],
          ["Di antrean", angka(antre)],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0 rounded-[14px] bg-santan px-3 py-3 sm:px-4 sm:py-3.5">
            <dt className="t-ik text-muted">{k}</dt>
            <dd className="t-k mt-1 tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <Estimasi antre={antre} batasHari={s.batasHari} saldo={saldo} pengingat={s.pengingat} />
      {nyala && tahan && <p className="t-ik mt-3 text-kunyit-tua">Sedang menunggu: {tahan}.</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          simpan(s);
        }}
        className="pt-6"
      >
        <div className="grid gap-5 sm:grid-cols-3">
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
              <PilihOpsi
                id={`leads-${k}`}
                label={label}
                nilai={String(s[k])}
                onUbah={(v) => setS({ ...s, [k]: Number(v) })}
                opsi={JAM.map((j) => ({ id: String(j), label: `${String(j).padStart(2, "0")}.00`, mati: k === "jamMulai" ? j >= s.jamAkhir : j <= s.jamMulai }))}
              />
            </div>
          ))}
        </div>
        <label className="t-in mt-5 flex min-h-10 cursor-pointer items-center gap-3">
          <input type="checkbox" checked={s.pengingat} onChange={(e) => setS({ ...s, pengingat: e.target.checked })} className="size-5 shrink-0 accent-[var(--c-accent)]" />
          Kirim satu pengingat setelah {JEDA_PENGINGAT_HARI} hari ke yang sudah menerima tapi belum membalas
        </label>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!berubah || sibuk || yakin} className="btn btn-ghost">
            {sibuk && !yakin && <Loader2 className="size-4 animate-spin" aria-hidden />} Simpan setelan
          </button>
          <Pesan h={hasil} />
        </div>
        <p className="t-ik mt-3 text-muted">Pengguna ChatGerCep dan orang yang pernah chat dilewati. Yang membalas STOP tidak pernah dihubungi lagi.</p>
      </form>
    </section>
  );
}
