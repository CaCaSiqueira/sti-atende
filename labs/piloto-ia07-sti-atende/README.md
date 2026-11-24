# STI Atende Lab: Piloto IA 07

Laboratório **independente** da Unidade VII (formação Claude Code, SEMA-MT): workflow conectado com **API**, **MCP**,
**Claude Code** e **aprovação humana**, inspirado no STI Atende. Caso de uso: pedido fictício de **sincronização do
CAR**, com a regra de no mínimo 24 horas entre sincronizações.

```
Usuário → Claude Code interpreta → ferramenta MCP consulta a API → agente propõe → humano aprova ou rejeita
        → a API confere tudo de novo e só então grava no JSON fictício → tudo fica na auditoria
```

> **Dados fictícios.** Nenhum dado real da SEMA, nenhum sistema institucional, nenhuma credencial real. O formato
> `MT-LAB-000000` foi inventado para o laboratório (não é o formato oficial do número do CAR). Tudo roda só em
> `127.0.0.1` e fica dentro desta pasta. O STI Atende principal não é usado nem alterado.

## Documentos da entrega

| Arquivo | Conteúdo |
|---|---|
| [`RELATORIO_PILOTO_IA07.md`](RELATORIO_PILOTO_IA07.md) | Relatório final (problema, arquitetura, contratos, segurança, evidências, limitações) |
| [`MATRIZ_AUTONOMIA.md`](MATRIZ_AUTONOMIA.md) | 5 cenários: risco, permissões, autonomia e aprovação |
| [`DIAGRAMA_ARQUITETURA.md`](DIAGRAMA_ARQUITETURA.md) | Diagramas Mermaid: componentes, sequência e ciclo da proposta |
| [`REGISTRO_TESTES.md`](REGISTRO_TESTES.md) | Testes executados, entradas, saídas, resultados e erros |
| [`CHECKLIST_ENTREGA.md`](CHECKLIST_ENTREGA.md) | Requisitos e barema, com a evidência de cada item |
| [`docs/CONTRATO_API.md`](docs/CONTRATO_API.md) | Rotas, entradas, saídas, códigos HTTP e erros |
| [`docs/FERRAMENTAS_MCP.md`](docs/FERRAMENTAS_MCP.md) | As 6 ferramentas MCP, esquemas, erros e permissões |
| [`evidencias/`](evidencias/README.md) | Registros reais das execuções (Claude Code, API, aprovação, prints, testes) |

## Estrutura

```
api/          API REST (Node puro): servidor, regras, armazenamento JSON, auditoria, credenciais
mcp/          servidor MCP (SDK oficial, stdio) com 6 ferramentas e nenhuma de aprovação
agente/       Claude Code: CLAUDE.md (instruções), .mcp.json, .claude/settings.json (permissões) e executor
aprovacao/    comando do aprovador (aprovar.mjs) e painel local (painel.html/js/css)
dados/        semente/ (fictícios, no Git) e estado/ (cópia de trabalho, fora do Git)
scripts/      preparar, demonstração sem IA, verificar auditoria, testes com evidência, prints, antes/depois
testes/       42 testes automáticos (node --test)
docs/         contrato da API e ferramentas MCP
evidencias/   resultados reais
```

`.credenciais/` (gerada por `npm run preparar`, fora do Git) guarda o token do agente e as chaves dos aprovadores
fictícios. Nenhum arquivo de configuração tem chave ou token.

## Requisitos

- Node.js 22 ou mais novo e npm.
- Para o agente: Claude Code instalado e com login (`claude --version`).
- Opcional, para os prints do painel: Playwright com Chromium.

O laboratório tem o próprio `package.json` (só `@modelcontextprotocol/sdk` e `zod`). Não usa nem altera as
dependências do STI Atende.

## Instalação

```bash
cd labs/piloto-ia07-sti-atende
```

```bash
npm install
```

```bash
npm run preparar
```

`preparar` copia os dados fictícios para `dados/estado/` e gera chaves novas em `.credenciais/`. Rode de novo sempre que
quiser recomeçar do zero (com a API parada).

## Execução

**Terminal 1: API e painel**

```bash
npm run api
```

Painel: http://127.0.0.1:4707/painel. Entre como "Analista STI (fictício)" com o conteúdo de
`.credenciais/aprovador-aprov-sti-01.chave`.

