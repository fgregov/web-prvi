import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Poruke" };

export default function Page() {
  return <ComingSoon title="Poruke" phase={5} />;
}
