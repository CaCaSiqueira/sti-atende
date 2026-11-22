import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type pg from "pg";
import { CATALOGO_PADRAO, validarServico, type Servico } from "../../src/lib/catalogo.ts";
import { SEM_BANCO, criarBancoDeTeste, type BancoDeTeste } from "./banco.ts";

let banco: BancoDeTeste;
let c: pg.Client;

before(async () => {
  if (SEM_BANCO) return;
  banco = await criarBancoDeTeste();
  c = await banco.cliente();
});
after(async () => {
  if (SEM_BANCO) return;
  await c?.end();
  await banco?.apagar();
});

const daLinha = (l: Record<string, unknown>): Servico => ({
  id: l.id as string,
  nome: l.nome as string,
  grupo: l.grupo as string | null,
  intencao: l.intencao as Servico["intencao"],
  sinonimos: l.sinonimos as string[],
  expressoes: l.expressoes as string[],
  pergunta: l.pergunta as string | null,
  dadosObrigatorios: l.dados_obrigatorios as Servico["dadosObrigatorios"],
  acoes: l.acoes as Servico["acoes"],
  integracao: l.integracao as Servico["integracao"],
  setor: l.setor as Servico["setor"],
  equipe: l.equipe as string | null,
  prioridade: l.prioridade as Servico["prioridade"],
  publico: l.publico as Servico["publico"],
  ativo: l.ativo as boolean,
  ordem: l.ordem as number,
});

test("o catálogo gravado pela migração é igual ao catálogo padrão do código", { skip: SEM_BANCO }, async () => {
  const { rows } = await c.query("select * from public.catalogo_servicos order by ordem");
  assert.deepEqual(rows.map(daLinha), CATALOGO_PADRAO);
});

test("todo serviço do catálogo inicial passa nas regras da tela de edição", { skip: SEM_BANCO }, async () => {
  const { rows } = await c.query("select * from public.catalogo_servicos");
  const catalogo = rows.map(daLinha);
  for (const s of catalogo) assert.deepEqual(validarServico(s, catalogo), [], s.id);
});

test("o banco recusa ação, perfil e dado obrigatório fora da lista", { skip: SEM_BANCO }, async () => {
  const inserir = (campo: string, valor: string) =>
    c.query(`insert into public.catalogo_servicos (id, nome, intencao, setor, prioridade, ${campo}) values ('teste', 'Teste', 'sistemas', 'CSTI', 'media', ${valor})`);
  await assert.rejects(inserir("acoes", "array['apagar_tudo']"), /check/);
  await assert.rejects(inserir("publico", "array['admin']"), /check/);
  await assert.rejects(inserir("publico", "'{}'::text[]"), /check/);
  await assert.rejects(inserir("dados_obrigatorios", "array['cpf']"), /check/);
  await assert.rejects(
    c.query("insert into public.catalogo_servicos (id, nome, intencao, setor, prioridade) values ('Com Espaço', 'Teste', 'sistemas', 'CSTI', 'media')"),
    /check/,
    "código só com letras minúsculas, números e hífen",
  );
});

test("módulo precisa de um sistema principal que exista; o principal com módulos não pode ser apagado", { skip: SEM_BANCO }, async () => {
  await assert.rejects(
    c.query("insert into public.catalogo_servicos (id, nome, grupo, intencao, setor, prioridade) values ('modulo-x', 'Módulo X', 'nao-existe', 'sistemas', 'CSTI', 'media')"),
    /foreign key/,
  );
  await assert.rejects(c.query("update public.catalogo_servicos set grupo = 'simlam' where id = 'simlam'"), /check/);
  await assert.rejects(c.query("delete from public.catalogo_servicos where id = 'siga'"), /foreign key/);
});
