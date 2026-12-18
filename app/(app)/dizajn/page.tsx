import { CalendarSearch } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/empty-state";
import { RideCard, RideCardSkeleton, type RideCardData } from "@/components/ride-card";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ToastDemo } from "./toast-demo";

export const metadata: Metadata = { title: "Dizajn (razvoj)", robots: { index: false } };

// Fixed example data (not from the database), only to preview the components.
const now = new Date("2026-12-18T10:00:00Z");
const examples: RideCardData[] = [
  {
    href: "/trazi",
    departureAt: new Date("2026-12-19T06:15:00Z"),
    originName: "Dražice – crkva",
    destinationName: "Rijeka – Delta",
    seatsAvailable: 2,
    pricePerSeatCents: 40,
    driver: { firstName: "Marko", lastName: "J.", ratingAvg: 4.8 },
  },
  {
    href: "/trazi",
    departureAt: new Date("2026-12-21T06:30:00Z"),
    originName: "Viškovo – centar",
    destinationName: "Rijeka – Kampus Trsat",
    seatsAvailable: 0,
    pricePerSeatCents: 0,
    driver: { firstName: "Petra", lastName: "K.", ratingAvg: null },
  },
];

/** Development-only preview of the theme and base components. */
export default function DesignPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <div className="grid gap-10">
      <header className="grid gap-2">
        <h1 className="text-2xl font-extrabold">Dizajn i komponente</h1>
        <p className="text-muted-foreground">
          Pregled teme i osnovnih komponenti. Stranica postoji samo u razvoju; podaci su primjeri.
        </p>
      </header>

      <section className="grid gap-4">
        <h2 className="text-xl font-bold">Kartice vožnji</h2>
        {examples.map((ride) => (
          <RideCard key={ride.originName} ride={ride} now={now} />
        ))}
        <RideCardSkeleton />
      </section>

      <section className="grid gap-4">
        <h2 className="text-xl font-bold">Gumbi</h2>
        <div className="flex flex-wrap gap-3">
          <Button>Primarni</Button>
          <Button variant="action">Rezerviraj</Button>
          <Button variant="outline">Odustani</Button>
          <Button variant="secondary">Sekundarni</Button>
          <Button variant="ghost">Tihi</Button>
          <Button variant="destructive">Otkaži vožnju</Button>
          <Button disabled>Onemogućen</Button>
        </div>
        <Button variant="action" size="lg" block>
          Široki gumb na dnu ekrana
        </Button>
      </section>

      <section className="grid gap-4">
        <h2 className="text-xl font-bold">Obrasci</h2>
        <Card>
          <CardContent className="grid gap-5">
            <Field id="demo-phone" label="Broj mobitela" hint="Pošaljemo ti kod SMS-om.">
              {(p) => (
                <Input
                  {...p}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="091 234 5678"
                />
              )}
            </Field>
            <Field
              id="demo-phone-err"
              label="Broj mobitela"
              error="Unesi broj mobitela u obliku 091 234 5678."
            >
              {(p) => <Input {...p} type="tel" defaultValue="12345" />}
            </Field>
            <Field id="demo-note" label="Napomena za putnike" hint="Najviše 300 znakova.">
              {(p) => <Textarea {...p} maxLength={300} />}
            </Field>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4">
        <h2 className="text-xl font-bold">Oznake, kartice i poruke</h2>
        <div className="flex flex-wrap gap-2">
          <Badge>Provjeren broj</Badge>
          <Badge variant="action">Na čekanju</Badge>
          <Badge variant="success">Potvrđena</Badge>
          <Badge variant="outline">Završena</Badge>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Kartica</CardTitle>
            <CardDescription>Opis kartice u prigušenoj boji.</CardDescription>
          </CardHeader>
          <CardContent>Sadržaj kartice.</CardContent>
        </Card>
        <ToastDemo />
      </section>

      <section className="grid gap-4">
        <h2 className="text-xl font-bold">Prazno stanje</h2>
        <EmptyState
          icon={CalendarSearch}
          title="Još nema vožnji iz Dražica za sutra"
          description="Spremi rutu i javit ćemo ti kad se pojavi nova vožnja."
          action={<Button block>Spremi rutu</Button>}
        />
      </section>

      <section>
        <ThemeToggle />
      </section>
    </div>
  );
}
