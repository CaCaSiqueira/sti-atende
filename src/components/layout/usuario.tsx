"use client";

import { createContext, useContext } from "react";
import type { Usuario } from "@/lib/perfil";

/** undefined = carregando; null = sem login (modo demonstração). */
export type EstadoUsuario = Usuario | null | undefined;

/** Quem está logado, carregado uma vez pelo AppShell e compartilhado com as telas (ex.: sugestões do chat). */
export const UsuarioContexto = createContext<EstadoUsuario>(undefined);

export const useUsuario = () => useContext(UsuarioContexto);
