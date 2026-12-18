import { RideCardSkeleton } from "@/components/ride-card";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="grid gap-4" role="status" aria-label="Učitavanje">
      <Skeleton className="h-8 w-48" />
      <RideCardSkeleton />
      <RideCardSkeleton />
    </div>
  );
}
