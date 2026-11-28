"use client";
import { cardOption } from "@/lib/mobileCards";
import type { CardProps } from "@/components/mobile/mobileCtx";
import { Empty } from "@/components/mobile/Tile";

/** A few lines of fixed text. Plain text only (React escapes it): line breaks are kept. */
export default function NoteCard({ card }: CardProps) {
  const text = String(cardOption(card, "text") ?? "");
  const tone = String(cardOption(card, "tone") ?? "plain");
  if (!text.trim()) return <Empty>Write the note in the card's settings.</Empty>;
  return <p className="mv-note" data-tone={tone}>{text}</p>;
}
