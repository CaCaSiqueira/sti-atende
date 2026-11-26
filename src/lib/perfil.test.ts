import { test } from "node:test";
import assert from "node:assert/strict";
import { ehPublica, exigeSti, perfilDe } from "./perfil.ts";

test("perfil vem de app_metadata e o desconhecido vira externo", () => {
  assert.equal(perfilDe({ perfil: "sti" }), "sti");
  assert.equal(perfilDe({ perfil: "servidor" }), "servidor");
  assert.equal(perfilDe({ perfil: "externo" }), "externo");
  assert.equal(perfilDe({ perfil: "admin" }), "externo");
  assert.equal(perfilDe({}), "externo");
  assert.equal(perfilDe(undefined), "externo");
});

test("nome antigo 'interno' (equipe de TI até a v1.0.0) continua sendo STI", () => {
  assert.equal(perfilDe({ perfil: "interno" }), "sti");
});

test("Visão Geral e Configurações são exclusivas da STI", () => {
  assert.equal(exigeSti("/visao-geral"), true);
  assert.equal(exigeSti("/configuracoes"), true);
  assert.equal(exigeSti("/api/orquestracao"), true);
  assert.equal(exigeSti("/api/orquestracao/simular"), true);
  assert.equal(exigeSti("/catalogo"), true);
  assert.equal(exigeSti("/api/catalogo"), true);
  assert.equal(exigeSti("/api/catalogo/siga"), true);
  assert.equal(exigeSti("/conhecimento"), true);
  assert.equal(exigeSti("/api/conhecimento/testar"), true);
  assert.equal(exigeSti("/categorias"), true);
  assert.equal(exigeSti("/api/categorias/sugerir"), true);
  assert.equal(exigeSti("/inteligencia"), true);
  assert.equal(exigeSti("/api/inteligencia/consulta"), true);
  assert.equal(exigeSti("/api/ia/seguranca"), true, "registros de segurança da IA: só STI (Sprint 24)");
  assert.equal(exigeSti("/chamados"), false);
  assert.equal(exigeSti("/chamados/INC-0500"), false);
  assert.equal(exigeSti("/assistente"), false);
});

test("rotas públicas não casam por prefixo parcial", () => {
  assert.equal(ehPublica("/login"), true);
  assert.equal(ehPublica("/api/health"), true);
  assert.equal(ehPublica("/loginx"), false);
  assert.equal(ehPublica("/api/chat"), false);
  assert.equal(ehPublica("/api/anexos/abc"), false);
});

test("arquivos do app no celular abrem sem login, só no caminho exato", () => {
  assert.equal(ehPublica("/manifest.webmanifest"), true);
  assert.equal(ehPublica("/sw.js"), true);
  assert.equal(ehPublica("/offline.html"), true);
  assert.equal(ehPublica("/sw.js/x"), false);
  assert.equal(ehPublica("/sw.jsx"), false);
  assert.equal(ehPublica("/offline"), false);
});
