import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckCheck, Flame, Sun } from "@/components/ikon";
import { JudulBagian, KepalaHalaman, kelasButir, kelasSegmen } from "@/components/pola";
import { sekarang } from "@/lib/db";
import { formatNomor, waktuSingkatWib } from "@/lib/format";
import { pengaturanFollowup, statusMesinFollowup } from "@/lib/followup";
import { LABEL_ACK, LABEL_STATUS_PROSPEK, NAMA_TAHAP_PROSPEK, type BarisProspek, type SetelanFollowup, type StatusProspek } from "@/lib/followup-def";
import { daftarProspek, statusMesinProspek } from "@/lib/followup-prospek";
import { TEMPLAT_FOLLOWUP, contohTemplat, isiTemplat } from "@/lib/crm-wa-def";
import { MEREK } from "@/lib/merek";
import { semuaNomor } from "@/lib/numbers";
import { requireStaf } from "@/lib/session";
import { nomorSinkronCg } from "@/lib/sinkron-cg";
import { BarisKeadaan, Lipatan, TabFollowup, kelasLabel, kelasKeadaan } from "../tab-followup";
import { TemplatCs } from "../templat-cs";
import { FormProspek } from "./form-prospek";
import { PratinjauProspek } from "./pratinjau-prospek";

export const metadata: Metadata = { title: `Follow-up prospek · Admin · ${MEREK}` };

const URUTAN: StatusProspek[] = ["jalan", "dibalas", "selesai", "stop", "batal", "gagal"];

const NADA: Record<StatusProspek, string> = {
  jalan: "bg-nila-soft text-nila",
  dibalas: "bg-accent-soft text-accent-hover",
  selesai: "bg-subtle text-muted",
  batal: "bg-subtle text-muted",
  stop: "bg-kunyit-soft text-kunyit-tua",
  gagal: "bg-danger-soft text-danger",
};

const TEKNIK = [
  { judul: "Pesan 1 · Lanjutan", isi: "Melanjutkan pertanyaan terakhirnya, memberi satu hal berguna (balas budi), menjawab keberatan sebelum terucap, ditutup pertanyaan ya/tidak." },
  { judul: "Pesan 2 · Nilai & bukti", isi: "Kerugian kalau chat pelanggan telat dibalas, harga dipecah per hari, bukti sosial dari data nyata, ajakan tegas." },
  { judul: "Pesan 3 · Pamit", isi: "Pesan terakhir tanpa tekanan + jaminan uang kembali; pintu tetap terbuka." },
  { judul: "Lead panas", isi: "Langsung ke penutupan: paket yang cocok, cara bayar, satu tautan langganan." },
];

const ATURAN_RESMI = [
  "Hanya orang yang chat duluan ke nomor CS, dinilai prospek Hangat/Panas, sudah dijawab, lalu diam.",
  "Paling banyak 3 pesan per siklus, berhenti begitu ia membalas di nomor mana pun.",
  "AI membaca chat-nya dulu. Yang sudah menolak, komplain, atau sudah membeli dilewati.",
  "Tidak menyentuh pelanggan berlangganan, chat spam/dibisukan, atau yang minta berhenti.",
  "Batas pesan dan anggaran per hari dihitung bersama sapaan CRM. Satu nomor paling banyak menerima satu pesan per 20 jam.",
];

const ATURAN_CS_RESMI = [
  "Hanya orang yang chat duluan ke nomor CS, dinilai prospek Hangat/Panas, sudah dijawab, lalu diam.",
  "Paling banyak 3 pesan per siklus, berhenti begitu dibalas. Siklus baru hanya bila ia chat lagi.",
  "Dalam 24 jam sejak ia chat, pesannya ditulis AI per orang. Lewat dari itu memakai template yang disetujui Meta.",
  "Tidak menyentuh pelanggan berlangganan, chat spam/dibisukan, atau yang minta berhenti.",
  "Pesan berikutnya tidak dikirim bila pesan sebelumnya tidak sampai. Jam, batas harian, dan rem bersama.",
];

const ATURAN = [
  "Hanya orang yang chat duluan ke nomor CS, dinilai prospek Hangat/Panas, sudah dijawab, lalu diam.",
  "Paling banyak 3 pesan per siklus, berhenti begitu dibalas. Siklus baru hanya bila ia chat lagi.",
  "Fakta diperiksa otomatis: tanpa promo/batas waktu palsu, testimoni karangan, atau harga di luar data.",
  "Tidak menyentuh pelanggan berlangganan, chat spam/dibisukan, atau yang minta berhenti.",
  "Pesan berikutnya tidak dikirim bila pesan sebelumnya centang satu. Jam, batas harian, dan rem bersama.",
];