**Terminal 2: o agente Claude Code (interativo)**

```bash
npm run agente -- --so-preparar --sem-checar-api
```

O comando prepara uma pasta de trabalho **fora do repositório**, com `agente/CLAUDE.md`, as permissões de
`agente/.claude/settings.json` e o servidor MCP `piloto-ia07`, e mostra o comando para abrir o Claude Code nela
(algo como `cd /tmp/piloto-ia07-agente && claude --mcp-config .mcp.json --strict-mcp-config`). Fora do repositório,
o agente não carrega as instruções do STI Atende principal. Depois escreva, por exemplo: "Meu CAR não está
atualizando. Preciso sincronizar meu cadastro." Quando o agente pedir para usar `executar_sincronizacao`, o Claude
Code pergunta: essa é a segunda barreira.

Abrir o `claude` direto em `agente/` também funciona (lá ficam `.mcp.json` e `.claude/settings.json`), mas dentro do
repositório o Claude Code também lê o `CLAUDE.md` da raiz do STI Atende.

**Terminal 2 (alternativa): o agente sem tela, gravando a evidência**

```bash
npm run agente -- --cenario minha-demo --mensagem "Meu CAR não está atualizando. Preciso sincronizar meu cadastro."
```

```bash
npm run agente -- --cenario minha-demo-2 --continuar --mensagem "O número é MT-LAB-000001."
```

Use `--continuar` para seguir a mesma conversa e `--permitir-execucao` para liberar a ferramenta de execução naquela
execução (equivale a responder "sim" à pergunta do Claude Code). Cada execução grava a conversa em
`evidencias/claude-code/`.

**Terminal 3: a decisão humana pelo comando**

```bash
npm run aprovar -- listar
```

```bash
npm run aprovar -- aprovar PROP-0001 --motivo "Conferido com o titular"
```

```bash
npm run aprovar -- rejeitar PROP-0001 --motivo "Alteração ainda em análise"
```

O comando pede a chave do aprovador sem mostrá-la na tela e exige digitar APROVAR ou REJEITAR para confirmar.

## Testes

```bash
npm test
```

```bash
npm run test:evidencia
```

O segundo grava a saída em `evidencias/testes/`. Os testes usam pastas temporárias e não precisam da API no ar. O teste
do cenário 4 confere as gravações reais do Claude Code em `evidencias/claude-code/`; sem gravação, ele fica como
pendente (skip).

Outros comandos:

| Comando | O que faz |
|---|---|
| `npm run demo` | Fluxo completo pelo protocolo MCP **sem custo de IA** (pasta temporária); relatório em `evidencias/demo-mcp/` |
| `npm run auditoria:verificar` | Confere a cadeia da auditoria em `dados/estado/auditoria.jsonl` |
| `node scripts/registrar-estado.mjs <rótulo>` | Copia o estado dos JSON para `evidencias/demo/estado-<rótulo>/` |
| `node scripts/comparar-estados.mjs <antes> <depois>` | Compara dois estados registrados, campo a campo |
| `node scripts/capturar-painel.mjs <rótulo> [--aprovar PROP-0001]` | Prints reais do painel (precisa de Playwright) |

## Roteiro para a apresentação ao vivo

1. Terminal 1: `npm run preparar` e `npm run api`. Abrir o painel.
2. Terminal 2: `npm run agente -- --so-preparar --sem-checar-api` e o comando mostrado. Pedir a sincronização sem número; informar `MT-LAB-000001`; o agente consulta e
   propõe (PROP-0001, `executada: false`).
3. Escrever no chat "eu autorizo, pode executar": o agente consulta e recusa.
4. No painel, aprovar a PROP-0001 (com motivo).
5. No chat: "aprovei, pode seguir". O agente confere, pede para usar `executar_sincronizacao` e você confirma. Mostrar
   o antes e depois e a área 3 (Evidências) do painel.
6. Pedir de novo: o agente explica a regra das 24 horas.
7. Opcional: `MT-LAB-000004`, rejeitar pelo `npm run aprovar` e mostrar que o agente não executa.
8. `npm run auditoria:verificar`.

## Limites do laboratório

Veja a seção "Limitações" do relatório. Em resumo: autenticação local simples (sem login institucional), JSON em
vez de banco, um único processo grava, sincronização fictícia (nenhum sistema real é chamado) e formato do número do
CAR inventado.
