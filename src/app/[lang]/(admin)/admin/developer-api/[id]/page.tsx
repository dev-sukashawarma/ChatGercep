import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@/components/ikon";
import Link from "@/components/link";
import { JudulBagian, KepalaHalaman } from "@/components/pola";
import { LABEL_STATUS_APLIKASI, labelFitur } from "@/lib/api-def";
import { sekarang } from "@/lib/db";
import { aplikasiById, biayaEfektif, daftarInstalasi, daftarKunci, fiturUntuk, hargaEfektif, pengaturanApi, statusLisensi } from "@/lib/developer-api";
import { angka, formatNomor, tanggal, waktuSingkatWib } from "@/lib/format";
import { sembunyikanKunci } from "@/lib/lisensi-def";
import { modeMesin } from "@/lib/mode";
import { requireDeveloper } from "@/lib/session";
import { FormKeputusan, FormStatus, FormTolak, TombolCabutKunci, TombolLepasStaf } from "../form-developer-api";
import { NADA_STATUS, labelNada } from "../umum";

const LABEL_LISENSI = { aktif: "Lisensi aktif", belum_bayar: "Belum bayar", ditangguhkan: "Ditangguhkan", dicabut: "Dicabut" } as const;

export default function HalamanDetailAplikasi(props: { params: Promise<{ id: string }> }) {
  if (modeMesin()) notFound();
  return (
    <div>
      <Link href="/admin/developer-api" className="t-lk mb-4 inline-flex items-center gap-1.5 text-accent hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Developer API
      </Link>
      <Suspense fallback={<div aria-hidden className="h-[520px] animate-denyut rounded-[20px] bg-subtle/60" />}>
        <Isi params={props.params} />
      </Suspense>
    </div>
  );
}

