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
    <form action={aksi}>
      {KELOMPOK.map((k) => (
        <div key={k.judul} role="group" aria-label={k.judul} className="kelompok">
          <div>
            <p className="t-ln">{k.judul}</p>
            <p className="t-ik mt-0.5 text-muted">{k.ket}</p>
          </div>
          <div className="space-y-5">
            {k.angka.map((a) => {
              const d = ATURAN_ANGKA[a];
              return (
                <label key={a} className="block">
                  <span className="label">{d.label}</span>
                  <span className="flex items-center gap-3">
                    <input name={a} type="number" min={d.min} max={d.max} defaultValue={nilai[a]} required className="field max-w-40" />
                    <span className="t-ik shrink-0 text-muted">{d.satuan}</span>
                  </span>
                  <span className="t-im mt-1 block text-faint">
                    {d.bantu} Bawaan {d.bawaan.toLocaleString("id-ID")}, batas {d.min.toLocaleString("id-ID")}–{d.max.toLocaleString("id-ID")}.
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      ))}

      <div role="group" aria-label="Aturan untuk semua bot" className="kelompok">
        <div>
          <p className="t-ln">Aturan untuk semua bot</p>
          <p className="t-ik mt-0.5 text-muted">Berlaku di semua nomor dan akun, di atas instruksi tiap nomor. Tulis satu aturan per baris. Aturan supaya AI tidak mengarang sudah selalu aktif, tidak perlu ditulis lagi.</p>
        </div>
        <div>
        <textarea
          name="aturan_global"
          value={global}
          onChange={(e) => setGlobal(e.target.value)}
          maxLength={MAKS_ATURAN_GLOBAL}
          rows={7}
          placeholder={CONTOH_GLOBAL.join("\n")}
          aria-label="Aturan untuk semua bot"
          className="field"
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
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-5">
        <SubmitButton>Simpan aturan sistem</SubmitButton>
        <Pesan ok={!!hasil?.ok}>{hasil?.pesan}</Pesan>
      </div>
    </form>
  );
}
