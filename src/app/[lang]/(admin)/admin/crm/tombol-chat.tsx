"use client";

import { useActionState, useState, useTransition } from "react";
import { Clock, Loader2, MessageCircle, ShieldAlert } from "@/components/ikon";
import { adminCrmBatasAction, adminCrmHubungiAction } from "@/app/actions";
import type { StatusTombol } from "@/lib/crm-def";

/**
 * Tombol Chat CRM: tautan wa.me biasa (tab baru dibuka langsung oleh klik, jadi tidak diblokir peramban) dan, di
 * belakangnya, mencatat staf yang menghubungi. Pesannya hanya terisi; staf yang menekan kirim di WhatsApp.
 * `tenang` = sapaan otomatis menyala, jadi chat manual bukan jalan utama.
 * Terkunci (tanpa tautan) saat akun baru dihubungi (jeda) atau kuota chat pertama hari ini habis (batas).
 */
export function TombolChat({ id, keadaan, url, status, bukaLagi, tenang = false }: { id: number; keadaan: string; url: string | null; status: StatusTombol; bukaLagi?: string; tenang?: boolean }) {
  const [, mulai] = useTransition();
  const [baru, setBaru] = useState(false);
  const kelas = "btn btn-kecil";
  if (status !== "boleh" || !url || baru) {
    const isi =
      baru || status === "jeda"
        ? { ikon: <Clock className="size-4" aria-hidden />, teks: "Baru dihubungi", judul: `Jeda supaya tidak dikirimi berulang${bukaLagi ? `; bisa chat lagi ${bukaLagi}` : ""}.`, warna: "btn-ghost text-muted" }
        : status === "batas"
          ? { ikon: <ShieldAlert className="size-4" aria-hidden />, teks: "Batas hari ini", judul: "Kuota chat pertama hari ini sudah habis. Nomor yang pernah chat CS tetap bisa dihubungi.", warna: "btn-ghost text-kunyit-tua" }
          : { ikon: <MessageCircle className="size-4" aria-hidden />, teks: "Tanpa nomor", judul: "Akun ini belum punya nomor WhatsApp yang diketahui.", warna: "btn-ghost text-muted" };
    return (
      <span className={`${kelas} cursor-not-allowed opacity-70 ${isi.warna}`} title={isi.judul} aria-disabled="true">
        {isi.ikon} {isi.teks}
      </span>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      data-analitik="CRM: chat WhatsApp"
      onClick={() => {
        setBaru(true);
        mulai(async () => {
          await adminCrmHubungiAction(id, keadaan);
        });
      }}
      className={`${kelas} ${tenang ? "btn-ghost" : "btn-primary"}`}
    >
      <MessageCircle aria-hidden /> {tenang ? "Chat manual" : "Chat"}
    </a>
  );
}

/** Ubah batas chat pertama per staf per hari. */
export function FormBatas({ batas }: { batas: number }) {
  const [hasil, aksi, tunggu] = useActionState(adminCrmBatasAction, null);
  return (
    <form action={aksi} className="flex flex-wrap items-center gap-2">
      <label htmlFor="batas-pertama" className="t-ik text-muted">
        Batas per staf per hari
      </label>
      <input id="batas-pertama" name="batas" type="number" min={0} max={200} defaultValue={batas} className="field w-20 tabular-nums" />
      <button type="submit" disabled={tunggu} className="btn btn-ghost">
        {tunggu ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : "Simpan"}
      </button>
      {hasil && <span className={`t-im ${hasil.ok ? "text-accent" : "text-danger"}`}>{hasil.pesan}</span>}
    </form>
  );
}
