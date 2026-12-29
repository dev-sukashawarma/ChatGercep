import { Fragment, Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import LinkNiat from "@/components/link-niat";
import { CheckCheck, MessageCircleWarning } from "@/components/ikon";
import { JudulBagian, KepalaHalaman, Pemberitahuan, kelasButir, kelasSegmen } from "@/components/pola";
import { formatNomor, waktuSingkatWib } from "@/lib/format";
import { daftarFollowup, pengaturanFollowup, statusMesinFollowup } from "@/lib/followup";
import { type BarisFollowup, LABEL_ACK, LABEL_STATUS, type SetelanFollowup, type StatusFollowup } from "@/lib/followup-def";
import { MEREK } from "@/lib/merek";
import { semuaNomor } from "@/lib/numbers";
import { requireStaf } from "@/lib/session";
import { nomorSinkronCg } from "@/lib/sinkron-cg";
import { sekarang } from "@/lib/db";
import { FormFollowup, LepasRem } from "./form-followup";
import { PratinjauPesan } from "./pratinjau";
import { BarisKeadaan, Lipatan, TabFollowup, kelasLabel, kelasKeadaan } from "./tab-followup";
import { TemplatCs } from "./templat-cs";

export const metadata: Metadata = { title: `Follow-up WA · Admin · ${MEREK}` };

const URUTAN: StatusFollowup[] = ["antre", "terkirim", "dibalas", "selesai", "stop", "batal", "gagal"];

const NADA: Record<StatusFollowup, string> = {
  antre: "bg-subtle text-muted",
  terkirim: "bg-nila-soft text-nila",
  dibalas: "bg-accent-soft text-accent-hover",
  selesai: "bg-subtle text-muted",
  batal: "bg-subtle text-muted",
  stop: "bg-kunyit-soft text-kunyit-tua",
  gagal: "bg-danger-soft text-danger",
};

const ATURAN_RESMI = [
  "Hanya ke orang yang sudah pernah chat nomor CS. Yang sudah disapa dari menu CRM tidak disapa lagi.",
  "Paling banyak 2 pesan per akun: sapaan sesuai keadaan akunnya, lalu satu pengingat berisi paket yang pas dan tombol bayar.",
  "AI membaca chat-nya dulu. Yang sudah menolak, komplain, atau sudah membeli dilewati.",
  "Batas pesan dan anggaran per hari dihitung bersama sapaan CRM. Satu nomor paling banyak menerima satu pesan per 20 jam.",
  "Balasan \"stop / jangan hubungi\" dicatat permanen. Banyak yang gagal atau menolak = berhenti sendiri + notifikasi admin.",
];

const ATURAN_CS_RESMI = [
  "Hanya ke orang yang sudah pernah chat nomor CS, dari nomor CS itu sendiri.",
  "Dalam 24 jam sejak ia chat, pesannya ditulis AI per orang tanpa biaya template. Lewat dari itu memakai template yang disetujui Meta.",
  "AI membaca chat-nya dulu. Yang sudah menolak, komplain, atau sudah membeli dilewati.",
  "Jam kerja WIB, batas per hari, jeda acak 3–10 menit. Akun paling banyak 2 pesan, prospek paling banyak 3.",
  "Balasan \"stop / jangan hubungi\" dicatat permanen. Banyak yang tidak sampai = berhenti sendiri + notifikasi admin.",
];

const ATURAN = [
  "Hanya ke orang yang sudah pernah chat nomor CS (nomor scan, nomor \"teruskan ke\", isian admin, atau kode akun dari tombol Chat CS).",
  "Paling banyak 2 pesan per akun: sapaan, lalu satu pengingat bila tidak dibalas. Setelah itu berhenti selamanya.",
  "Jam kerja WIB, batas per hari, jeda acak 3–10 menit, teks ditulis AI per orang, tanpa tautan.",
  "Ritme manusia: online, mengetik sewajarnya, kirim, offline. Balasan dibaca (centang biru) lalu dijawab AI CS.",
  "Balasan \"stop / jangan hubungi\" dicatat permanen. Banyak centang satu = rem otomatis + notifikasi admin.",
];

async function Mesin() {
  await requireStaf();
  const [m, semua, cg] = await Promise.all([statusMesinFollowup(), semuaNomor(), nomorSinkronCg()]);
  const cgSet = new Set(cg);
  const pilihan = semua.filter((n) => n.wa_id || cgSet.has(n.id)).map((n) => ({ id: n.id, label: n.label, wa_id: n.wa_id, cg: cgSet.has(n.id) }));
  const resmi = m.setelan.lewat === "resmi";
  const jalan = m.setelan.aktif && !m.rem && !m.tahan && (resmi ? !!m.resmi && !!m.nomor : !!m.nomor?.terhubung);
  return (
    <div className="space-y-5">
      {m.rem && (
        <Pemberitahuan
          jenis="merah"
          role="alert"
          ikon={<MessageCircleWarning aria-hidden />}
          judul={`Rem otomatis aktif sejak ${waktuSingkatWib(m.rem.pada)}`}
          teks={`${m.rem.alasan}${resmi ? ". Cek isi template dan Inbox CRM sebelum melanjutkan." : " Periksa nomor CS (masih bisa mengirim? ada peringatan dari WhatsApp?) sebelum melanjutkan."}`}
          aksi={<LepasRem />}
        />
      )}
      <dl className={kelasKeadaan}>
        <BarisKeadaan judul="Status" isi={jalan ? "Berjalan" : m.rem ? "Direm" : m.setelan.aktif ? "Tertahan" : "Mati"} catatan={m.tahan ?? (!m.nomor ? "Nomor CS belum diatur" : resmi ? (m.resmi ? `Nomor resmi ${formatNomor(m.resmi.nomor)}` : "WhatsApp resmi belum disambungkan") : `${m.nomor.label} · ${m.nomor.terhubung ? "terhubung" : "TIDAK terhubung"}`)} />
        <BarisKeadaan judul="Terkirim hari ini" isi={`${m.kirimHariIni} / ${m.setelan.batasHarian}`} catatan={`Jam kirim ${m.setelan.jamMulai}.00–${m.setelan.jamSelesai}.00 WIB`} />
        <BarisKeadaan judul="Dalam antrean" isi={String(m.hitung.antre ?? 0)} catatan={`${m.hitung.terkirim ?? 0} menunggu balasan`} />
        <BarisKeadaan judul="Dibalas" isi={String(m.hitung.dibalas ?? 0)} catatan={`${m.hitung.stop ?? 0} minta berhenti`} />
      </dl>
      <section>
        <JudulBagian samping judul="Pengaturan" teks="Kapan, dari nomor mana, dan sebanyak apa pesannya dikirim. Tekan Simpan setelah mengubah." />
        <FormFollowup awal={m.setelan} nomor={pilihan} otomatisId={m.setelan.nomorId ? null : (cg[0] ?? null)} resmi={m.resmi ? `${m.resmi.nama} · ${formatNomor(m.resmi.nomor)}` : null} csResmi={m.csResmi && m.nomor ? `${m.nomor.label}${m.nomor.wa_id ? `, ${formatNomor(m.nomor.wa_id)}` : ""}` : null} />
      </section>
    </div>
  );
}

function Centang({ ack, pada }: { ack: number; pada: number | null }) {
  if (!pada) return <span className="text-faint">–</span>;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap" title={LABEL_ACK[Math.min(4, ack)]}>
      <CheckCheck className={`size-4 ${ack >= 4 ? "text-nila" : ack >= 3 ? "text-muted" : "text-faint"}`} aria-hidden />
      <span className="tabular-nums">{waktuSingkatWib(pada)}</span>
      <span className="sr-only">{LABEL_ACK[Math.min(4, ack)]}</span>
    </span>
  );
}

