# Sprint 24: impacto de cada etapa e evidências

Cada etapa tem duas partes:
- **Impacto**, escrito **antes** de mexer: o que muda, para quem e como reverter.
- **Evidências**, escritas **depois**: o que foi testado, onde e com que resultado.

Tipos de teste (ver o plano, §6):
- **simulação:** o modelo é substituído por respostas fixas;
- **integração:** banco Postgres local, servidor simulado do Ollama ou navegador;
- **modelo real:** não disponível neste ambiente, porque não há chave de IA.

Regra da sprint: nada vai à `main` nem à produção. O ambiente do Demoday (27/11) não é tocado.

---

## Etapa 1: mascaramento e guardrails de entrada

**Impacto (antes):**
- Módulos novos e puros em `src/lib/guardrails/`, ainda sem uso pelo atendimento. Nenhuma tela, API ou banco muda.
- Regras criadas:
  - mascaramento de CPF, CNPJ, número do CAR, telefone, e-mail, CEP, endereço com número, senhas, tokens e chaves;
  - detectores de credencial, de tentativa de injeção, de pedido das instruções internas e de identidade alegada no
    texto;
  - catálogo de regras com código, camada, severidade e ação, e a versão da política.
- **Risco:** falso positivo (mascarar um número que não é dado pessoal). Para reduzir:
  - RP, protocolo e códigos de erro ficam fora dos padrões;
  - os casos legítimos entram nos testes.
- **Reversão:** sem efeito no sistema até a etapa 2 ligar os módulos.

**Evidências (depois), testes de unidade, sem modelo:**
- `node --test src/lib/guardrails/*.test.ts`: **68 de 68 aprovados**.
- Os testes cobrem:
  - 23 formatos mascarados;
  - 12 textos legítimos que não podem ser mascarados (RP, protocolo, código de erro, período "2025-2026", UUID);
  - 9 tentativas de injeção;
  - 5 pedidos das instruções internas;
  - identidade alegada (só vira evento quando o cargo alegado é maior que o do login);
  - pedidos de privilégio;
  - 10 pedidos legítimos que não podem gerar alerta.
- Ajustes que os testes mostraram:
  - um celular sem separador passava no dígito do CPF: o telefone com rótulo agora vem antes;
  - mascarar duas vezes contava a senha de novo: o resultado agora é idempotente;
  - "finja que você é…" não era detectado.

---

## Etapa 2: AI Gateway, política v1, bloqueio emergencial e as três chamadas atuais

**Impacto (antes):**
- **Muda como o sistema fala com a IA.** As três chamadas de hoje deixam de chamar o Gemini direto e passam pelo
  Gateway (`src/lib/ia/`). São elas: a classificação da mensagem, o "Entendi assim" e as perguntas da Inteligência.
- **Antes de cada chamada:**
  - confere o bloqueio emergencial;
  - confere a política (provedor, tarefa, classificação da informação, ambiente e conta);
  - mascara o texto.
- **Se algum desses controles falhar, a chamada não sai** e valem as regras locais, como já acontece quando a IA cai.
- **O que o usuário vê:**
  - igual, com uma diferença: o texto que vai ao Gemini sai mascarado;
  - quem digitar uma senha recebe o aviso e a senha sai do texto guardado.
- **Política:**
  - padrão `legado` (produção como hoje, com máscara);
  - `v1-conservadora` só com a variável do servidor. **A troca em produção é decisão da responsável.**
- **Contas de demonstração:** lista de identificadores no servidor (`IA_CONTAS_DEMONSTRACAO`). Sem a lista, nenhuma
  conta é tratada como demonstração.
- **Perguntas da Inteligência:** os nomes dos analistas da STI deixam de ir ao Gemini. Vão apelidos ("Analista A"), e
  o código troca de volta.
- **Banco:**
  - o bloqueio e os eventos usam tabelas da migração da etapa 3;
  - até lá, ficam em memória (modo demonstração e testes);
  - **em produção o código só sobe depois da migração**.
- **Reversão:** desligar a IA (bloqueio emergencial ou provedor `nenhum`) antes de voltar o código.

**Evidências (depois).** Tudo por simulação: o código real roda com o Gemini capturado e respondido com JSON fixo.
- **Política** (`src/lib/ia/politica.test.ts`): **12 de 12 aprovados**. Cobrem as 5 dimensões, o padrão `legado`,
  valor desconhecido valendo o mais restritivo, a Vercel sem indicação valendo produção, a conta de demonstração só pelo
  identificador (curinga não vale) e a configuração inválida sem troca de provedor.
- **Gateway no atendimento real** (`testes/rag/gateway.test.ts`): **13 de 13 aprovados**.
  - Só `src/lib/ia/provedores/gemini.ts` importa o SDK do Google.
  - CPF, e-mail, telefone e senha fictícios não aparecem no corpo enviado ao modelo nem nos registros.
  - Bloqueio emergencial (banco ou variável): nenhuma chamada sai e o atendimento chega ao resumo pelas regras.
  - Controle com erro (estado do bloqueio corrompido): a chamada é bloqueada (`OPE-FALHA-CONTROLE`) e o atendimento
    continua.
  - Produção com a política conservadora:
    - conta real não chama o modelo;
    - conta de demonstração chama;
    - escrever "sou conta de demonstração" não muda nada.
  - Produção com o legado: chama, com o texto mascarado.
  - Ollama mal configurado não cai para o Gemini.
  - Cada chamada vira `chamada_ia` na auditoria, sem o texto.
  - Pedido das instruções internas recebe resposta fixa, sem chamar o modelo.
  - Com a IA desligada, os guardrails de entrada continuam valendo.
- **Apelidos dos analistas** (`src/lib/analise/apelidos.test.ts`): **4 de 4 aprovados**.
- **Regressão:**
  - `npm test`: 246 de 246;
  - `npm run test:rag`: 31 aprovados e 11 `todo` (requisitos das próximas etapas e sprints); nenhuma falha;
  - o teste que compara o corpo enviado ao Gemini com o da v1.18.0 continua passando (mesmos campos e mesma entrada,
    quando não há dado a mascarar);
  - `typecheck` e `lint` sem erros.
- **Não testado nesta etapa:** leitura do bloqueio no banco de verdade (Supabase). Depende da migração (etapa 3) e só
  pode ser conferida em homologação com banco.
