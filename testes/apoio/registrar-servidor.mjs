// Registra os ganchos de testes/apoio/ganchos-servidor.mjs (usado só por "npm run test:rag").
import { register } from "node:module";

register("./ganchos-servidor.mjs", import.meta.url);
