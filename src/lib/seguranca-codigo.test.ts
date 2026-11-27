// Verificações estáticas de segurança no código (Sprint 24.2, DevSecOps).
// A-01: nenhuma senha de conta escrita no código que vai para o navegador (telas e componentes).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const RAIZ = new URL("../", import.meta.url).pathname;

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.(tsx?|jsx?)$/.test(nome) && !/\.test\./.test(nome) ? [caminho] : [];
  });
}

const doNavegador = [...arquivos(join(RAIZ, "components")), ...arquivos(join(RAIZ, "app"))].filter((f) => !f.includes(`${join("app", "api")}`));

test("A-01: nenhuma senha escrita no código das telas (vai para o navegador)", () => {
  const achados = doNavegador.flatMap((f) => {
    const texto = readFileSync(f, "utf8");
    return /\bsenha\s*:\s*["'`][^"'`]{4,}["'`]/i.test(texto) || /Demo-STI-\d{4}/.test(texto) ? [f.slice(RAIZ.length)] : [];
  });
  assert.deepEqual(achados, []);
});

test("A-01: o login não oferece acesso rápido a contas de demonstração", () => {
  const login = readFileSync(join(RAIZ, "components/auth/FormLogin.tsx"), "utf8");
  assert.doesNotMatch(login, /example\.com/);
  assert.doesNotMatch(login, /Acesso de demonstração/);
});
