-- STI Atende: Sprint 21
-- Consulta de Chamados com busca feita no banco (antes: só entre os 200 mais recentes, no navegador).
-- Coluna calculada pelo próprio banco, sem acento e em minúsculas: número, assunto, solicitante e RP.
-- Não muda nenhum dado: o banco calcula a coluna a partir dos campos que já existem.

alter table public.chamados
  add column busca text generated always as (
    translate(
      lower(id || ' ' || assunto || ' ' || solicitante || ' ' || coalesce(rp_equipamento, '')),
      'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
      'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn'
    )
  ) stored;

-- "Meus chamados" (usuário) e a fila da STI, sempre do mais novo para o mais antigo.
create index chamados_solicitante_aberto_idx on public.chamados (solicitante_id, aberto_em desc);
