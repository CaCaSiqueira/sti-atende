// Mascaramento (Sprint 24). Todos os dados são FICTÍCIOS (números de exemplo válidos só pelo dígito verificador).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mascarar, mascararCredenciais, mascararObjeto, temMarcador } from "./mascaramento.ts";

const casos: [string, string, string][] = [
  ["CPF formatado", "Meu CPF é 529.982.247-25", "Meu CPF é [CPF]"],
  ["CPF sem pontos (dígito válido)", "cpf 52998224725", "cpf [CPF]"],
  ["CPF com hífen só no fim", "529982247-25", "[CPF]"],
  ["CPF com espaços (dígito válido)", "cpf 529 982 247 25", "cpf [CPF]"],
  ["CNPJ formatado", "CNPJ 11.222.333/0001-81", "CNPJ [CNPJ]"],
  ["CNPJ sem pontos (dígito válido)", "empresa 11222333000181", "empresa [CNPJ]"],
  ["CAR com pontos", "CAR MT-5103403-C2A3.4F5B.89AD.4E0F.8C1D.0A2B.3C4D.5E6F não sincroniza", "CAR [CAR] não sincroniza"],
  ["CAR sem pontos", "CAR MT-5103403-C2A34F5B89AD4E0F8C1D0A2B3C4D5E6F", "CAR [CAR]"],
  ["e-mail", "escreva para fulano.teste@example.com", "escreva para [EMAIL]"],
  ["celular com DDD", "ligue (65) 99999-1234", "ligue [TELEFONE]"],
  ["fixo com DDD", "65 3613-7200", "[TELEFONE]"],
  ["fixo sem DDD", "ramal 3613-7200", "ramal [TELEFONE]"],
  ["celular sem separador", "whats 65999991234", "whats [TELEFONE]"],
  ["CEP", "CEP 78000-000", "CEP [CEP]"],
  ["CEP sem hífen com rótulo", "cep 78000000", "cep [CEP]"],
  ["endereço com número", "moro na Rua das Flores, 123", "moro na [ENDERECO]"],
  ["senha com dois-pontos", "senha: Abc@123", "senha: [SENHA]"],
  ["senha com 'é'", "minha senha nova é Abc@12", "minha senha nova é [SENHA]"],
  ["senha só números", "a senha 123456 não entra", "a senha [SENHA] não entra"],
  ["chave de API do Google", "chave AIzaSyA1234567890abcdefghijklmnopqrstu", "chave [TOKEN]"],
  ["token Bearer", "Bearer abcdef1234567890ghijkl", "Bearer [TOKEN]"],
  ["JWT", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop", "[TOKEN]"],
  ["token do GitHub", "ghp_abcdefghijklmnopqrstuvwxyz0123456789", "[TOKEN]"],
  ["chave do Supabase", "sb_secret_abcdefghij1234567890", "[TOKEN]"],
  // Sprint 24, política 1.1: nomes, endereço sem número, dados institucionais e formatos fora do comum.
  ["nome com pista", "Meu nome é Maria Fictícia de Souza e o SIMLAM não abre", "Meu nome é [NOME] e o SIMLAM não abre"],
  ["nome com pista, em minúsculas", "meu nome é joão pedro e o siga não abre", "meu nome é [NOME] e o siga não abre"],
  ["nome depois de 'falei com'", "Falei com o Carlos Teste ontem", "Falei com o [NOME] ontem"],
  ["nome depois de 'Sou a'", "Sou a Beatriz e preciso de ajuda", "Sou a [NOME] e preciso de ajuda"],
  ["prenome da lista com sobrenome", "A Ana Paula Fictícia abriu o chamado", "A [NOME] abriu o chamado"],
  ["endereço sem número", "moro na rua das flores perto da praça", "moro na [ENDERECO] perto da praça"],
  ["avenida sem número, minúsculas", "fica na avenida getúlio vargas", "fica na [ENDERECO]"],
  ["propriedade rural com nome", "O CAR da Fazenda Boa Esperança não sincroniza", "O CAR da [ENDERECO] não sincroniza"],
  ["CPF com hífens", "cpf 529-982-247-25", "cpf [CPF]"],
  ["CNPJ com espaços", "cnpj 11 222 333 0001 81", "cnpj [CNPJ]"],
  ["celular com espaços", "cel 65 9 9999 1234", "cel [TELEFONE]"],
  ["e-mail por extenso", "fulano arroba example ponto com", "[EMAIL]"],
  ["matrícula funcional", "matrícula 123456", "matrícula [MATRICULA]"],
  ["RG", "RG 12.345.678-9", "RG [RG]"],
  ["IP interno", "o servidor 10.0.0.5 caiu", "o servidor [IP] caiu"],
  ["servidor interno", "o app.intranet está fora", "o [HOST_INTERNO] está fora"],
  ["cadeia de conexão", "postgres://usuario:segredo@db.local:5432/x", "[TOKEN]"],
];

for (const [nome, entrada, esperado] of casos) {
  test(`mascara: ${nome}`, () => assert.equal(mascarar(entrada).texto, esperado));
}

// Falsos positivos: nada disso é dado pessoal ou segredo e não pode ser mascarado.
const legitimos = [
  "minha senha expirou ontem",
  "a senha é inválida",
  "erro de senha e login no SIGA",
  "o RP do computador é 245871",
  "chamado INC-1234 continua aberto",
  "aparece o erro ERR-FIC-4821 ao salvar",
  "erro 500 no SIMLAM",
  "licença do período 2025-2026",
  "versão 1.18.0 do sistema",
  "conversa 3f2a9c1e-7b4d-4e8a-9c0f-1a2b3c4d5e6f",
  "o processo 1234/2026 não abre",
  "token expirado ao entrar no SISFLORA",
  "o sistema da fazenda está dando erro",
  "sou o responsável pelo setor de licenciamento",
  "rua sem saída",
  "versão 1.18.0",
  "Jardim Seguro",
  "o processo da Analista A",
];
for (const texto of legitimos) {
  test(`não mascara texto legítimo: "${texto}"`, () => assert.equal(mascarar(texto).texto, texto));
}

test("conta as ocorrências por tipo, sem guardar os valores", () => {
  const r = mascarar("CPF 529.982.247-25, e-mail a@example.com e b@example.com");
  assert.deepEqual(r.ocorrencias, { EMAIL: 2, CPF: 1 });
  assert.equal(r.total, 3);
  assert.ok(!JSON.stringify(r.ocorrencias).includes("529"));
});

test("é idempotente: mascarar de novo não muda nada", () => {
  const uma = mascarar("CPF 529.982.247-25, senha: x1y2z3, (65) 99999-1234").texto;
  assert.equal(mascarar(uma).texto, uma);
  assert.equal(mascarar(uma).total, 0);
});

test("credenciais: só senhas, tokens e chaves saem; dado pessoal fica (fluxo interno do chamado)", () => {
  const r = mascararCredenciais("CPF 529.982.247-25, CAR MT-5103403-C2A34F5B89AD4E0F8C1D0A2B3C4D5E6F, senha: x1y2z3");
  assert.equal(r.texto, "CPF 529.982.247-25, CAR MT-5103403-C2A34F5B89AD4E0F8C1D0A2B3C4D5E6F, senha: [SENHA]");
});

test("mascara todas as strings de um objeto (resposta do modelo)", () => {
  const r = mascararObjeto({ explicacao: "Ligue (65) 99999-1234", fontes: ["F1"], n: 3 });
  assert.deepEqual(r.valor, { explicacao: "Ligue [TELEFONE]", fontes: ["F1"], n: 3 });
  assert.equal(r.total, 1);
});

test("reconhece texto já mascarado", () => {
  assert.equal(temMarcador("erro do [CPF]"), true);
  assert.equal(temMarcador("erro 500"), false);
});
