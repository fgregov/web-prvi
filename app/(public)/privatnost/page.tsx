import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Pravila privatnosti" };

export default function Page() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <ComingSoon title="Pravila privatnosti" phase={2} />
    </div>
  );
}