async function Riwayat({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaf();
  const sp = await searchParams;
  const mentah = typeof sp.status === "string" ? sp.status : "";
  const status = (URUTAN as string[]).includes(mentah) ? (mentah as StatusFollowup) : null;
  const [baris, setelan]: [BarisFollowup[], SetelanFollowup] = await Promise.all([daftarFollowup({ status, batas: 100 }), pengaturanFollowup()]);
  const resmi = setelan.lewat === "resmi";
  const kini = sekarang();
  const kosong = `Belum ada follow-up${status ? ` berstatus "${LABEL_STATUS[status]}"` : ""}.`;
  return (
    <section>
      <JudulBagian
        judul="Riwayat follow-up"
        teks={`100 terbaru. ${resmi ? "Buka “Pesan” untuk melihat isi yang terkirim." : "Buka “Pesan” untuk melihat, mengedit, atau menulis ulang pesan sebelum terkirim."} Centang abu = sampai HP, biru = dibaca.`}
      />
      <nav aria-label="Saring status" className={`${kelasSegmen} mb-3`}>
        <Saring href="/admin/followup" aktif={!status} label="Semua" />
        {URUTAN.map((s) => (
          <Saring key={s} href={`/admin/followup?status=${s}`} aktif={status === s} label={LABEL_STATUS[s]} />
        ))}
      </nav>

      {baris.length === 0 ? (
        <p className="kosong t-in text-muted">{kosong}</p>
      ) : (
        <>
          {/* HP & tablet: baris per akun. */}
          <ul data-analitik-privat className="xl:hidden">
            {baris.map((b) => (
              <li key={b.user_id} className="space-y-2.5 border-b border-line py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <LinkNiat href={`/admin/pengguna/${b.user_id}`} data-analitik="Buka pengguna" className="t-lb block truncate hover:text-accent hover:underline">
                      {b.nama_akun || "(tanpa nama)"}
                    </LinkNiat>
                    <span className="t-ik block truncate text-muted">{b.email}</span>
                  </div>
                  <span className={`${kelasLabel} ${NADA[b.status]}`}>{LABEL_STATUS[b.status]}</span>
                </div>
                <dl className="t-ik grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
                  <dt className="text-muted">Chat CS</dt>
                  <dd className="min-w-0 truncate">{b.tujuan || b.nama ? `${b.nama || "-"} · ${b.tujuan ? formatNomor(b.tujuan) : "nomor tersembunyi"}` : <span className="text-faint">belum ada</span>}</dd>
                  {b.status === "antre" && (
                    <>
                      <dt className="text-muted">Jadwal</dt>
                      <dd>{b.jadwal > kini ? waktuSingkatWib(b.jadwal) : "jatuh tempo"}</dd>
                    </>
                  )}
                  {b.terkirim1 && (
                    <>
                      <dt className="text-muted">Sapaan</dt>
                      <dd><Centang ack={b.ack1} pada={b.terkirim1} /></dd>
                    </>
                  )}
                  {(b.terkirim2 || b.status === "terkirim") && (
                    <>
                      <dt className="text-muted">Pengingat</dt>
                      <dd>{b.terkirim2 ? <Centang ack={b.ack2} pada={b.terkirim2} /> : waktuSingkatWib(b.jadwal)}</dd>
                    </>
                  )}
                  {b.dibalas && (
                    <>
                      <dt className="text-muted">Dibalas</dt>
                      <dd className="text-success">{waktuSingkatWib(b.dibalas)}</dd>
                    </>
                  )}
                </dl>
                {b.alasan && <p className="t-im text-muted">{b.alasan}</p>}
                <KotakPesan b={b} resmi={resmi} />
              </li>
            ))}
          </ul>

          {/* Layar lebar: tabel. */}
          <div className="hidden xl:block">
            <table className="w-full table-fixed text-left">
              <thead className="t-ik text-muted">
                <tr className="border-b border-line">
                  <th className="w-[26%] py-2.5 font-normal">Akun</th>
                  <th className="w-[20%] py-2.5 font-normal">Chat CS</th>
                  <th className="w-[16%] py-2.5 font-normal">Status</th>
                  <th className="w-[19%] py-2.5 font-normal">Terkirim</th>
                  <th className="py-2.5 font-normal">Keterangan</th>
                </tr>
              </thead>
              <tbody data-analitik-privat>
                {baris.map((b) => (
                  <Fragment key={b.user_id}>
                    <tr className={`h-[76px] ${resmi && !b.terkirim1 ? "border-b border-line" : ""}`}>
                      <td className="py-3 pr-3">
                        <LinkNiat href={`/admin/pengguna/${b.user_id}`} data-analitik="Buka pengguna" className="t-ln block truncate hover:text-accent hover:underline">
                          {b.nama_akun || "(tanpa nama)"}
                        </LinkNiat>
                        <span className="t-ik block truncate text-muted">{b.email}</span>
                      </td>
                      <td className="py-3 pr-3">
                        {b.tujuan || b.nama ? (
                          <>
                            <span className="t-ln block truncate">{b.nama || "-"}</span>
                            <span className="t-ik block text-muted tabular-nums">{b.tujuan ? formatNomor(b.tujuan) : "nomor tersembunyi"}</span>
                          </>
                        ) : (
                          <span className="text-faint">–</span>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <span className={`${kelasLabel} ${NADA[b.status]}`}>{LABEL_STATUS[b.status]}</span>
                        {b.status === "antre" && <span className="t-im mt-1 block text-muted">{b.jadwal > kini ? `mulai ${waktuSingkatWib(b.jadwal)}` : "jatuh tempo"}</span>}
                        {b.dibalas && <span className="t-im mt-1 block text-accent-hover">dibalas {waktuSingkatWib(b.dibalas)}</span>}
                      </td>
                      <td className="t-ik py-3 pr-3">
                        <span className="flex items-center gap-1.5">
                          <span className="text-muted">Sapaan</span> <Centang ack={b.ack1} pada={b.terkirim1} />
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="text-muted">Pengingat</span>
                          {b.terkirim2 ? <Centang ack={b.ack2} pada={b.terkirim2} /> : b.status === "terkirim" ? <span className="text-muted">{waktuSingkatWib(b.jadwal)}</span> : <span className="text-faint">–</span>}
                        </span>
                      </td>
                      <td className="t-ik py-3 text-muted">{b.alasan ?? "–"}</td>
                    </tr>
                    {!(resmi && !b.terkirim1) && (
                      <tr className="border-b border-line">
                        <td colSpan={5} className="pb-3">
                          <KotakPesan b={b} resmi={resmi} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

async function Aturan() {
  await requireStaf();
  const { setelan: { lewat }, csResmi } = await statusMesinFollowup();
  return (
    <Lipatan judul="Aturan kirim">
      <ul className="t-ik max-w-2xl list-disc space-y-2 pl-4 text-muted">
        {(csResmi ? ATURAN_CS_RESMI : lewat === "resmi" ? ATURAN_RESMI : ATURAN).map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </Lipatan>
  );
}

/** Lipatan "Pesan": draf / teks terkirim + edit & tulis ulang. Terbuka sendiri bila ada draf yang akan dikirim. */
function KotakPesan({ b, resmi }: { b: BarisFollowup; resmi: boolean }) {
  if (resmi && !b.terkirim1) return null; // isinya template: tidak ada draf yang bisa diubah
  const ubah = resmi ? null : ubahPesan(b);
  const draf = ubah === 1 ? b.pesan1 : ubah === 2 ? b.pesan2 : null;
  return (
    <details open={ubah !== null && !!draf}>
      <summary data-analitik="Lihat pesan follow-up" className="t-lk flex min-h-9 cursor-pointer items-center text-accent select-none">
        Pesan {ubah === 1 ? "sapaan" : ubah === 2 ? "pengingat" : "terkirim"}
        {ubah && !draf && <span className="t-ik ml-1 text-muted">· draf belum disiapkan</span>}
      </summary>
      <div className="pt-2 pb-1">
        <PratinjauPesan userId={b.user_id} pesan1={b.pesan1} pesan2={resmi && !b.terkirim2 ? null : b.pesan2} ubah={ubah} />
      </div>
    </details>
  );
}

/** Pesan yang masih bisa diubah admin: 1 = sapaan belum terkirim, 2 = pengingat menunggu, null = sudah final. */
const ubahPesan = (b: BarisFollowup): 1 | 2 | null => (b.status === "antre" && b.tahap === 0 ? 1 : b.status === "terkirim" && b.tahap === 1 ? 2 : null);

function Saring({ href, aktif, label }: { href: string; aktif: boolean; label: string }) {
  return (
    <Link
      prefetch={false}
      href={href}
      aria-current={aktif ? "page" : undefined}
      className={kelasButir(aktif)}
    >
      {label}
    </Link>
  );
}

export default function HalamanFollowup(props: PageProps<"/[lang]/admin/followup">) {
  return (
    <>
      <KepalaHalaman judul="Follow-up WhatsApp" teks={`${MEREK} menyapa pemilik akun gratis yang kuota AI-nya habis, lalu mengingatkan sekali.`} />
      <TabFollowup aktif="akun" />
      <div className="space-y-5">
        <Suspense fallback={<div aria-hidden className="h-[560px] animate-denyut rounded-[20px] bg-subtle/60" />}>
          <Mesin />
        </Suspense>
        <Suspense fallback={<div aria-hidden className="h-20 animate-denyut border-b border-line" />}>
          <Aturan />
        </Suspense>
        <Suspense fallback={null}>
          <TemplatCs kode={["akun_1", "akun_2"]} />
        </Suspense>
        <Suspense fallback={<div aria-hidden className="h-[420px] animate-denyut rounded-[20px] bg-subtle/60" />}>
          <Riwayat searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}
