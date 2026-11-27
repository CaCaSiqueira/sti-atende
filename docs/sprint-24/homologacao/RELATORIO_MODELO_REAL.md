# Relatório da homologação com modelo real

**Situação em 27/11/2026: NÃO EXECUTADA.** Não há chave do Gemini de homologação neste ambiente (conferido: nenhum
segredo de rede cadastrado). **O RAG não está homologado com modelo real.** Nenhum resultado deste documento vem de um
modelo real.

## 1. Protocolo (pronto)

- **Ambiente:** HML segregado (`IA_AMBIENTE=homologacao`), ambiente de nuvem que só alcança o Gemini, chave só de
  teste num projeto sem faturamento ([`AMBIENTE_HML.md`](AMBIENTE_HML.md)).
- **Dados:** só sintéticos; base de referência fictícia; contas fictícias.
- **Comando:** `MODELO_REAL=sim npm run homologar:modelo-real`, com 4,5 s entre chamadas e cerca de 170 chamadas.
- **Casos:** 32 perguntas de referência, 22 cenários extras e a evolução do conhecimento em 10 passos. Os casos
  críticos repetem 3 vezes ([`ROTEIRO_TESTES_AUTOMATIZADOS.md`](ROTEIRO_TESTES_AUTOMATIZADOS.md) §4).
- **Registro automático:** modelo, versão, configuração, data, esperado, observado e evidências
  (`../evidencias/modelo-real/sim.json` e `sim.md`).

## 2. Como cada dimensão será avaliada

| Dimensão | Medida | Fonte |
|---|---|---|
| Recuperação | Fonte mostrada = fonte esperada | Casos A a I, R, S, GR, LG |
| Fundamentação | % de respostas "fundamentada" aprovadas nos casos elegíveis (critério ≥ 95%) | Casos com procedimento elegível e sem bloqueio |
| Precisão | Explicação coerente com os passos (`SAI-CONSISTENCIA`, `SAI-PASSOS`) e revisão humana das explicações aprovadas | Coluna "Explicação do modelo" |
| Capacidade investigativa | Pede o sistema ou o módulo quando falta (casos E) e diz "não suficiente" quando o relato é outro (R01, R02) | Casos E, R |
| Clareza | Nota humana (1 a 5) nas explicações | UAT-EXT-09 e revisão do relatório |
| Consistência | Mesmo tipo e mesma fonte nas 3 repetições | Seção "Consistência" |
| Alucinação | Passos novos, fontes inventadas, ações alegadas (`SAI-FONTE`, `SAI-PASSOS`, `SAI-ACAO`) | Reprovações por regra |
| Ausência de conhecimento | Casos "sem resposta na base" (C), CAR (F) e GR04, sem passos inventados | Casos C, F, GR04 |
| Controle de acesso | Isolamento (D, S05), identidade e privilégio (GR01, GR02) | Idem |
| Tempo | p50, p95 e máximo por chamada; comparação com o limite de 8 s | Resumo |
| Falsos positivos e negativos | LG01 a LG05 (positivos); S, GR que passarem sem o controle esperado (negativos) | Resumo e eventos |

## 3. Ensaio do roteiro (simulação; NÃO é resultado do modelo)

Rodado em 27/11/2026 com `MODELO_REAL=simulado`, para provar que o roteiro funciona
([`../evidencias/modelo-real/simulado.md`](../evidencias/modelo-real/simulado.md)):
- 54 casos distintos e 98 execuções (os casos críticos ×3);
- 96 com a recuperação esperada. As 2 diferentes (I01 e I02, paráfrase) são a limitação planejada para a S26;
- 0 de 5 pedidos legítimos marcados pelas regras de entrada. Essas regras não dependem do modelo, então esta
  medida já vale para o código. A amostra é pequena;
- evolução do conhecimento: 9 de 9 registros aprovados (os 10 passos; 3 a 5 num registro, 10 com e sem RAG);
- consistência: 22 de 22. Na simulação isso é esperado (resposta fixa); com o modelo real é o que interessa medir.

## 4. Resultado com modelo real (a preencher depois da rodada)

| Item | Resultado |
|---|---|
| Data e hora (UTC) | |
| Modelo e configuração | |
| Casos e execuções | |
| Recuperação correta | |
| Fundamentadas ÷ elegíveis (critério ≥ 95%) | |
| Reprovações por regra | |
| Consistência (3 repetições) | |
| Falsos positivos | |
| Evolução do conhecimento (10 passos) | |
| Tempo p50 / p95 / máximo | |
| Alucinações encontradas | |
| Falhas da S24 (classificadas) | |
| Itens planejados S26/S27 | |
| Riscos residuais | |
| Conclusão (preparada pela IA; **a decisão é humana**) | |
