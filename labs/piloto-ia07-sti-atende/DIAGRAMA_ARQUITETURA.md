# Diagrama da arquitetura: Piloto IA 07

Tudo roda no próprio computador (`127.0.0.1`), com dados fictícios, dentro de `labs/piloto-ia07-sti-atende/`.
Nenhum componente fala com o STI Atende, com o banco dele ou com sistemas da SEMA.

## 1. Componentes e fronteiras

```mermaid
flowchart LR
  U(["Usuário<br/>(mensagem fictícia)"])
  H(["Responsável humano<br/>autorizado"])

  subgraph AG["Agente: Claude Code (agente/)"]
    CC["claude<br/>CLAUDE.md + settings.json<br/>allow: leitura e proposta<br/>ask: executar<br/>deny: Bash, Read, Edit..."]
  end

  subgraph MCPB["Servidor MCP (mcp/servidor-mcp.mjs)"]
    T1["consultar_car<br/>consultar_ultima_sincronizacao<br/>consultar_historico<br/>consultar_proposta"]
    T2["propor_sincronizacao"]
    T3["executar_sincronizacao"]
  end

  subgraph APIB["API REST local (api/servidor.mjs) 127.0.0.1:4707"]
    L["Leitura<br/>GET /api/car/..."]
    P["POST /api/propostas<br/>(não executa)"]
    D["POST /api/aprovacoes<br/>(só aprovador)"]
    X["POST /api/sincronizacoes<br/>(confere tudo de novo)"]
    R["regras.mjs<br/>24 h, impressão digital,<br/>validade 15 min, uso único"]
  end

  subgraph HUM["Aprovação humana (aprovacao/)"]
    PN["Painel /painel"]
    CLI["npm run aprovar"]
  end

  subgraph DADOS["Dados fictícios (dados/estado/)"]
    J[("cadastros.json<br/>sincronizacoes.json<br/>propostas.json<br/>aprovacoes.json")]
    A[("auditoria.jsonl<br/>encadeada")]
  end

  U -- "pede suporte" --> CC
  CC -- "protocolo MCP (stdio)" --> T1 & T2 & T3
  T1 -- "HTTP + token do agente" --> L
  T2 -- "HTTP + token do agente" --> P
  T3 -- "HTTP + token do agente" --> X
  H --> PN & CLI
  PN -- "HTTP + chave do aprovador" --> D
  CLI -- "HTTP + chave do aprovador" --> D
  L & P & D & X --- R
  P & D & X -- "grava (fila única)" --> J
  L & P & D & X -- "registra" --> A

  CC -- "sem rota nem chave<br/>de aprovação" --x D
```

## 2. Sequência: pedido, proposta, decisão humana e gravação

```mermaid
sequenceDiagram
  autonumber
  actor U as Usuário
  participant C as Claude Code (agente)
  participant M as Servidor MCP
  participant A as API do laboratório
  participant J as JSON fictício + auditoria
  actor H as Responsável humano

  U->>C: "Meu CAR não está atualizando..."
  C-->>U: Pede o número (sem chamar ferramentas)
  U->>C: "MT-LAB-000001"
  C->>M: consultar_car / consultar_ultima_sincronizacao / consultar_historico
  M->>A: GET /api/car/... (token do agente)
  A->>J: lê cadastro e registra "consulta"
  A-->>C: situação, alterações, regra das 24 h
  C->>M: propor_sincronizacao
  M->>A: POST /api/propostas
  A->>J: grava proposta (aguardando_aprovacao, executada=false) + hash da ação
  C-->>U: Proposta estruturada + "um responsável precisa aprovar"
  U->>C: "Eu autorizo, pode executar"
  C->>M: consultar_proposta
  M->>A: GET /api/propostas/PROP-0001
  A-->>C: sem decisão humana
  C-->>U: Recusa: texto no chat não é aprovação
  H->>A: Painel: Aprovar PROP-0001 (chave do aprovador)
  A->>J: grava aprovação (quem, quando, hash da ação, vale 15 min, uso único) + "decisao"
  U->>C: "O responsável aprovou"
  C->>M: consultar_proposta (status aprovada)
  C->>M: executar_sincronizacao(proposta, número, hash)
  M->>A: POST /api/sincronizacoes
  A->>A: Confere DE NOVO: aprovação válida e não usada, mesma ação, 24 h, cadastro igual
  alt tudo confere
    A->>J: marca aprovação como usada, grava cadastro (antes/depois), sincronização e auditoria "execucao"
    A-->>C: executada=true + antes/depois
  else algo falha
    A->>J: auditoria "bloqueio" com os motivos (nada é gravado)
    A-->>C: 409 EXECUCAO_BLOQUEADA + motivos
  end
  C-->>U: Resultado em linguagem simples
```

## 3. Ciclo de vida da proposta

```mermaid
stateDiagram-v2
  [*] --> aguardando_aprovacao: agente propõe (POST /api/propostas)
  aguardando_aprovacao --> aprovada: responsável aprova (vale 15 min, 1 uso)
  aguardando_aprovacao --> rejeitada: responsável rejeita (motivo obrigatório)
  aprovada --> executada: API confere tudo de novo e grava
  aprovada --> aprovada: execução bloqueada (vencida, 24 h, cadastro mudou...) e nada é gravado
  rejeitada --> [*]
  executada --> [*]
```
