/**
 * Structured JSON logs on the server (one line per event), readable in Vercel and Supabase
 * log explorers. Never log phone numbers, plates, tokens or message bodies.
 */
type Level = "debug" | "info" | "warn" | "error";

function serializeError(error: unknown): Record<string, unknown> | undefined {
  if (error === undefined) return undefined;
  if (error instanceof Error)
    return { name: error.name, message: error.message, stack: error.stack };
  return { value: String(error) };
}

function write(level: Level, event: string, fields: Record<string, unknown> = {}): void {
  if (level === "debug" && process.env.NODE_ENV === "production") return;
  const { error, ...rest } = fields;
  const line = JSON.stringify({
    level,
    event,
    time: new Date().toISOString(),
    ...rest,
    ...(error !== undefined ? { error: serializeError(error) } : {}),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (event: string, fields?: Record<string, unknown>) => write("debug", event, fields),
  info: (event: string, fields?: Record<string, unknown>) => write("info", event, fields),
  warn: (event: string, fields?: Record<string, unknown>) => write("warn", event, fields),
  error: (event: string, fields?: Record<string, unknown>) => write("error", event, fields),
};