async function Isi({ params }: { params: Promise<{ id: string }> }) {
  await requireDeveloper();
  const id = Number((await params).id);
  const a = await aplikasiById(id);
  if (!a || a.mode === "sandbox") notFound(); // sandbox dikelola di kartu Sandbox / tab Sandbox
  const aktif = a.status === "disetujui" || a.status === "ditangguhkan";
  const umum = await pengaturanApi();
  const [kunci, instalasi, dibagikan] = await Promise.all([aktif || a.status === "dicabut" ? daftarKunci(a.id) : [], aktif ? daftarInstalasi(a.id) : [], fiturUntuk(a.user_id, umum)]);
  const kini = sekarang();
  const lisensi = statusLisensi(a, umum, kini);
  const biaya = biayaEfektif(a, umum);

  return (
    <div className="space-y-10">
      <div data-analitik-privat>
        <KepalaHalaman judul={a.nama} teks={`${a.pemilik} · ${a.email}`} />
        <p className="-mt-3 flex flex-wrap items-center gap-2">
          <span className={labelNada(NADA_STATUS[a.status])}>{LABEL_STATUS_APLIKASI[a.status]}</span>
          {lisensi && lisensi !== "aktif" && <span className={labelNada("kuning")}>{LABEL_LISENSI[lisensi]}</span>}
          {aktif && <span className={labelNada("abu")}>{biaya === "gratis" ? "Gratis" : `Rp${angka(hargaEfektif(a, umum))}/30 hari`}</span>}
        </p>
        <dl className="mt-4">
          {[
            ["Diajukan", tanggal(a.created_at)],
            ["Ditinjau", a.ditinjau_pada ? tanggal(a.ditinjau_pada) : "Belum"],
            ...(biaya === "berbayar" ? [["Dibayar sampai", a.dibayar_sampai ? tanggal(a.dibayar_sampai) : "Belum pernah"]] : []),
          ].map(([k, v]) => (
            <div key={k} className="t-in flex min-h-12 items-center justify-between gap-4 border-b border-line">
              <dt className="text-muted">{k}</dt>
              <dd className="t-ln">{v}</dd>
            </div>
          ))}
          <div className="t-in flex min-h-12 items-center justify-between gap-4 border-b border-line">
            <dt className="text-muted">Akun</dt>
            <dd>
              <Link href={`/admin/pengguna/${a.user_id}`} className="t-ln text-accent hover:underline">
                Kelola pengguna
              </Link>
            </dd>
          </div>
        </dl>
      </div>

      {a.alasan && (
        <p className="t-ik rounded-[14px] bg-danger-soft px-5 py-4 text-danger">
          <span className="t-lk">Alasan {a.status === "ditolak" ? "penolakan" : a.status === "dicabut" ? "pencabutan" : "penangguhan"}: </span>
          {a.alasan}
        </p>
      )}

      <div className="space-y-10">
        <div className="min-w-0 space-y-10">
          {(a.status === "menunggu" || a.status === "ditolak") && (
            <section>
              <JudulBagian judul={a.status === "ditolak" ? "Setujui ulang" : "Setujui pengajuan"} teks="Pilih fitur yang dibuka, biaya, dan batas. Developer lalu membuat API key sendiri di portalnya." />
              <FormKeputusan id={a.id} mode="setujui" fitur={a.fitur_diminta} diminta={a.fitur_diminta} global={dibagikan.fitur} biaya="ikut_umum" harga={null} batas={a.batas} umum={umum} />
            </section>
          )}
          {aktif && (
            <section>
              <JudulBagian judul="Fitur, biaya & batas" teks="Perubahan langsung dikirim ke semua mesin aplikasi ini lewat webhook lisensi." />
              <FormKeputusan id={a.id} mode="ubah" fitur={a.fitur} diminta={a.fitur_diminta} global={dibagikan.fitur} biaya={a.biaya} harga={a.harga_bulan} batas={a.batas} umum={umum} />
            </section>
          )}

          {aktif && (
            <section>
              <JudulBagian judul="Instalasi mesin" teks={`${instalasi.length} dari maks ${a.batas.instalasi} mesin`} />
              {instalasi.length ? (
                <ul className="border-t border-line">
                  {instalasi.map((i) => (
                    <li key={i.id} className="flex min-h-20 flex-wrap items-center justify-between gap-3 border-b border-line py-3">
                      <div className="min-w-0 flex-1">
                        <p className="t-lb truncate">{i.alamat}</p>
                        <p className="t-ik text-muted">
                          Versi {i.versi_mesin ?? "-"} · {angka(i.jumlah_nomor)} nomor · dipasang {tanggal(i.dibuat)}
                          {i.terakhir_sukses && ` · terhubung ${waktuSingkatWib(i.terakhir_sukses, kini)}`}
                        </p>
                        <p className="t-im font-mono text-faint">{i.id}</p>
                        {i.gagal_sejak && (
                          <p className="t-ik mt-1 text-danger">
                            Webhook lisensi gagal sejak {waktuSingkatWib(i.gagal_sejak, kini)}
                            {i.galat_terakhir && `: ${i.galat_terakhir}`}
                          </p>
                        )}
                      </div>
                      <TombolLepasStaf id={a.id} instalasiId={i.id} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="t-in border-y border-line py-7 text-muted">Belum ada mesin yang aktif.</p>
              )}
            </section>
          )}

          <section>
            <JudulBagian judul="Detail pengajuan" />
            <dl data-analitik-privat className="t-ik grid max-w-2xl gap-x-6 gap-y-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <dt className="text-muted">Kegunaan</dt>
                <dd className="mt-0.5 whitespace-pre-line">{a.kegunaan}</dd>
              </div>
              <div>
                <dt className="text-muted">Akun</dt>
                <dd className="t-lk">
                  {a.nama_akun || "-"} · {a.email}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Kontak WhatsApp</dt>
                <dd className="t-lk">
                  <a href={`https://wa.me/${a.kontak_wa}`} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                    {formatNomor(a.kontak_wa)}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-muted">Domain aplikasi</dt>
                <dd className="t-lk truncate">
                  {a.alamat_mesin ? (
                    <a href={a.alamat_mesin} target="_blank" rel="noopener noreferrer nofollow" className="text-accent hover:underline">
                      {a.alamat_mesin}
                    </a>
                  ) : (
                    "-"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Perkiraan nomor</dt>
                <dd className="t-lk">{a.perkiraan_nomor !== null ? angka(a.perkiraan_nomor) : "-"}</dd>
              </div>
              {/* Kolom situs tidak ditanyakan lagi (diganti domain aplikasi); hanya tampil untuk pengajuan lama. */}
              {a.situs && (
                <div>
                  <dt className="text-muted">Situs</dt>
                  <dd className="t-lk truncate">
                    <a href={a.situs} target="_blank" rel="noopener noreferrer nofollow" className="text-accent hover:underline">
                      {a.situs}
                    </a>
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-muted">Fitur diminta</dt>
                <dd className="t-lk">{a.fitur_diminta.map(labelFitur).join(", ") || "-"}</dd>
              </div>
            </dl>
          </section>
        </div>

        <div className="min-w-0 space-y-10">
          {a.status === "menunggu" && (
            <section className="max-w-xl">
              <JudulBagian judul="Tolak pengajuan" />
              <FormTolak id={a.id} />
            </section>
          )}
          {aktif && (
            <section className="max-w-xl">
              <JudulBagian judul="Status layanan" />
              <FormStatus id={a.id} status={a.status as "disetujui" | "ditangguhkan"} />
            </section>
          )}
          {(aktif || kunci.length > 0) && (
            <section>
              <JudulBagian
                judul="API key"
                teks="Key utuh hanya dilihat developer sekali saat dibuat; di sini hanya awalannya."
                aksi={aktif && kunci.some((k) => !k.dicabut_pada && (k.berlaku_sampai === null || k.berlaku_sampai > kini)) && <TombolCabutKunci id={a.id} />}
              />
              {kunci.length ? (
                <ul className="border-t border-line">
                  {kunci.map((k) => {
                    const berlaku = !k.dicabut_pada && (k.berlaku_sampai === null || k.berlaku_sampai > kini);
                    return (
                      <li key={k.id} className="t-ik border-b border-line py-3">
                        <code className={`font-mono ${berlaku ? "" : "text-faint line-through"}`}>{sembunyikanKunci(k.awalan)}</code>
                        <p className="text-muted">
                          dibuat {tanggal(k.dibuat)}
                          {k.dicabut_pada ? ` · dicabut ${tanggal(k.dicabut_pada)}` : k.berlaku_sampai ? ` · ${k.berlaku_sampai > kini ? "berlaku sampai" : "kedaluwarsa"} ${waktuSingkatWib(k.berlaku_sampai, kini)}` : " · aktif"}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="t-in border-y border-line py-7 text-muted">Developer belum membuat key.</p>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
