import { ArrowDown, Star, Users } from "lucide-react";
import Link from "next/link";
import type { Route } from "next";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatFreeSeats, formatPriceOrFree, formatRelativeDay, formatTime } from "@/lib/format/hr";
import { cn } from "@/lib/utils";

export type RideCardData = {
  href: Route;
  departureAt: Date;
  originName: string;
  destinationName: string;
  seatsAvailable: number;
  pricePerSeatCents: number;
  driver: {
    firstName: string;
    lastName: string;
    avatarUrl?: string | null;
    /** Null until the driver has enough ratings to show an average. */
    ratingAvg: number | null;
  };
};

const ratingFormatter = new Intl.NumberFormat("hr-HR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** At a glance: departure time (large), route, free seats, price, driver with rating. */
/** `now` is passed in by the (request-time) caller, so the card itself stays deterministic. */
export function RideCard({
  ride,
  now,
  className,
}: {
  ride: RideCardData;
  now: Date;
  className?: string;
}) {
  const full = ride.seatsAvailable === 0;
  const driverName = `${ride.driver.firstName} ${ride.driver.lastName}`;
  return (
    <Link href={ride.href} className={cn("group block rounded-xl", className)}>
      <Card className="group-hover:border-primary/40 p-4 transition-colors">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-3xl leading-none font-extrabold tabular-nums">
              {formatTime(ride.departureAt)}
            </p>
            <p className="text-muted-foreground mt-1 text-sm font-semibold first-letter:uppercase">
              {formatRelativeDay(ride.departureAt, now)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xl font-extrabold tabular-nums">
              {formatPriceOrFree(ride.pricePerSeatCents)}
            </p>
            {ride.pricePerSeatCents > 0 ? (
              <p className="text-muted-foreground text-sm">po osobi</p>
            ) : null}
          </div>
        </div>

        <div className="mt-3 grid gap-0.5 text-base font-semibold">
          <span>{ride.originName}</span>
          <ArrowDown className="text-muted-foreground size-4" aria-hidden />
          <span className="sr-only">do</span>
          <span>{ride.destinationName}</span>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t pt-3">
          <div className="flex min-w-0 items-center gap-2">
            <Avatar className="size-10">
              {ride.driver.avatarUrl ? <AvatarImage src={ride.driver.avatarUrl} alt="" /> : null}
              <AvatarFallback>{ride.driver.firstName.slice(0, 1)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate font-semibold">{driverName}</p>
              <p className="text-muted-foreground flex items-center gap-1 text-sm">
                {ride.driver.ratingAvg !== null ? (
                  <>
                    <Star className="fill-action text-action size-4" aria-hidden />
                    <span>
                      <span className="sr-only">Ocjena </span>
                      {ratingFormatter.format(ride.driver.ratingAvg)}
                    </span>
                  </>
                ) : (
                  "Još bez ocjena"
                )}
              </p>
            </div>
          </div>
          <Badge variant={full ? "outline" : "success"} className="shrink-0">
            <Users className="size-4" aria-hidden />
            {formatFreeSeats(ride.seatsAvailable)}
          </Badge>
        </div>
      </Card>
    </Link>
  );
}

export function RideCardSkeleton() {
  return (
    <Card className="p-4" aria-hidden>
      <div className="flex justify-between">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-7 w-16" />
      </div>
      <Skeleton className="mt-4 h-5 w-40" />
      <Skeleton className="mt-2 h-5 w-32" />
      <div className="mt-4 flex items-center gap-2 border-t pt-3">
        <Skeleton className="size-10 rounded-full" />
        <Skeleton className="h-5 w-28" />
      </div>
    </Card>
  );
}
