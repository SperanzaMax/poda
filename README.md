# Poda

**Tu IA deja de releer toda la charla en cada paso. Corta lo viejo sin gastar tokens y lo encuentra cuando hace falta.**

*[English below](#english)*

## El problema

Cada vez que la IA da un paso, vuelve a leer la charla completa. En 98 charlas reales, eso fue el **60 % del gasto**.
Cuando la charla ya no entra, la IA la resume: tarda, gasta tokens y pierde datos.

## Qué hace Poda

1. **Corta en el momento justo**, cuando dejar de releer lo viejo paga el corte en pocos pasos. No usa IA: tarda menos de medio segundo y no gasta tokens.
2. **Deja a mano lo que más se usa:** todo lo que pediste, textual; lo último que se hizo; las skills en uso, el plan y lo que quedó programado o corriendo; y las rutas, montos, códigos y nombres más usados.
3. **No pierde el resto:** queda en tu disco, donde ya estaba. La IA lo busca con `recordar`, que devuelve el texto original. Si algo no está, contesta «no lo encontré» en vez de inventar.

## Instalar

**Claude Code** (versión 2.1.287 o más nueva; probado en la terminal):

```
claude plugin install poda --marketplace SperanzaMax/poda
```

**Codex** (ChatGPT). Después abrí Codex, escribí `/hooks` y aprobá el de Poda:

```
codex plugin marketplace add SperanzaMax/poda
codex plugin add poda@poda
```

**Antigravity** (Gemini):

```
agy plugin install https://github.com/SperanzaMax/poda
```

No hay nada que configurar. En Claude Code, `/poda` te muestra cuánto gastó la charla, cuánto se ahorró y qué es lo que más pesa en tu arranque.

## Qué medimos

| | Sin Poda | Con Poda |
|---|---|---|
| **Gasto total** en 98 charlas reales de Claude Code (simulado) | 100 % | **78 %** |
| Lo mismo, si además achicás el arranque a la mitad (ver abajo) | 100 % | **61 %** |
| De lo que hizo falta después de compactar, cuánto quedó a la vista (42 cortes reales; a Claude Code le contamos también los archivos y skills que repone) | 43 % | **79 %** |
| Lo mismo en Antigravity (24 cortes reales, contando sólo el texto del resumen; ahí Poda se le suma) | 12 % | **85 %** |
| Tiempo de cada corte en Claude Code (con Haiku 5.5) | 8 s | **0,3 s** |

**Prueba en vivo** en Claude Code: 40 charlas con Haiku 5.5, con las reglas escritas antes de empezar.

| | Sin Poda | Con Poda |
|---|---|---|
| Datos viejos que encontró, en planillas | 30 de 120 | **120 de 120** |
| Datos viejos que encontró, en informes | 120 de 120 | 119 de 120 |
| Decisiones que recordó | 16 de 20 | **20 de 20** |
| Datos inventados | 0 | 0 |
| Costo (son charlas cortas) | 100 % | **91 %** |

Sin Poda la IA no inventó: dijo que no lo sabía. El problema es que el dato se perdió.
Con Sonnet 5.6 hicimos seis charlas: encontró 36 de 36 con Poda y 10 de 36 sin Poda, y costó 7 % menos.
Un límite que vimos: en 2 de 81 charlas con Haiku la IA leyó siete archivos juntos, pasó los 100 mil tokens (donde Haiku cobra cinco veces más) y esa charla costó el triple. Contándolas, el costo de todas las tandas da 96 %.

En Codex y Antigravity hicimos pocas pruebas en vivo, de 8 preguntas cada una. Con esta versión, 8 de 8; sin Poda, 0 de 8. En Codex, dos versiones anteriores habían dado 6 y 7 de 8.

## Lo que tenés que saber

- **En charlas cortas no hace nada.** Empieza a servir arriba de los 60 mil tokens. El ahorro sale de las charlas largas.
- **El 22 % es una simulación** con las charlas de una sola persona, a precio de API y contra el ajuste de fábrica actual. En 73 de las 98 charlas ahorró, en 19 dio igual y en 6 salió algo más caro. El tuyo puede ser otro: mirá `/poda`.
- **En Codex y Antigravity no se puede reemplazar el resumen**, sólo sumarle lo que pierde. Ahí Poda mejora la memoria; el ahorro aparece si compactás antes. En Codex, con `model_auto_compact_token_limit` en `~/.codex/config.toml`. En Antigravity, con `/compact` al terminar cada tarea.
- **No toca los pesos del modelo ni lo hace más inteligente.** Le ordena lo que lee.

## Otro ahorro grande: achicá el arranque

Las instrucciones, la memoria, los conectores y las skills se releen en **cada** paso. Escribí `/poda` para ver cuánto ocupan y qué podés apagar.
Cuanto más chico es el arranque, más ahorra Poda (misma simulación, con las 98 charlas):

| Tu arranque | Poda ahorra |
|---|---|
| 14 mil tokens | 40 % |
| 29 mil | 34 % |
| 57 mil (el de las charlas que medimos) | 22 % |
| 115 mil | 11 % |

Y achicarlo ahorra por sí solo: pasar de 57 a 29 mil, sumado a Poda, da 39 %.

- Apagá los conectores que no usás, en `/mcp`.
- Apagá las skills que no usás, en `/skills`, que muestra cuánto ocupa cada una. Para sacar de una vez las que vienen de claude.ai, poné `"syncClaudeAiSkills": false` en `~/.claude/settings.json`.
- Dejá la memoria y `CLAUDE.md` cortos: una línea por tema y el detalle en otro archivo.

## Privacidad

Poda no usa internet, no llama a ninguna IA y no copia tu charla. Lee el archivo que tu programa ya guarda en tu disco. No tiene dependencias.

Al instalarla, Claude Code avisa que «un gancho puede aprobar o reescribir cada llamada», porque no pudo analizar el código. Poda no lo hace: la única herramienta que atiende es la suya, `recordar`. Se puede comprobar en [`hooks/register.ts`](hooks/register.ts).

## Opciones en Claude Code

- `/poda` muestra las cuentas · `/poda ya` corta ahora · `/poda no` la apaga en esta charla · `/poda si` la prende.
- `/compact` con indicaciones sigue usando el resumen de Claude Code.
- En los pedidos muy largos corta aunque no hayan terminado. La ventana sale de tu arranque: el doble más 73 mil tokens (de fábrica son 400 mil). Con Haiku 5.5 trata de no pasar los 100 mil, porque arriba de ese número cobra cinco veces más. Si ya elegiste otra con `/autocompact`, se respeta.
- Apenas corta, `/poda` puede mostrar «más caro»: el corte se paga en los pasos siguientes.
- Si algo falla, compacta Claude Code como siempre.

## Pruebas

```
claude plugin test .
node --test pruebas/cli.test.mjs
```

La prueba en vivo, sus reglas escritas de antemano y todos los resultados, también los que salieron mal, están en [`pruebas/viva`](pruebas/viva/PREREGISTRO.md).

---

<a id="english"></a>

# Poda (English)

*“Poda” is Spanish for pruning.*

**Your AI stops re-reading the whole conversation at every step. Old context is cut for free and found again when needed.**

Every step re-reads the entire conversation: 60% of the spend in 98 real Claude Code conversations. When it no longer fits, the AI summarizes it, which is slow, costs tokens and loses facts.

Poda cuts at the moment it pays for itself, without calling any AI. It keeps every request verbatim, the latest work, the skills in use, the plan, scheduled and background work, and the most used paths, amounts, codes and names. Everything else stays in the transcript already on your disk, and the AI looks it up with the `recordar` tool, which returns the original text or says it was not found.

**Install**

```
claude plugin install poda --marketplace SperanzaMax/poda          # Claude Code 2.1.287+

codex plugin marketplace add SperanzaMax/poda                      # Codex, then approve it with /hooks
codex plugin add poda@poda

agy plugin install https://github.com/SperanzaMax/poda             # Antigravity
```

**Measured**

- Total spend: **22% lower** (simulated on 98 real Claude Code conversations from one person, at API prices, against today's default settings), 39% lower if you also halve the startup context. The smaller your startup context, the more Poda saves: 40% at 14k tokens, 34% at 29k, 22% at 57k, 11% at 115k.
- Facts needed later that were still in view after compaction: 79% against 43% in Claude Code (42 real compactions, also counting the files and skills it re-attaches), and 85% against 12% in Antigravity (24 real compactions, counting the summary text only).
- Live test, 40 Claude Code sessions with Haiku 5.5: 120 of 120 old facts found in dense tables against 30 of 120; 119 of 120 against 120 of 120 in prose reports; nothing invented on either side; 9% lower cost even in short sessions. With Sonnet 5.6 (6 sessions): 36 of 36 against 10 of 36.
- Each cut takes 0.3 s instead of 8 s.

**Good to know**

- It does nothing in short conversations (under 60k tokens).
- In Codex and Antigravity a plugin cannot replace the summary, so Poda adds what the summary loses. There it improves recall; savings come from compacting earlier.
- No network, no AI calls, no copies of your conversation, no dependencies.
- On install, Claude Code warns that a hook “may approve or rewrite every tool call” because it could not analyze the code. Poda does not: the only tool it answers is its own, `recordar` (see [`hooks/register.ts`](hooks/register.ts)).
- `/poda` shows the numbers for the current conversation and what weighs most in your startup context; `/poda off` turns it off.

MIT license.
