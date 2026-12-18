"use client";

/** Last-resort error page when the root layout itself fails. Keeps markup minimal. */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="hr">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          padding: "2rem",
          maxWidth: "32rem",
          margin: "0 auto",
        }}
      >
        <h1 style={{ fontSize: "1.5rem" }}>Nešto je pošlo po zlu</h1>
        <p>Aplikacija se nije uspjela učitati. Pokušaj ponovno za nekoliko trenutaka.</p>
        <button
          type="button"
          onClick={reset}
          style={{ minHeight: 44, padding: "0 1.25rem", fontSize: "1rem" }}
        >
          Pokušaj ponovno
        </button>
      </body>
    </html>
  );
}
