import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Objavi vožnju" };

export default function Page() {
  return <ComingSoon title="Objavi vožnju" phase={3} />;
}
