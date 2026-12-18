import type { Metadata } from "next";
import Link from "next/link";
import { ComingSoon } from "@/components/coming-soon";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Prijava" };

export default function LoginPage() {
  return (
    <main id="sadrzaj" className="mx-auto grid max-w-md gap-8 px-4 py-8">
      <Link href="/" aria-label="Usput – početna stranica">
        <Logo />
      </Link>
      <ComingSoon
        title="Prijava"
        phase={2}
        description="Prijava brojem mobitela i SMS kodom dolazi u fazi 2."
      />
    </main>
  );
}
