import { Hammer } from "lucide-react";
import { EmptyState } from "@/components/empty-state";

/** Placeholder for screens built in a later phase. */
export function ComingSoon({
  title,
  phase,
  description,
}: {
  title: string;
  phase: number;
  description?: string;
}) {
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-extrabold">{title}</h1>
      <EmptyState
        icon={Hammer}
        title="U izradi"
        description={description ?? `Ovaj ekran dolazi u fazi ${phase}.`}
      />
    </div>
  );
}
