import "server-only";
import { PEDIDO_SIMULADO, estadoAposResposta, type AdaptadorCar, type EstadoPedido } from "./integracao-car";
import { obterSupabase } from "./supabase";

/** Regra de SLA do CAR: no máximo 1 pedido de sincronização a cada 24h por solicitante, para proteger o Oracle da SEMA. */
export const JANELA_SYNC_MS = 24 * 60 * 60 * 1000;

export type ResultadoSync = ({ aceita: true } & EstadoPedido & { liberaEm: number }) | { aceita: false; liberaEm: number };

/**
 * Ponto de encaixe da integração real com o CAR (depende da rede interna da SEMA).
 * Enquanto devolver null, todo pedido é simulação: fica registrado como "solicitada" e nada é enviado ao CAR.
 */
function obterAdaptadorCar(): AdaptadorCar | null {
  return null;
}

// Modo demonstração (sem banco): vale só enquanto o servidor estiver no ar.
const memoria = new Map<string, number>();

/**
 * Pede uma sincronização. A regra de 24h é decidida de forma atômica no banco
 * (função solicitar_sincronizacao_car, com trava por solicitante): pedidos simultâneos não passam juntos.
 * O pedido simulado também conta para a regra.
 */
export async function solicitarSincronizacaoCar(clienteId: string, agora = Date.now()): Promise<ResultadoSync> {
  const db = obterSupabase();

  if (!db) {
    const ultima = memoria.get(clienteId);
    if (ultima && agora - ultima < JANELA_SYNC_MS) return { aceita: false, liberaEm: ultima + JANELA_SYNC_MS };
    memoria.set(clienteId, agora);
    return { aceita: true, ...PEDIDO_SIMULADO, liberaEm: agora + JANELA_SYNC_MS };
  }

  const { data, error } = await db.rpc("solicitar_sincronizacao_car", { p_cliente_id: clienteId, p_janela_segundos: JANELA_SYNC_MS / 1000 });
  if (error) throw new Error(`Falha ao registrar o pedido de sincronização: ${error.message}`);
  const linha = (data as { aceita: boolean; sincronizacao_id: number; libera_em: string }[])[0];
  const liberaEm = Date.parse(linha.libera_em);
  if (!linha.aceita) return { aceita: false, liberaEm };

  const adaptador = obterAdaptadorCar();
  if (!adaptador) return { aceita: true, ...PEDIDO_SIMULADO, liberaEm };

  // Integração real: o resultado só é "concluída" com protocolo do serviço (ver integracao-car.ts).
  let estado: EstadoPedido;
  try {
    estado = estadoAposResposta(await adaptador.solicitar(clienteId));
  } catch (e) {
    estado = estadoAposResposta(null, e instanceof Error ? e.message : "Erro ao chamar o serviço do CAR");
  }
  const { error: erroEstado } = await db
    .from("car_sincronizacoes")
    .update({ status: estado.status, simulacao: estado.simulacao, protocolo: estado.protocolo, detalhe: estado.detalhe, atualizada_em: new Date().toISOString() })
    .eq("id", linha.sincronizacao_id);
  if (erroEstado) console.error(`[sync-car] Falha ao gravar o estado do pedido ${linha.sincronizacao_id}: ${erroEstado.message}`);
  return { aceita: true, ...estado, liberaEm };
}
