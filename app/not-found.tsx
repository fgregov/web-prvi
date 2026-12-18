import { MapPinOff } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="sadrzaj" className="mx-auto grid min-h-dvh max-w-md place-items-center px-4">
      <EmptyState
        icon={MapPinOff}
        title="Stranica ne postoji"
        description="Možda je link pogrešan ili je stranica uklonjena."
        action={
          <Button asChild block>
            <Link href="/">Na početnu stranicu</Link>
          </Button>
        }
      />
    </main>
  );
}
