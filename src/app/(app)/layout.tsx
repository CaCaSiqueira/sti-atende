import { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { AvisoApresentacao } from "@/components/layout/AvisoApresentacao";
import { modoDoSistema } from "@/lib/ambiente";
import { VERSAO } from "@/lib/versao";

export default function LayoutApp({ children }: LayoutProps<"/">) {
  return (
    <AppShell
      versao={VERSAO}
      demonstracao={modoDoSistema() === "demonstracao"}
      aviso={
        <Suspense fallback={null}>
          <AvisoApresentacao />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
