import Link from "next/link";
import { JudulBagian } from "@/components/pola";
import { namaBankTampil } from "@/lib/afiliasi-def";
import { tanggal } from "@/lib/format";
import { type BarisPengembalian, type StatusPengembalian, daftarPengembalian, modeRefund } from "@/lib/jaminan";
import { JAMINAN_MAKS_PAKAI_PERSEN, MASA_ID } from "@/lib/jaminan-def";
import { requireStaf } from "@/lib/session";
import { rp } from "./bagian-transaksi";
import { AksiPengembalian, FormModeRefund } from "./tombol-pengembalian";

export const STATUS_PENGEMBALIAN: Record<StatusPengembalian, { label: string; kelas: string }> = {
  menunggu: { label: "Perlu ditransfer", kelas: "bg-kunyit-soft text-kunyit-tua" },
  diproses: { label: "Diproses", kelas: "bg-kunyit-soft text-kunyit-tua" },
  selesai: { label: "Selesai", kelas: "bg-accent-soft text-accent-hover" },
  gagal: { label: "Gagal di Midtrans", kelas: "bg-danger-soft text-danger" },
  ditolak: { label: "Ditolak", kelas: "bg-subtle text-muted" },
};

const CARA = { manual: "Transfer manual admin", otomatis: "Refund API Midtrans", midtrans: "Dari dashboard Midtrans" } as const;

/** Satu pengajuan / refund: dipakai di daftar dan di halaman detail transaksi. */
export function BarisRefund({ r, tautan = true }: { r: BarisPengembalian; tautan?: boolean }) {
  const st = STATUS_PENGEMBALIAN[r.status];
  const perluAksi = r.status === "menunggu" || r.status === "gagal";
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div data-analitik-privat className="min-w-0 space-y-1 t-ik">
        <p className="flex flex-wrap items-center gap-2">
          <b className="tabular-nums">{rp(r.jumlah)}</b>
          <span className={`t-lm inline-flex h-7 items-center rounded-lg px-2.5 ${st.kelas}`}>{st.label}</span>
          <span className="text-muted">{CARA[r.cara]}</span>
        </p>
        <p className="text-muted">
          {tautan ? (
            <Link href={`/admin/transaksi/${encodeURIComponent(r.order_id)}`} className="font-mono t-lk text-fg hover:underline">
              {r.order_id}
            </Link>
          ) : (
            <span className="font-mono t-lk text-fg">{r.order_id}</span>
          )}{" "}
          · {r.email} · diajukan {tanggal(r.dibuat)}
          {r.selesai ? ` · ${r.status === "ditolak" ? "ditolak" : "selesai"} ${tanggal(r.selesai)}` : ""}
          {r.dikonfirmasi ? ` · diterima bank ${tanggal(r.dikonfirmasi)}` : ""}
        </p>
        {r.tujuan_bank && r.tujuan_nomor && (
          <p className="text-fg">
            Transfer ke <b>{namaBankTampil(r.tujuan_bank)}</b> <span className="font-mono">{r.tujuan_nomor}</span> a.n. <b>{r.tujuan_nama}</b>
          </p>
        )}
        {r.cara !== "midtrans" && <p className="text-muted">Balasan AI terpakai saat diajukan: {r.terpakai.toLocaleString("id-ID")}</p>}
        {r.alasan && <p className="text-fg">Alasan pembeli: {r.alasan}</p>}
        {r.referensi && <p className="text-muted">Referensi transfer: {r.referensi}</p>}
        {r.catatan && <p className="text-muted">Catatan admin: {r.catatan}</p>}
        {r.galat && <p className="text-danger">{r.galat}</p>}
      </div>
      {perluAksi && <AksiPengembalian id={r.id} bisaUlangi={r.status === "gagal"} />}
    </div>
  );
}

/** Pengembalian dana: pilihan cara (manual/otomatis), antrean yang perlu ditangani, dan riwayat terbaru. */
export async function PengembalianDana() {
  await requireStaf();
  const [{ berjalan, riwayat }, mode] = await Promise.all([daftarPengembalian(20), modeRefund()]);
  return (
    <section aria-labelledby="judul-pengembalian">
      <JudulBagian
        id="judul-pengembalian"
        judul="Pengembalian dana"
        aksi={berjalan.length > 0 && <span className="t-lm inline-flex h-7 items-center rounded-lg bg-kunyit-soft px-2.5 text-kunyit-tua">{berjalan.length} perlu ditangani</span>}
      />
      {berjalan.length > 0 && (
        <ul className="border-t border-line">
          {berjalan.map((r) => (
            <li key={r.id} className="border-b border-line py-4">
              <BarisRefund r={r} />
            </li>
          ))}
        </ul>
      )}
      {riwayat.length ? (
        <ul className={berjalan.length ? "" : "border-t border-line"}>
          {riwayat.map((r) => (
            <li key={r.id} className="border-b border-line py-4">
              <BarisRefund r={r} />
            </li>
          ))}
        </ul>
      ) : (
        !berjalan.length && <p className="t-in border-y border-line py-7 text-muted">Belum ada pengajuan uang kembali.</p>
      )}
      <div className="mt-5">
        <FormModeRefund mode={mode} />
      </div>
      <details className="mt-4">
        <summary className="t-lk cursor-pointer text-accent">Syarat jaminan uang kembali</summary>
        <p className="t-ik mt-2 max-w-2xl text-muted">
          Jaminan {MASA_ID} untuk pembayaran pertama lewat GoPay, ShopeePay, atau QRIS (pemakaian maks. {JAMINAN_MAKS_PAKAI_PERSEN}% kuota). Begitu selesai, paket pembeli
          dicabut dan komisi afiliasinya batal (komisi baru bisa ditarik setelah masa jaminan lewat).
        </p>
      </details>
    </section>
  );
}
