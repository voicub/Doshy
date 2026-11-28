"use client";
import dynamic from "next/dynamic";

// Browser only (the stores read the browser's storage and the address), and loaded on demand so the page itself is tiny.
const MobileApp = dynamic(() => import("./MobileApp"), { ssr: false });

export default function MobileEntry({ id }: { id: number }) {
  return <MobileApp key={id} id={id} />;
}
