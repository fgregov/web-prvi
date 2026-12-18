import Link from "next/link";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4">
        <Link href="/" aria-label="Usput – početna stranica">
          <Logo />
        </Link>
        <Button asChild variant="ghost">
          <Link href="/prijava">Prijava</Link>
        </Button>
      </header>
      <main id="sadrzaj" className="flex-1">
        {children}
      </main>
      <footer className="border-t">
        <div className="text-muted-foreground mx-auto flex w-full max-w-5xl flex-col gap-3 px-4 py-8 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>Usput – dijeljenje svakodnevnog prijevoza među susjedima.</p>
          <nav aria-label="Pravne informacije" className="flex gap-2">
            <Link
              href="/uvjeti"
              className="hover:text-foreground inline-flex min-h-11 items-center px-2 underline underline-offset-4"
            >
              Uvjeti korištenja
            </Link>
            <Link
              href="/privatnost"
              className="hover:text-foreground inline-flex min-h-11 items-center px-2 underline underline-offset-4"
            >
              Pravila privatnosti
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
