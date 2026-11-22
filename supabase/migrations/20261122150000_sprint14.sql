-- STI Atende: Sprint 14
-- Catálogo de serviços configurável pela STI: o que o agente reconhece (sistemas, equipamento, rede),
-- com sinônimos, expressões populares, pergunta de esclarecimento, dados obrigatórios, ações, integração,
-- responsável (setor e equipe) e prioridade (SLA).
-- Segue o padrão do projeto: RLS ligado e SEM políticas. Só o servidor (chave secreta) lê e grava.

create table public.catalogo_servicos (
  id                 text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  nome               text not null check (char_length(nome) between 2 and 60),
  -- Sistema principal, quando este serviço é um módulo (ex.: os módulos do SIGA).
  grupo              text references public.catalogo_servicos (id) on delete restrict,
  intencao           text not null check (intencao in ('pop_car', 'sistemas', 'hardware', 'infraestrutura')),
  sinonimos          text[] not null default '{}' check (cardinality(sinonimos) <= 30),
  expressoes         text[] not null default '{}' check (cardinality(expressoes) <= 30),
  pergunta           text check (char_length(pergunta) <= 200),
  dados_obrigatorios text[] not null default '{}' check (dados_obrigatorios <@ array['rp', 'numero_car']),
  acoes              text[] not null default '{}'
                     check (acoes <@ array['abrir_chamado', 'solicitar_sincronizacao_car', 'falar_com_analista_car']),
  integracao         text not null default 'nenhuma' check (integracao in ('nenhuma', 'car', 'siga')),
  setor              text not null check (setor in ('CSTI', 'GATI', 'INFRA', 'TRIAGEM')),
  equipe             text check (char_length(equipe) <= 80),
  prioridade         text not null check (prioridade in ('baixa', 'media', 'alta', 'urgente')),
  publico            text[] not null default array['externo', 'servidor', 'sti']
                     check (cardinality(publico) >= 1 and publico <@ array['externo', 'servidor', 'sti']),
  ativo              boolean not null default true,
  ordem              integer not null default 0,
  atualizado_em      timestamptz not null default now(),
  atualizado_por     uuid references auth.users (id) on delete set null,
  check (grupo is null or grupo <> id)
);

create index catalogo_servicos_grupo_idx on public.catalogo_servicos (grupo);

alter table public.catalogo_servicos enable row level security;

-- Catálogo inicial (o mesmo de src/lib/catalogo.ts; um teste confere). Depois, quem edita é a STI, pela tela.
insert into public.catalogo_servicos
  (id, nome, grupo, intencao, sinonimos, expressoes, pergunta, dados_obrigatorios, acoes, integracao, setor, equipe,
   prioridade, publico, ativo, ordem)
values
  ('car', 'CAR (Cadastro Ambiental Rural)', null, 'pop_car',
   array['car', 'cadastro ambiental rural', 'sicar', 'simcar'],
   array['cadastro da fazenda', 'cadastro da propriedade', 'cadastro do imovel rural', 'nao sincroniza'],
   null, '{}'::text[], array['solicitar_sincronizacao_car', 'falar_com_analista_car'], 'car', 'CSTI', null, 'media', array['externo', 'servidor', 'sti'], true, 10),
  ('siga', 'SIGA', null, 'sistemas',
   array['no siga', 'o siga', 'do siga', 'ao siga', 'sistema siga', 'siga sema'],
   '{}'::text[],
   'Em qual módulo do SIGA?', '{}'::text[], array['abrir_chamado'], 'siga', 'CSTI', null, 'media', array['externo', 'servidor', 'sti'], true, 20),
  ('siga-licenciamento', 'SIGA - Licenciamento', 'siga', 'sistemas',
   array['siga licenciamento', 'licenciamento'],
   array['licenca ambiental', 'emitir licenca', 'renovar licenca', 'pedido de licenca'],
   null, '{}'::text[], array['abrir_chamado'], 'siga', 'CSTI', null, 'media', array['externo', 'servidor', 'sti'], true, 21),
  ('siga-hidrico', 'SIGA - Hídrico', 'siga', 'sistemas',
   array['siga hidrico', 'hidrico', 'recursos hidricos'],
   array['outorga', 'outorga de agua', 'uso da agua', 'poco artesiano'],
   null, '{}'::text[], array['abrir_chamado'], 'siga', 'CSTI', null, 'media', array['externo', 'servidor', 'sti'], true, 22),
  ('siga-fiscalizacao', 'SIGA - Fiscalização', 'siga', 'sistemas',
   array['siga fiscalizacao', 'fiscalizacao'],
   array['auto de infracao', 'termo de embargo', 'embargo'],
   null, '{}'::text[], array['abrir_chamado'], 'siga', 'CSTI', null, 'media', array['externo', 'servidor', 'sti'], true, 23),
  ('siga-responsabilizacao', 'SIGA - Responsabilização', 'siga', 'sistemas',
   array['siga responsabilizacao', 'responsabilizacao'],
   array['processo administrativo', 'defesa administrativa', 'recurso administrativo'],
   null, '{}'::text[], array['abrir_chamado'], 'siga', 'CSTI', null, 'media', array['externo', 'servidor', 'sti'], true, 24),
  ('siga-arrecadacao', 'SIGA - Arrecadação', 'siga', 'sistemas',
   array['siga arrecadacao', 'arrecadacao'],
   array['boleto', 'guia de pagamento', 'emitir guia', 'segunda via da guia'],
   null, '{}'::text[], array['abrir_chamado'], 'siga', 'CSTI', null, 'media', array['externo', 'servidor', 'sti'], true, 25),
  ('simlam', 'SIMLAM', null, 'sistemas',
   array['simlam'],
   '{}'::text[],
   null, '{}'::text[], array['abrir_chamado'], 'nenhuma', 'CSTI', null, 'media', array['externo', 'servidor', 'sti'], true, 30),
  ('sisflora', 'SISFLORA', null, 'sistemas',
   array['sisflora'],
   array['credito florestal', 'guia florestal', 'transporte de madeira', 'ceprof'],
   null, '{}'::text[], array['abrir_chamado'], 'nenhuma', 'CSTI', null, 'media', array['externo', 'servidor', 'sti'], true, 40),
  ('sigpas', 'SIGPAS', null, 'sistemas',
   array['sigpas'],
   '{}'::text[],
   null, '{}'::text[], array['abrir_chamado'], 'nenhuma', 'CSTI', null, 'media', array['servidor', 'sti'], true, 50),
  ('equipamento', 'Equipamento (computador, impressora...)', null, 'hardware',
   array['computador', 'pc', 'notebook', 'hardware', 'impressora', 'monitor', 'teclado', 'mouse'],
   array['nao liga', 'tela azul', 'tela preta', 'nao imprime'],
   null, array['rp'], array['abrir_chamado'], 'nenhuma', 'GATI', null, 'media', array['servidor', 'sti'], true, 60),
  ('rede', 'Internet e rede', null, 'infraestrutura',
   array['internet', 'rede', 'wifi', 'wi-fi', 'vpn', 'cabo de rede'],
   array['sem conexao', 'conexao caiu', 'internet caindo', 'sem sinal'],
   null, '{}'::text[], array['abrir_chamado'], 'nenhuma', 'INFRA', null, 'urgente', array['servidor', 'sti'], true, 70);
