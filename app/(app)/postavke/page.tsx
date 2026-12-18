import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Profil i postavke" };

export default function Page() {
  return <ComingSoon title="Profil i postavke" phase={2} />;
}
