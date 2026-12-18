"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function ToastDemo() {
  return (
    <div className="flex flex-wrap gap-3">
      <Button variant="outline" onClick={() => toast.success("Rezervacija je potvrđena.")}>
        Potvrda
      </Button>
      <Button variant="outline" onClick={() => toast.error("Nema dovoljno slobodnih mjesta.")}>
        Greška
      </Button>
    </div>
  );
}
