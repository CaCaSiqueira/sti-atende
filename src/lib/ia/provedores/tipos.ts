/** Contrato comum dos provedores do AI Gateway. */
export interface ChamadaProvedor {
  modelo: string;
  instrucoes: string;
  entrada: string;
  /** JSON Schema da resposta (saída estruturada). */
  esquema: object;
  limiteMs: number;
}

export interface RespostaProvedor {
  /** Texto devolvido pelo modelo (JSON, validado depois pelo Gateway). */
  texto: string;
  tokensEntrada?: number;
  tokensSaida?: number;
}
