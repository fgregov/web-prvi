"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

const options = [
  { value: "light", label: "Svijetla", Icon: Sun },
  { value: "dark", label: "Tamna", Icon: Moon },
  { value: "system", label: "Kao uređaj", Icon: Monitor },
] as const;

const subscribe = () => () => {};

/** Three-way theme switch (light / dark / follow the device). */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  // The stored theme is only known in the browser; render a neutral state on the server.
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return (
    <fieldset className={cn("grid gap-2", className)}>
      <legend className="mb-2 text-base font-semibold">Tema</legend>
      <div className="bg-muted grid grid-cols-3 gap-1 rounded-lg p-1">
        {options.map(({ value, label, Icon }) => {
          const active = mounted && theme === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => setTheme(value)}
              className={cn(
                "flex min-h-11 items-center justify-center gap-2 rounded-md px-2 text-sm font-semibold transition-colors",
                active
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-5" aria-hidden />
              {label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
