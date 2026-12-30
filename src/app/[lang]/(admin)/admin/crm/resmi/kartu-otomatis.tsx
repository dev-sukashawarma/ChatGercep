"use client";

import { PilihOpsi } from "@/components/pilih-opsi";
import { JudulBagian } from "@/components/pola";
import { useState, useTransition } from "react";
import { CircleAlert, Loader2 } from "@/components/ikon";
import { crmWaOtomatisAction, crmWaPindahAction } from "@/app/actions-crm-wa";
import { INFO_KEADAAN, KEADAAN_CRM, type KeadaanCrm } from "@/lib/crm-def";
import { BATAS_OTOMATIS, type SetelanOtomatis } from "@/lib/crm-wa-def";

const angka = (n: number) => n.toLocaleString("id-ID");
const JAM = Array.from({ length: BATAS_OTOMATIS.jam[1] - BATAS_OTOMATIS.jam[0] + 1 }, (_, i) => BATAS_OTOMATIS.jam[0] + i);

function Sakelar({ nyala, ubah, sibuk, label }: { nyala: boolean; ubah: () => void; sibuk: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={nyala}
      aria-label={label}
      disabled={sibuk}
      onClick={ubah}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60 ${nyala ? "bg-accent" : "bg-line-strong"}`}
    >
      <span className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform ${nyala ? "translate-x-5" : ""}`} />
    </button>
  );
}

