import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Početna" };

export default function Page() {
  return (
    <ComingSoon
      title="Početna"
      phase={4}
      description="Ovdje će biti tvoje iduće vožnje i vožnje iz tvog mjesta za danas i sutra (faze 2–4)."
    />
  );
}
