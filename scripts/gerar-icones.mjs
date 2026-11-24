// Gera os ícones do app instalável (PWA) a partir da folha da marca.
// Uso: node scripts/gerar-icones.mjs
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const FUNDO = "#1a202c"; // brand-dark
const FOLHA = "#4ade80"; // green-400, como na barra lateral

// Folha do lucide (24x24), traço arredondado.
const folha = `
  <path d="M11 20a10 10 0 0010-10 25.9 25.9 0 00-1.04-7.281 1 1 0 00-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0011 20"/>
  <path d="M2 21a5 5 0 012.911-4.544C7.613 15.212 8.351 15.24 11 13"/>`;

/** escala = fração do ícone ocupada pela folha; raio = canto arredondado (0 = quadrado inteiro). */
function svg({ escala, raio }) {
  const lado = 512;
  const tam = lado * escala;
  const desloc = (lado - tam) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}">
  <rect width="${lado}" height="${lado}" rx="${lado * raio}" fill="${FUNDO}"/>
  <g transform="translate(${desloc} ${desloc}) scale(${tam / 24})" fill="none" stroke="${FOLHA}"
     stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${folha}</g>
</svg>`;
}

const saidas = [
  // "any": cantos arredondados, folha grande.
  { arquivo: "public/icones/icone-192.png", tamanho: 192, escala: 0.62, raio: 0.22 },
  { arquivo: "public/icones/icone-512.png", tamanho: 512, escala: 0.62, raio: 0.22 },
  // "maskable": fundo inteiro, folha dentro da zona segura (círculo de 80%).
  { arquivo: "public/icones/icone-maskable-512.png", tamanho: 512, escala: 0.5, raio: 0 },
  // iPhone/iPad: o sistema arredonda os cantos sozinho.
  { arquivo: "src/app/apple-icon.png", tamanho: 180, escala: 0.6, raio: 0 },
];

await mkdir("public/icones", { recursive: true });
for (const s of saidas) {
  await sharp(Buffer.from(svg(s))).resize(s.tamanho, s.tamanho).png().toFile(s.arquivo);
  console.log(`ok  ${s.arquivo} (${s.tamanho}px)`);
}
