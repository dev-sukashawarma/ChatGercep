"use client";

import { useBahasa } from "./bahasa";
import { useSesiNomor } from "./wa-status";

/** Kalimat di bawah sapaan Beranda. AI yang menyala tetap tidak menjawab selama WhatsApp-nya belum tersambung. */
export function TeksStatusAi({ id, membalas }: { id: number; membalas: boolean }) {
  const { t } = useBahasa();
  const s = useSesiNomor(id)?.status;
  if (!membalas) return t("AI sedang tidak menjawab chat Anda.", "The AI isn't answering your chats right now.");
  if (s && s !== "WORKING" && s !== "STARTING") return t("AI siap menjawab begitu WhatsApp tersambung.", "The AI is ready to answer once WhatsApp is connected.");
  return t("AI sedang menjawab chat Anda.", "The AI is answering your chats.");
}
