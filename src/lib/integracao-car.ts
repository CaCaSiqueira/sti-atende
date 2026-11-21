/**
 * Integração com o CAR: contrato do adaptador e estados do pedido de sincronização.
 * Funções puras (sem servidor): usadas por lib/sync-car.ts, pelo chat e pelos testes.
 *
 * Hoje NÃO há adaptador real: ele depende de acesso à rede interna da SEMA. Sem ele, o pedido é só registrado
 * ("solicitada") e marcado como simulação. Para ligar a integração, implemente AdaptadorCar e devolva-o em
 * lib/sync-car.ts (obterAdaptadorCar). "Concluída" só aparece com o protocolo devolvido pelo serviço.
 */

export type EstadoSync = "solicitada" | "em_processamento" | "concluida" | "falhou";

/** O que o serviço do CAR precisa devolver para o resultado ser rastreável. */
export interface RespostaServicoCar {
  protocolo: string;
  situacao: "em_processamento" | "concluida";
  mensagem?: string;
}

export interface AdaptadorCar {
  solicitar(clienteId: string): Promise<RespostaServicoCar>;
}

export interface EstadoPedido {
  status: EstadoSync;
  simulacao: boolean;
  protocolo: string | null;
  detalhe: string | null;
}

/** Sem adaptador: só o registro do pedido. Nada foi enviado ao CAR. */
export const PEDIDO_SIMULADO: EstadoPedido = { status: "solicitada", simulacao: true, protocolo: null, detalhe: null };

/**
 * Estado do pedido depois de chamar o adaptador real.
 * Resposta sem protocolo não é rastreável: vira "falhou", nunca "concluída".
 */
export function estadoAposResposta(resposta: RespostaServicoCar | null, falha?: string): EstadoPedido {
  if (falha !== undefined) return { status: "falhou", simulacao: false, protocolo: null, detalhe: falha.slice(0, 500) };
  if (resposta === null) return PEDIDO_SIMULADO;
  const protocolo = resposta.protocolo?.trim();
  if (!protocolo) {
    return { status: "falhou", simulacao: false, protocolo: null, detalhe: "O serviço do CAR respondeu sem protocolo: resultado não rastreável." };
  }
  return { status: resposta.situacao === "concluida" ? "concluida" : "em_processamento", simulacao: false, protocolo, detalhe: resposta.mensagem?.slice(0, 500) ?? null };
}
