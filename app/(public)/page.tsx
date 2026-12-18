import { CarFront, MessageSquareText, Smartphone, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: { absolute: "Usput – dijeljenje svakodnevnog prijevoza sa susjedima" },
};

const steps = [
  {
    Icon: Smartphone,
    title: "Prijavi se brojem mobitela",
    text: "Bez lozinke: pošaljemo ti kod SMS-om.",
  },
  {
    Icon: CarFront,
    title: "Pronađi ili objavi vožnju",
    text: "Vožnje iz svog mjesta vidiš odmah. Stalnu vožnju objaviš jednom za cijeli tjedan.",
  },
  {
    Icon: Wallet,
    title: "Putuj i podijeli trošak",
    text: "Plaćaš samo svoj dio troška goriva, izravno vozaču.",
  },
];

const faq = [
  {
    q: "Koliko košta vožnja?",
    a: "Putnik plaća samo udio u trošku goriva. Aplikacija predlaže cijenu prema duljini rute, a vozač je može sniziti, ali ne i povisiti iznad troška.",
  },
  {
    q: "Kako plaćam?",
    a: "Izravno vozaču, gotovinom ili prijenosom. Aplikacija prikazuje iznos, ali ne obrađuje novac.",
  },
  {
    q: "Za koje je vožnje Usput?",
    a: "Za kratke, svakodnevne vožnje do 60 km u okolici tvog mjesta: na posao, u školu, liječniku ili u trgovinu.",
  },
  {
    q: "Mogu li i voziti i putovati?",
    a: "Da. Svatko može putovati, a vožnje objavljuješ kad uneseš podatke o svom vozilu.",
  },
  {
    q: "Kako znam s kim putujem?",
    a: "Svaki korisnik ima provjeren broj mobitela, javni profil i ocjene drugih korisnika. Broj telefona i registarsku oznaku vidiš tek kad je rezervacija potvrđena.",
  },
  {
    q: "Mogu li se prijaviti ako sam mlađi od 18 godina?",
    a: "Račun mogu otvoriti samo punoljetne osobe. Mladi od 15 do 17 godina putuju preko obiteljskog računa roditelja ili skrbnika.",
  },
];

export default function LandingPage() {
  return (
    <>
      <section className="mx-auto grid max-w-5xl gap-6 px-4 pt-8 pb-12 sm:pt-16">
        <h1 className="max-w-3xl text-4xl leading-tight font-extrabold tracking-tight text-balance sm:text-5xl">
          Vozi se sa susjedima koji ionako idu tvojim putem.
        </h1>
        <p className="text-muted-foreground max-w-2xl text-lg sm:text-xl">
          Usput povezuje vozače koji svaki dan voze istu rutu sa susjedima kojima treba prijevoz, a
          trošak goriva se dijeli.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button asChild variant="action" size="lg" className="sm:w-auto" block>
            <Link href="/prijava">Započni</Link>
          </Button>
        </div>
      </section>

      <section aria-labelledby="kako-radi" className="bg-card border-y">
        <div className="mx-auto max-w-5xl px-4 py-12">
          <h2 id="kako-radi" className="text-2xl font-extrabold">
            Kako radi
          </h2>
          <ol className="mt-6 grid gap-6 sm:grid-cols-3">
            {steps.map(({ Icon, title, text }, i) => (
              <li key={title} className="flex gap-4 sm:flex-col">
                <span className="bg-accent text-accent-foreground flex size-14 shrink-0 items-center justify-center rounded-full">
                  <Icon className="size-7" aria-hidden />
                </span>
                <div>
                  <h3 className="text-lg font-bold">
                    <span className="text-muted-foreground">{i + 1}. </span>
                    {title}
                  </h3>
                  <p className="text-muted-foreground mt-1 text-base">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="pitanja" className="mx-auto max-w-3xl px-4 py-12">
        <h2 id="pitanja" className="flex items-center gap-2 text-2xl font-extrabold">
          <MessageSquareText className="text-primary size-7" aria-hidden />
          Česta pitanja
        </h2>
        <div className="mt-6 grid gap-3">
          {faq.map(({ q, a }) => (
            <details key={q} className="bg-card group rounded-xl border px-5 open:pb-4">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-base font-bold">
                {q}
                <span
                  aria-hidden
                  className="text-muted-foreground text-2xl transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="text-muted-foreground text-base">{a}</p>
            </details>
          ))}
        </div>
        <div className="mt-10">
          <Button asChild variant="action" size="lg" block>
            <Link href="/prijava">Započni</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
