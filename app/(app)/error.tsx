"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <EmptyState
      icon={TriangleAlert}
      title="Nešto je pošlo po zlu"
      description="Nismo uspjeli učitati ovu stranicu. Provjeri vezu s internetom i pokušaj ponovno."
      action={
        <Button onClick={reset} block>
          <RotateCcw aria-hidden />
          Pokušaj ponovno
        </Button>
      }
    />
  );
}