/** Sakelar & setelan sapaan otomatis. Menyalakan butuh konfirmasi karena langsung mengirim pesan berbayar. */
export function KartuOtomatis({ awal, menunggu, hari, rem, tahan, perkiraan }: {
  awal: SetelanOtomatis;
  menunggu: Partial<Record<KeadaanCrm, number>>;
  hari: { terkirim: number; biaya: number; dibalas: number };
  rem: string | null;
  tahan: string | null;
  /** Perkiraan rupiah per template (marketing + PPN), untuk gambaran biaya sebelum dinyalakan. */
  perkiraan: number;
}) {
  const [s, setS] = useState(awal);
  const [tersimpan, setTersimpan] = useState(awal);
  const [yakin, setYakin] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);
  const [sibuk, mulai] = useTransition();
  const simpan = (baru: SetelanOtomatis) =>
    mulai(async () => {
      const r = await crmWaOtomatisAction(baru);
      setPesan({ ok: r.ok, teks: r.pesan ?? "" });
      if (!r.ok) return;
      setS(baru);
      setTersimpan(baru);
      setYakin(false);
    });
  const antre = s.keadaan.reduce((n, k) => n + (menunggu[k] ?? 0), 0);
  const perHari = Math.min(antre, s.batasHari, Math.floor(s.anggaranHari / perkiraan));
  const berubah = JSON.stringify(s) !== JSON.stringify(tersimpan);

  return (
    <section>
      <JudulBagian
        judul="Sapaan otomatis"
        teks="Akun yang belum pernah dihubungi dikirimi satu template sesuai keadaannya dari nomor resmi."
        aksi={<Sakelar nyala={tersimpan.aktif} sibuk={sibuk} label="Sapaan otomatis" ubah={() => (tersimpan.aktif ? simpan({ ...tersimpan, aktif: false }) : setYakin(true))} />}
      />

      {rem && !tersimpan.aktif && (
        <p role="alert" className="t-ik mt-4 flex items-start gap-2 rounded-[14px] bg-danger-soft px-5 py-4 text-danger">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> Berhenti sendiri: {rem}. Cek isi template sebelum menyalakan lagi.
        </p>
      )}
      {yakin && (
        <div className="mt-4 rounded-[14px] bg-kunyit-soft px-5 py-4">
          <p className="t-ln">Nyalakan sapaan otomatis?</p>
          <p className="mt-1 t-ik text-muted">
            {antre > 0
              ? `${angka(antre)} akun menunggu. Sistem mengirim sekitar ${angka(perHari)} pesan per hari, perkiraan Rp${angka(perHari * perkiraan)} per hari dari saldo SendWia.`
              : "Belum ada akun yang menunggu. Akun baru akan disapa begitu memenuhi syarat."}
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

      <dl className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          ["Terkirim hari ini", `${angka(hari.terkirim)} / ${angka(tersimpan.batasHari)}`],
          ["Dibalas", angka(hari.dibalas)],
          ["Biaya hari ini", `Rp${angka(hari.biaya)}`],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0 rounded-[14px] bg-santan px-3 py-3 sm:px-4 sm:py-3.5">
            <dt className="t-ik text-muted">{k}</dt>
            <dd className="t-k mt-1 tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {tersimpan.aktif && tahan && <p className="t-ik mt-3 text-kunyit-tua">Sedang menunggu: {tahan}.</p>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          simpan(s);
        }}
        className="mt-6"
      >
        <fieldset>
          <legend className="t-ln">Siapa yang disapa</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {KEADAAN_CRM.map((k) => (
              <label key={k} className="opsi">
                <input
                  type="checkbox"
                  checked={s.keadaan.includes(k)}
                  onChange={(e) => setS({ ...s, keadaan: KEADAAN_CRM.filter((x) => (x === k ? e.target.checked : s.keadaan.includes(x))) })}
                  className="centang"
                />
                <span className="min-w-0 flex-1">{INFO_KEADAAN[k].label}</span>
                <span className="t-ik text-muted tabular-nums">{angka(menunggu[k] ?? 0)} menunggu</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="oto-batas" className="label">
              Maksimal pesan per hari
            </label>
            <input id="oto-batas" type="number" min={BATAS_OTOMATIS.batasHari[0]} max={BATAS_OTOMATIS.batasHari[1]} required value={s.batasHari || ""} onChange={(e) => setS({ ...s, batasHari: Number(e.target.value) })} className="field tabular-nums" />
          </div>
          <div>
            <label htmlFor="oto-anggaran" className="label">
              Anggaran per hari (Rp)
            </label>
            <input id="oto-anggaran" type="number" min={BATAS_OTOMATIS.anggaranHari[0]} max={BATAS_OTOMATIS.anggaranHari[1]} step={500} required value={s.anggaranHari || ""} onChange={(e) => setS({ ...s, anggaranHari: Number(e.target.value) })} className="field tabular-nums" />
          </div>
          {(
            [
              ["jamMulai", "Mulai jam (WIB)"],
              ["jamAkhir", "Sampai jam (WIB)"],
            ] as const
          ).map(([k, label]) => (
            <div key={k}>
              <label htmlFor={`oto-${k}`} className="label">
                {label}
              </label>
              <PilihOpsi
                id={`oto-${k}`}
                label={label}
                nilai={String(s[k])}
                onUbah={(v) => setS({ ...s, [k]: Number(v) })}
                opsi={JAM.map((j) => ({ id: String(j), label: `${String(j).padStart(2, "0")}.00`, mati: k === "jamMulai" ? j >= s.jamAkhir : j <= s.jamMulai }))}
              />
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!berubah || sibuk || yakin} className="btn btn-ghost">
            {sibuk && !yakin && <Loader2 className="size-4 animate-spin" aria-hidden />} Simpan setelan
          </button>
          {pesan && (
            <p role="status" className={`t-ik ${pesan.ok ? "text-accent" : "text-danger"}`}>
              {pesan.teks}
            </p>
          )}
        </div>
        <p className="mt-3 t-ik text-muted">Satu akun disapa paling banyak sekali per keadaan dalam 30 hari. Yang menolak tidak disapa lagi. Kalau banyak yang gagal atau menolak, sapaan berhenti sendiri.</p>
      </form>
    </section>
  );
}

/** Siapa yang melanjutkan setelah pelanggan membalas sapaan. */
export function PilihBalasan({ otak, pindah }: { otak: string | null; pindah: boolean }) {
  const [pilih, setPilih] = useState(pindah);
  const [galat, setGalat] = useState("");
  const [sibuk, mulai] = useTransition();
  const cs = otak ?? "nomor CS";
  const opsi = [
    { nilai: true, judul: `Lanjut di ${cs}`, isi: `Pelanggan dikirimi tautan ke ${cs}, lalu AI di sana yang membalas sampai closing. Biayanya hanya sapaan pertama.` },
    { nilai: false, judul: "Lanjut di nomor resmi", isi: "AI membalas langsung di nomor resmi. Bisa kena biaya per balasan setelah jatah gratis Meta habis." },
  ];
  return (
    <fieldset disabled={sibuk}>
      <legend className="t-ln">Kalau pelanggan membalas</legend>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {opsi.map((o) => (
          <label key={o.judul} className="t-ik opsi">
            <input
              type="radio"
              name="balasan-crm"
              checked={pilih === o.nilai}
              onChange={() =>
                mulai(async () => {
                  const r = await crmWaPindahAction(o.nilai);
                  if (r.ok) setPilih(o.nilai);
                  setGalat(r.ok ? "" : (r.pesan ?? "Gagal disimpan."));
                })
              }
              className="bulat shrink-0"
            />
            <span>
              <span className="t-ln block">{o.judul}</span>
              <span className="mt-0.5 block text-muted">{o.isi}</span>
            </span>
          </label>
        ))}
      </div>
      {!otak && <p className="mt-2 t-ik text-danger">Nomor CS ChatGerCep belum ditemukan atau belum tersambung, jadi balasan hanya masuk ke Inbox.</p>}
      {galat && <p className="mt-2 t-ik text-danger">{galat}</p>}
    </fieldset>
  );
}
