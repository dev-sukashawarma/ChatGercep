"use client";

import { useState, useTransition } from "react";
import { Loader2, RefreshCw, Send } from "lucide-react";
import { type HasilCrmWa, crmWaTemplatAction } from "@/app/actions-crm-wa";

const Pesan = ({ h }: { h: HasilCrmWa | null }) =>
  h?.pesan ? (
    <div role="status" className={`text-[12.5px] ${h.ok ? "text-success" : "text-danger"}`}>
      <p>{h.pesan}</p>
      {h.gagal && (
        <ul className="mt-1 space-y-1">
          {h.gagal.map((g) => (
            <li key={g} className="break-words">
              {g}
            </li>
          ))}
        </ul>
      )}
    </div>
  ) : null;

export function TombolTemplat({ belum }: { belum: number }) {
  const [hasil, setHasil] = useState<HasilCrmWa | null>(null);
  const [aksi, setAksi] = useState<"ajukan" | "sinkron" | null>(null);
  const [sedang, mulai] = useTransition();
  const jalan = (a: "ajukan" | "sinkron") => {
    setAksi(a);
    mulai(async () => setHasil(await crmWaTemplatAction(a)));
  };
  return (
    <div className="max-w-xl space-y-2 sm:ml-auto">
      <div className="flex flex-wrap gap-2 sm:justify-end">
        <button type="button" disabled={sedang} onClick={() => jalan("sinkron")} className="btn btn-ghost">
          <RefreshCw className={`size-4 ${sedang && aksi === "sinkron" ? "animate-spin" : ""}`} aria-hidden /> Perbarui status
        </button>
        {belum > 0 && (
          <button type="button" disabled={sedang} onClick={() => jalan("ajukan")} className="btn btn-primary">
            {sedang && aksi === "ajukan" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />} Ajukan {belum} template
          </button>
        )}
      </div>
      <Pesan h={hasil} />
    </div>
  );
}
