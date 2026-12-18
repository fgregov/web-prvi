import { AppNav } from "@/components/app-nav";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh">
      <AppNav />
      <main id="sadrzaj" className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-28 md:pb-10">
        {children}
      </main>
    </div>
  );
}
