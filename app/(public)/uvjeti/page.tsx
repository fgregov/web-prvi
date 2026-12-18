import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Uvjeti korištenja" };

export default function Page() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <ComingSoon title="Uvjeti korištenja" phase={2} />
    </div>
  );
}
