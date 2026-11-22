# Dados fictícios para apresentação

Scripts usados para preparar a produção para a apresentação do MVP (aprovado em 22/11/2026). **Não são dados reais da
SEMA**: enquanto estiverem no ar, todas as telas mostram a faixa "Dados fictícios para apresentação".

| Arquivo | O que faz |
|---|---|
| `limpeza.sql` | Guarda uma cópia dos dados de teste no schema `copia_testes` (invisível para o sistema) e apaga os testes |
| `gerar.ts` | Gera `carga.sql` e `remover.sql` com as regras do próprio sistema (descrição do chamado, sugestão de categoria). Mesma base → mesmo script |
| `carga.sql` | 208 chamados (INC-9001 em diante) em 90 dias, histórico, classificação, 268 atendimentos do agente, 8 categorias e 3 procedimentos de exemplo, e liga o aviso |
| `remover.sql` | Apaga só os dados fictícios e desliga o aviso |
| `validar.ts` | Confere os três scripts num PostgreSQL local com todas as migrações (nada toca produção) |

```bash
node scripts/apresentacao/gerar.ts 2026-11-22T16:00:00Z
BANCO_TESTE_URL=postgres://usuario@localhost:5432/postgres node scripts/apresentacao/validar.ts
```

- Marcação: chamados `INC-9001`…`INC-9999`; atendimentos e procedimentos com id `00000000-0000-4000-a000-…`;
  categorias pelos códigos listados em `remover.sql`; aviso na linha `apresentacao` da tabela `parametros`.
- Solicitantes e analista: as contas de demonstração (nomes fictícios). Procedimentos com a fonte "Exemplo para
  apresentação – não é POP oficial".
- Para outra data de apresentação: rode `remover.sql`, gere de novo com a nova base e aplique `carga.sql`.
- `remover.sql` só é aplicado quando a responsável pedir. A cópia dos testes (`copia_testes`) só é apagada quando ela pedir.
