// Gera scripts/homologacao/base-sintetica.sql a partir do conjunto de referência (testes/referencia/conjunto-v1.ts),
// para os dois nunca divergirem. Uso: node scripts/homologacao/gerar-base-sintetica.ts
// TUDO FICTÍCIO. O SQL é só para o banco de HOMOLOGAÇÃO (tem trava contra banco com chamados).
import { writeFileSync } from "node:fs";
import { BASE_REFERENCIA } from "../../testes/referencia/conjunto-v1.ts";

/** Chamados de exemplo criados pela migração inicial (20261113180000_inicial.sql). */
const EXEMPLOS_INICIAIS = ["INC-0492", "INC-0491", "REQ-0102", "INC-0490", "INC-0489"];
const texto = (s: string) => `'${s.replace(/'/g, "''")}'`;
const lista = (xs: string[]) => `array[${xs.map(texto).join(", ")}]::text[]`;

const linhas = BASE_REFERENCIA.map((p) => {
  const classificacao = p.classificacaoDado ?? "sintetico";
  return `  (${texto(p.servicoId)}, ${texto(p.titulo)}, ${lista(p.gatilhos)}, ${lista(p.passos)}, ${texto(p.fonte)}, ${lista(p.publico)}, true, ${texto(p.tipo ?? "pop")}, ${p.publicoGeral ? "true" : "false"}, ${texto(classificacao)}, ${p.envioExternoPermitido ? "true" : "false"})`;
});

const sql = `-- Base de conhecimento SINTÉTICA do ambiente de HOMOLOGAÇÃO (Sprint 24). Gerado por
-- scripts/homologacao/gerar-base-sintetica.ts a partir de testes/referencia/conjunto-v1.ts: não edite à mão.
-- TUDO FICTÍCIO. Pré-requisito: todas as migrações aplicadas no banco de homologação (inclusive a da Sprint 24).
-- Trava: recusa rodar num banco que já tem chamados (além dos 5 exemplos da migração inicial) ou conhecimento que não
-- seja sintético (proteção contra rodar na produção por engano). Rode uma vez, logo depois de criar o banco de
-- homologação. Os 5 exemplos da migração inicial (com nomes de pessoas) são retirados: o HML começa só com fictícios.
do $$
begin
  if exists (select 1 from public.chamados where id not in (${EXEMPLOS_INICIAIS.map(texto).join(", ")})) then
    raise exception 'Este banco já tem chamados: o script é só para o banco de homologação recém-criado.';
  end if;
  if exists (select 1 from public.procedimentos where classificacao_dado not in ('sintetico', 'teste', 'demonstracao')) then
    raise exception 'Este banco tem conhecimento que não é sintético: o script é só para o banco de homologação.';
  end if;
end $$;

delete from public.chamados where id in (${EXEMPLOS_INICIAIS.map(texto).join(", ")});

insert into public.procedimentos
  (servico_id, titulo, gatilhos, passos, fonte, publico, ativo, tipo, publico_geral, classificacao_dado, envio_externo_permitido)
values
${linhas.join(",\n")};
`;

writeFileSync(new URL("./base-sintetica.sql", import.meta.url), sql);
console.log(`base-sintetica.sql: ${linhas.length} procedimentos fictícios`);
