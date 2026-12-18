import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Moje vožnje" };

export default function Page() {
  return <ComingSoon title="Moje vožnje" phase={4} />;
}
