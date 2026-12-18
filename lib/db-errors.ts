/**
 * Maps stable error keys raised by database functions and triggers (see
 * supabase/migrations/*_functions_triggers_grants.sql) to messages shown to users.
 */
export const dbErrorMessages = {
  not_authenticated: "Prijavi se za nastavak.",
  not_guardian: "Možeš rezervirati samo za sebe ili člana svoje obitelji.",
  ride_not_found: "Vožnja više ne postoji.",
  own_ride: "Ne možeš rezervirati vlastitu vožnju.",
  ride_not_bookable: "Ova vožnja više ne prima rezervacije.",
  booking_closed: "Rezervacije za ovu vožnju su zatvorene.",
  blocked: "Ne možeš rezervirati ovu vožnju.",
  account_blocked: "Tvoj račun je privremeno blokiran.",
  booking_blocked: "Zbog nepojavljivanja trenutačno ne možeš rezervirati vožnje.",
  no_seats: "Nema dovoljno slobodnih mjesta.",
  invalid_stops: "Odaberi ispravno mjesto ukrcaja i iskrcaja.",
  invalid_price: "Cijena nije ispravna.",
  already_booked: "Već imaš rezervaciju za ovu vožnju.",
  forbidden_profile_update: "Ovaj podatak ne možeš mijenjati.",
  forbidden_ride_update: "Ovaj podatak o vožnji ne možeš mijenjati.",
  forbidden_message_update: "Poruku nije moguće mijenjati.",
} as const;

export type DbErrorKey = keyof typeof dbErrorMessages;

const GENERIC = "Nešto je pošlo po zlu. Pokušaj ponovno.";

function isDbErrorKey(value: string): value is DbErrorKey {
  return Object.hasOwn(dbErrorMessages, value);
}

/** Returns the stable key of a database error, if it is one of ours. */
export function dbErrorKey(error: unknown): DbErrorKey | undefined {
  let current: unknown = error;
  // Drizzle wraps driver errors; walk the cause chain.
  for (let depth = 0; current && depth < 5; depth++) {
    if (current instanceof Error && isDbErrorKey(current.message)) return current.message;
    current = current instanceof Error ? current.cause : undefined;
  }
  return undefined;
}

export function userMessageForDbError(error: unknown): string {
  const key = dbErrorKey(error);
  return key ? dbErrorMessages[key] : GENERIC;
}