async function Mesin() {
  await requireStaf();
  const [m, akun, semua, cg] = await Promise.all([statusMesinProspek(), statusMesinFollowup(), semuaNomor(), nomorSinkronCg()]);
  const cgSet = new Set(cg);
  const pilihan = semua.filter((n) => n.wa_id || cgSet.has(n.id)).map((n) => ({ id: n.id, label: n.label, wa_id: n.wa_id, cg: cgSet.has(n.id) }));
  const persen = (a: number, b: number): string => (b ? `${Math.round((a / b) * 100)}%` : "–");
  const resmi = akun.setelan.lewat === "resmi";
  const jalan = m.setelan.aktif && !akun.rem && !akun.tahan && (resmi ? !!akun.resmi && !!akun.nomor : !!akun.nomor?.terhubung);
  return (
    <div className="space-y-5">
      <dl className={kelasKeadaan}>
        <BarisKeadaan
          judul="Status"
          isi={jalan ? "Berjalan" : akun.rem ? "Direm" : m.setelan.aktif ? "Tertahan" : "Mati"}
          catatan={akun.tahan ?? (!akun.nomor ? "Nomor CS belum diatur" : resmi ? (akun.resmi ? `Nomor resmi ${formatNomor(akun.resmi.nomor)}` : "WhatsApp resmi belum disambungkan") : `Nomor CS: ${akun.nomor.label} · ${akun.nomor.terhubung ? "terhubung" : "TIDAK terhubung"}`)}
        />
        <BarisKeadaan judul="Terkirim hari ini" isi={`${akun.kirimHariIni} / ${akun.setelan.batasHarian}`} catatan="Gabungan dengan follow-up akun" />
        <BarisKeadaan judul="Dibalas" isi={persen(m.dibalas, m.terkirim)} catatan={`${m.dibalas} dari ${m.terkirim} lead yang di-follow-up`} />
        <BarisKeadaan judul="Jadi berlangganan" isi={String(m.berlangganan)} catatan={`${m.hitung.jalan ?? 0} siklus berjalan · ${m.hitung.stop ?? 0} minta berhenti`} />
      </dl>
      <section>
        <JudulBagian samping judul="Pengaturan" teks="Kapan, dari nomor mana, dan sebanyak apa pesannya dikirim. Tekan Simpan setelah mengubah." />
        <FormProspek awal={m.setelan} nomor={pilihan} nomorId={akun.setelan.nomorId} otomatisId={akun.setelan.nomorId ? null : (cg[0] ?? null)} resmi={resmi} />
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

function Minat({ minat }: { minat: number }) {
  return minat >= 2 ? (
    <span className={`${kelasLabel} bg-danger-soft text-danger`}>
      <Flame className="size-3.5" aria-hidden /> Panas
    </span>
  ) : (
    <span className={`${kelasLabel} bg-kunyit-soft text-kunyit-tua`}>
      <Sun className="size-3.5" aria-hidden /> Hangat
    </span>
  );
}

async function Riwayat({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaf();
  const sp = await searchParams;
  const mentah = typeof sp.status === "string" ? sp.status : "";
  const status = (URUTAN as string[]).includes(mentah) ? (mentah as StatusProspek) : null;
  const [baris, { lewat }]: [BarisProspek[], SetelanFollowup] = await Promise.all([daftarProspek({ status, batas: 100 }), pengaturanFollowup()]);
  const resmi = lewat === "resmi";
  const kini = sekarang();
  return (
    <section>
      <JudulBagian
        judul="Riwayat follow-up prospek"
        teks={`100 terbaru. ${resmi ? "Buka “Pesan” untuk melihat isi yang terkirim atau menghentikannya." : "Buka “Pesan” untuk melihat, mengedit, atau menulis ulang pesan berikutnya sebelum terkirim."}`}
      />
      <nav aria-label="Saring status" className={`${kelasSegmen} mb-3`}>
        <Saring href="/admin/followup/prospek" aktif={!status} label="Semua" />
        {URUTAN.map((s) => (
          <Saring key={s} href={`/admin/followup/prospek?status=${s}`} aktif={status === s} label={LABEL_STATUS_PROSPEK[s]} />
        ))}
      </nav>
      {baris.length === 0 ? (
        <p className="kosong t-in text-muted">
          Belum ada follow-up prospek{status ? ` berstatus "${LABEL_STATUS_PROSPEK[status]}"` : ""}. Lead yang chat duluan lalu diam akan muncul di sini.
        </p>
      ) : (
        <ul data-analitik-privat>
          {baris.map((b) => {
            const terkirim = [b.pesan1, b.pesan2, b.pesan3].filter((x): x is string => !!x);
            const berjalan = b.status === "jalan";
            const centang = [
              { ack: b.ack1, pada: b.terkirim1 },
              { ack: b.ack2, pada: b.terkirim2 },
              { ack: b.ack3, pada: b.terkirim3 },
            ].filter((c) => c.pada);
            return (
              <li key={b.kunci} className="space-y-2.5 border-b border-line py-4">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                  <div className="min-w-0">
                    <p className="t-lb flex flex-wrap items-center gap-2">
                      <span className="truncate">{b.nama || "(tanpa nama)"}</span>
                      <Minat minat={b.minat} />
                    </p>
                    <p className="t-ik text-muted tabular-nums">{b.tujuan ? formatNomor(b.tujuan) : "nomor tersembunyi"}</p>
                  </div>
                  <div className="text-right">
                    <span className={`${kelasLabel} ${NADA[b.status]}`}>{LABEL_STATUS_PROSPEK[b.status]}</span>
                    {berjalan && (
                      <span className="t-im mt-1 block text-muted">
                        pesan {b.tahap + 1} {b.jadwal > kini ? waktuSingkatWib(b.jadwal) : "jatuh tempo"}
                      </span>
                    )}
                    {b.dibalas && <span className="t-im mt-1 block text-accent-hover">dibalas {waktuSingkatWib(b.dibalas)}</span>}
                  </div>
                </div>
                {centang.length > 0 && (
                  <p className="t-im flex flex-wrap gap-x-4 gap-y-1 text-muted">
                    {centang.map((c, i) => (
                      <span key={i} className="inline-flex items-center gap-1.5">
                        Pesan {i + 1} <Centang ack={c.ack} pada={c.pada} />
                      </span>
                    ))}
                  </p>
                )}
                {b.alasan && <p className="t-im text-muted">{b.alasan}</p>}
                <details open={berjalan && !!b.draf}>
                  <summary data-analitik="Lihat pesan follow-up prospek" className="t-lk flex min-h-9 cursor-pointer items-center text-accent select-none">
                    Pesan{!resmi && berjalan && !b.draf && <span className="t-ik ml-1 text-muted">· draf belum disiapkan</span>}
                  </summary>
                  <div className="pt-2 pb-1">
                    <PratinjauProspek kunci={b.kunci} terkirim={terkirim} berjalan={berjalan} tahapBerikut={b.tahap + 1} draf={b.draf} resmi={resmi} />
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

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

async function Penjelasan() {
  await requireStaf();
  const { setelan, csResmi } = await statusMesinFollowup();
  const resmi = setelan.lewat === "resmi";
  return (
    <div className="space-y-5">
      <Lipatan judul={resmi ? "Isi tiap pesan" : "Teknik tiap pesan"}>
        <ul className="t-ik max-w-2xl space-y-3">
          {resmi
            ? (["prospek_1", "prospek_2", "prospek_3"] as const).map((k, i) => (
                <li key={k}>
                  <p className="t-lk">
                    Pesan {i + 1} · {NAMA_TAHAP_PROSPEK[i]}
                  </p>
                  <p className="text-muted">{isiTemplat(TEMPLAT_FOLLOWUP[k], contohTemplat(TEMPLAT_FOLLOWUP[k])).split("\n\n").slice(1).join(" ")}</p>
                </li>
              ))
            : TEKNIK.map((x) => (
                <li key={x.judul}>
                  <p className="t-lk">{x.judul}</p>
                  <p className="text-muted">{x.isi}</p>
                </li>
              ))}
        </ul>
        {resmi && (
          <p className="t-im mt-3.5 text-muted">
            Topik diringkas AI dari chat orangnya. Status persetujuan Meta ada di{" "}
            <Link href="/admin/crm/resmi" className="t-lm text-accent hover:underline">
              CRM, tab WhatsApp resmi
            </Link>
            .
          </p>
        )}
      </Lipatan>
      <Lipatan judul="Aturan kirim">
        <ul className="t-ik max-w-2xl list-disc space-y-2 pl-4 text-muted">
          {(csResmi ? ATURAN_CS_RESMI : resmi ? ATURAN_RESMI : ATURAN).map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </Lipatan>
    </div>
  );
}

export default function HalamanFollowupProspek(props: PageProps<"/[lang]/admin/followup/prospek">) {
  return (
    <>
      <KepalaHalaman judul="Follow-up WhatsApp" teks={`${MEREK} menghubungi lagi calon pelanggan yang tanya harga lalu diam, sesuai isi chatnya.`} />
      <TabFollowup aktif="prospek" />
      <div className="space-y-5">
        <Suspense fallback={<div aria-hidden className="h-[520px] animate-denyut rounded-[20px] bg-subtle/60" />}>
          <Mesin />
        </Suspense>
        <Suspense fallback={<div aria-hidden className="h-40 animate-denyut border-b border-line" />}>
          <Penjelasan />
        </Suspense>
        <Suspense fallback={null}>
          <TemplatCs kode={["prospek_1", "prospek_2", "prospek_3"]} />
        </Suspense>
        <Suspense fallback={<div aria-hidden className="h-[420px] animate-denyut rounded-[20px] bg-subtle/60" />}>
          <Riwayat searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}
