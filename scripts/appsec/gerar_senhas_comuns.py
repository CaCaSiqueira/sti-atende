# Gera src/lib/senhas-comuns.ts: as 3.000 senhas mais usadas que cabem na política (8 a 64 caracteres), para recusar
# na troca de senha (ASVS 5.0 V6.2.4). Fonte: SecLists, "xato-net-10-million-passwords-100000.txt" (licença MIT),
# mais senhas comuns em português. Uso: python3 scripts/appsec/gerar_senhas_comuns.py <arquivo-baixado.txt>
import pathlib, sys
RAIZ = pathlib.Path(__file__).resolve().parents[2]
PT = ["senha123", "senha1234", "senha12345", "12345678", "123456789", "mudar123", "mudar@123", "brasil123", "brasil2026",
      "trocar123", "acesso123", "admin123", "administrador", "usuario123", "teste123", "qwerty123", "deusefiel", "jesus123",
      "flamengo", "corinthians", "palmeiras", "saopaulo", "cuiaba123", "matogrosso", "semamt123", "sema2026", "sti2026"]
def main():
    origem = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8", errors="ignore").splitlines()
    vistas, lista = set(), []
    for s in PT + origem:
        s = s.strip().lower()
        if 8 <= len(s) <= 64 and s.isascii() and s.isprintable() and s not in vistas:
            vistas.add(s); lista.append(s)
        if len(lista) >= 3000: break
    corpo = "\\n".join(x.replace("\\\\", "\\\\\\\\").replace("`", "\\\\`").replace("${", "\\\\${") for x in lista)
    saida = RAIZ / "src/lib/senhas-comuns.ts"
    saida.write_text(
        "// GERADO por scripts/appsec/gerar_senhas_comuns.py: não edite à mão.\n"
        "// As 3.000 senhas mais usadas que cabem na política (8 a 64 caracteres), em minúsculas (ASVS 5.0 V6.2.4).\n"
        "// Fonte: SecLists (Daniel Miessler e colaboradores, licença MIT), lista xato-net 100 mil, mais senhas comuns em português.\n"
        f"const LISTA = `{corpo}`;\n\n"
        "let conjunto: Set<string> | null = null;\n"
        "/** A senha (sem diferenciar maiúsculas) está entre as mais usadas? */\n"
        "export function senhaComum(senha: string): boolean {\n"
        "  conjunto ??= new Set(LISTA.split(\"\\n\"));\n"
        "  return conjunto.has(senha.toLowerCase());\n"
        "}\n\n"
        f"export const TOTAL_SENHAS_COMUNS = {len(lista)};\n", encoding="utf-8")
    print("gerado:", saida.relative_to(RAIZ), len(lista), "senhas")
main()
