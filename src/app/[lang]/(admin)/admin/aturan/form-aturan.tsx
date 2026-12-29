"use client";

import { useActionState, useState } from "react";
import { adminAturanAction } from "@/app/actions";
import { Pesan, SubmitButton } from "@/components/ui";
import { ATURAN_ANGKA, type AturanSistem, type KunciAngka, MAKS_ATURAN_GLOBAL } from "@/lib/aturan-def";

const CONTOH_GLOBAL = [
  "Jangan pernah menjanjikan diskon atau gratis ongkir kecuali tertulis di Informasi Usaha.",
  "Jangan membahas politik, agama, atau SARA; arahkan kembali ke produk dengan sopan.",
  "Bila pelanggan marah atau mengancam, minta maaf singkat dan bilang tim kami akan membalas langsung di chat ini.",
  "Selalu tutup jawaban yang berisi harga dengan ajakan memesan.",
];

/** Kelompok tampilan; urutan sama dengan formulir. */
const KELOMPOK: { judul: string; ket: string; angka: KunciAngka[] }[] = [
  { judul: "Biaya & panjang balasan", ket: "Pagar biaya per balasan di Claude API.", angka: ["maks_token_balasan"] },
  { judul: "Peringatan di workspace pengguna", ket: "Peringatan Informasi Usaha selalu tampil selama ada nomor yang belum diisi; ambang peringatan kuota tetap bisa diatur.", angka: ["peringatan_kuota_persen"] },
];

export function FormAturan({ nilai }: { nilai: AturanSistem }) {
  const [hasil, aksi] = useActionState(adminAturanAction, null);
  const [global, setGlobal] = useState(nilai.aturan_global);

  return (
    <form action={aksi} className="space-y-8">
      {KELOMPOK.map((k) => (
        <fieldset key={k.judul}>
          <legend className="t-k">{k.judul}</legend>
          <p className="t-ik mt-1 text-muted">{k.ket}</p>
          <div className="mt-3 max-w-xl space-y-5">
            {k.angka.map((a) => {
              const d = ATURAN_ANGKA[a];
              return (
                <label key={a} className="block">
                  <span className="label">{d.label}</span>
                  <span className="flex items-center gap-3">
                    <input name={a} type="number" min={d.min} max={d.max} defaultValue={nilai[a]} required className="field" />
                    <span className="t-ik shrink-0 text-muted">{d.satuan}</span>
                  </span>
                  <span className="t-im mt-1 block text-faint">
                    {d.bantu} Bawaan {d.bawaan.toLocaleString("id-ID")}, batas {d.min.toLocaleString("id-ID")}–{d.max.toLocaleString("id-ID")}.
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}

      <fieldset className="max-w-xl">
        <legend className="t-k">Aturan untuk semua bot</legend>
        <p className="t-ik mt-1 text-muted">
          Ditambahkan ke setiap balasan AI di semua nomor dan semua akun, di atas instruksi masing-masing nomor. Tulis satu aturan per baris, kalimat perintah yang jelas. Aturan anti-halu
          (tidak mengarang harga, tidak mengaku manusia, tidak menjanjikan hal di luar data) sudah selalu aktif dan tidak bisa dimatikan dari sini.
        </p>
        <textarea
          name="aturan_global"
          value={global}
          onChange={(e) => setGlobal(e.target.value)}
          maxLength={MAKS_ATURAN_GLOBAL}
          rows={7}
          placeholder={CONTOH_GLOBAL.join("\n")}
          className="field mt-3 font-mono"
        />
        <div className="t-im mt-2 flex flex-col gap-2 text-faint">
          <span>
            {global.length.toLocaleString("id-ID")} / {MAKS_ATURAN_GLOBAL.toLocaleString("id-ID")} karakter
          </span>
          <span className="flex flex-wrap gap-1.5">
            {CONTOH_GLOBAL.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setGlobal((g) => (g.includes(c) ? g : `${g.trim()}${g.trim() ? "\n" : ""}${c}`))}
                className="btn btn-ghost btn-kecil"
                title={c}
              >
                + {c.split(" ").slice(0, 4).join(" ")}…
              </button>
            ))}
          </span>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <SubmitButton>Simpan aturan sistem</SubmitButton>
        <Pesan ok={!!hasil?.ok}>{hasil?.pesan}</Pesan>
      </div>
    </form>
  );
}
