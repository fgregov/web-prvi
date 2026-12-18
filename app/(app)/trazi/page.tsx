import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Traži vožnju" };

export default function Page() {
  return <ComingSoon title="Traži vožnju" phase={4} />;
}
