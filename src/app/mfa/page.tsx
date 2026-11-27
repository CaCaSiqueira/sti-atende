import type { Metadata } from "next";
import { Suspense } from "react";
import { ShieldCheck } from "lucide-react";
import { PainelMfa } from "@/components/auth/PainelMfa";

export const metadata: Metadata = { title: "Segundo fator" };

/** Segundo fator (MFA) da STI — Sprint 24.2, achado A-03. O proxy traz a STI para cá enquanto a sessão não tiver o MFA. */
export default function Mfa() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-brand-dark px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
      <section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <ShieldCheck className="size-8 text-green-600" aria-hidden />
          <div>
            <h1 className="text-xl font-bold text-brand-dark">Segundo fator</h1>
            <p className="text-xs text-gray-500">STI Atende · equipe da STI</p>
          </div>
        </div>
        <Suspense>
          <PainelMfa />
        </Suspense>
      </section>
    </main>
  );
}
