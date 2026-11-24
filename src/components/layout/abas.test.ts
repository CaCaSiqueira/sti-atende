import { test } from "node:test";
import assert from "node:assert/strict";
import { abasDoCelular, menuMarcado } from "./abas.ts";

const item = (href: string) => ({ href });
const hrefs = (lista: { href: string }[]) => lista.map((i) => i.href);

// O que cada perfil vê no menu principal (mesma ordem de NAV_PRINCIPAL).
const DA_STI = ["/assistente", "/visao-geral", "/chamados", "/chamados/novo"].map(item);
const DO_USUARIO = ["/assistente", "/chamados", "/chamados/novo"].map(item);

test("STI: Assistente, Chamados, Visão geral e Novo, nessa ordem", () => {
  assert.deepEqual(hrefs(abasDoCelular(DA_STI)), ["/assistente", "/chamados", "/visao-geral", "/chamados/novo"]);
});

test("usuário externo e interno: Assistente, Chamados e Novo (sem Visão geral)", () => {
  assert.deepEqual(hrefs(abasDoCelular(DO_USUARIO)), ["/assistente", "/chamados", "/chamados/novo"]);
});

test("telas de administração nunca viram aba (ficam no Menu)", () => {
  const comAdmin = [...DA_STI, item("/catalogo"), item("/configuracoes"), item("/inteligencia")];
  assert.deepEqual(hrefs(abasDoCelular(comAdmin)), ["/assistente", "/chamados", "/visao-geral", "/chamados/novo"]);
});

test("Menu marcado só quando a tela atual não é uma aba", () => {
  const abas = abasDoCelular(DA_STI);
  const ativoEm = (atual: string) => (href: string) => atual === href || atual.startsWith(`${href}/`);
  assert.equal(menuMarcado("/catalogo", abas, ativoEm("/catalogo")), true);
  assert.equal(menuMarcado("/assistente", abas, ativoEm("/assistente")), false);
  assert.equal(menuMarcado("/chamados/INC-0500", abas, ativoEm("/chamados/INC-0500")), false);
  assert.equal(menuMarcado(null, abas, ativoEm("/catalogo")), false);
});
