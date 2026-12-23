# Poda

**Tu IA deja de releer toda la charla en cada paso. Corta lo viejo sin gastar tokens y lo encuentra cuando hace falta.**

*[English below](#english)*

## El problema

Cada vez que la IA da un paso, vuelve a leer la charla completa. En 98 charlas reales, eso fue el **60 % del gasto**.
Cuando la charla ya no entra, la IA la resume: tarda, gasta tokens y pierde datos.

## Qué hace Poda

1. **Corta en el momento justo**, cuando dejar de releer lo viejo paga el corte en pocos pasos. No usa IA: tarda menos de medio segundo y no gasta tokens.
2. **Deja a mano lo que más se usa:** todo lo que pediste, textual; lo último que se hizo; las skills en uso, el plan y lo que quedó programado o corriendo; y las rutas, montos, códigos y nombres más usados.
3. **Achica lo que se relee en cada paso:** pliega los conectores que no usás y la memoria larga, y los abre cuando hacen falta.
4. **No pierde el resto:** queda en tu disco, donde ya estaba. La IA lo busca con `recordar`, que devuelve el texto original. Si algo no está, contesta «no lo encontré» en vez de inventar.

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
| **Cupo del plan mensual** que gastan 99 charlas reales de Claude Code (simulado) | 100 % | **82 %** |
| Las mismas charlas, a precio de API (simulado) | 100 % | **75 %** |
| Si además hay conectores sin uso y memoria larga para plegar: cupo · API | 100 % | **78 % · 70 %** |
| Si además achicás el arranque a la mitad (ver abajo): cupo · API | 100 % | **68 % · 58 %** |
| De lo que hizo falta después de compactar, cuánto quedó a la vista (42 cortes reales; a Claude Code le contamos también los archivos y skills que repone) | 43 % | **79 %** |
| Lo mismo en Antigravity (24 cortes reales, contando sólo el texto del resumen; ahí Poda se le suma) | 12 % | **85 %** |
| Tiempo de cada corte en Claude Code (con Haiku 5.5) | 8 s | **0,3 s** |

Gastar 82 en lugar de 100 es hacer un 22 % más de trabajo con el mismo plan. Con el arranque a la mitad, casi un 50 % más.

**Prueba en vivo** en Claude Code: 40 charlas con Haiku 5.5, con las reglas escritas antes de empezar. Es de la versión 0.5.

| | Sin Poda | Con Poda |
|---|---|---|
| Datos viejos que encontró, en planillas | 30 de 120 | **120 de 120** |
| Datos viejos que encontró, en informes | 120 de 120 | 119 de 120 |
| Decisiones que recordó | 16 de 20 | **20 de 20** |
| Datos inventados | 0 | 0 |
| Costo (son charlas cortas) | 100 % | **91 %** |

Con la versión 0.7 repetimos seis charlas: 72 de 72 datos, 6 de 6 decisiones y nada inventado.
Sin Poda la IA no inventó: dijo que no lo sabía. El problema es que el dato se perdió.
Con Sonnet 5.6 hicimos seis charlas: encontró 36 de 36 con Poda y 10 de 36 sin Poda, y costó 7 % menos.
Un límite que vimos: en 2 de 81 charlas con Haiku la IA leyó siete archivos juntos, pasó los 100 mil tokens (donde Haiku cobra cinco veces más) y esa charla costó el triple. Contándolas, el costo de todas las tandas da 96 %.

En Codex y Antigravity hicimos pocas pruebas en vivo, de 8 preguntas cada una. Con la versión 0.5, 8 de 8; sin Poda, 0 de 8. En Codex, dos versiones anteriores habían dado 6 y 7 de 8.

## Lo que tenés que saber

- **En charlas cortas no hace nada.** Empieza a servir arriba de los 60 mil tokens. El ahorro sale de las charlas largas.
- **El ahorro es una simulación** con las charlas de una sola persona, contra el ajuste de fábrica actual. A precio de API, ahorró en 78 de las 99 charlas, en 19 dio igual y en 2 salió algo más caro (la peor, 5 %). El tuyo puede ser otro: mirá `/poda`.
- **La cuenta del cupo es más débil que la de la API.** Anthropic no publica cuánto descuenta cada cosa. Lo medimos un solo día, en una sola cuenta Pro, mirando cuánto se movía el porcentaje. Ahí releer pesa menos que en la API, y por eso se ahorra menos.
- **En Codex y Antigravity no se puede reemplazar el resumen**, sólo sumarle lo que pierde. Ahí Poda mejora la memoria; el ahorro aparece si compactás antes. En Codex, con `model_auto_compact_token_limit` en `~/.codex/config.toml`. En Antigravity, con `/compact` al terminar cada tarea.
- **No toca los pesos del modelo ni lo hace más inteligente.** Le ordena lo que lee.

## Otro ahorro grande: achicá el arranque

Las instrucciones, la memoria, los conectores y las skills se releen en **cada** paso. Escribí `/poda` para ver cuánto ocupan y qué podés apagar.
Cuanto más chico es el arranque, más ahorra Poda (misma simulación). El primer número es si no tenés nada para plegar; el segundo, si se pliega un 15 % del arranque:

| Tu arranque | Ahorro de cupo | Ahorro a precio de API |
|---|---|---|
| 14 mil tokens | 30 % | 41 a 42 % |
| 29 mil | 27 a 29 % | 37 a 39 % |
| 57 mil (el de las charlas que medimos) | 18 a 22 % | 25 a 30 % |
| 115 mil | 9 a 15 % | 12 a 19 % |

En Claude Code, Poda ya hace una parte sola:

- **Conectores que no usaste en 30 días:** quedan en un renglón, y sus instrucciones llegan enteras la primera vez que los usás. En una instalación real, de 31,5 a 28,5 mil tokens de arranque. El primer día no pliega nada: primero mira tus charlas guardadas, sin sacar nada de tu computadora.
- **Índice de memoria largo:** entra como lista de temas, y la IA abre la nota cuando la necesita. Las reglas quedan enteras y `CLAUDE.md` no se toca. En una memoria real, de 12,8 a 7,3 mil tokens.
- **Listas de herramientas, agentes y skills:** pasan a la parte fija del pedido, que el corte no vuelve a escribir. En esa instalación, tras cada corte se escriben 8,4 mil tokens en lugar de 18,9 mil.

Con todo eso la IA eligió la skill o el conector correcto 28 de 36 veces; antes, 29 de 36. Las descripciones de las skills quedan enteras: probamos acortarlas y dejaba de elegirlas.

Lo que podés hacer vos:

- Apagá los conectores que no usás, en `/mcp`.
- Apagá las skills que no usás, en `/skills`, que muestra cuánto ocupa cada una. Para sacar de una vez las que vienen de claude.ai, poné `"syncClaudeAiSkills": false` en `~/.claude/settings.json`.
- Dejá la memoria y `CLAUDE.md` cortos: una línea por tema y el detalle en otro archivo.

## Privacidad

Poda no usa internet, no llama a ninguna IA y no copia tu charla. Lee el archivo que tu programa ya guarda en tu disco. No tiene dependencias.
Lo único que anota, en tu computadora, son los nombres de tus conectores y herramientas con la fecha en que los usaste, y las listas de herramientas, agentes y skills de las últimas 12 carpetas.

Lo que la IA leyó de una web o de un archivo puede traer órdenes escondidas. Cuando Poda lo vuelve a mostrar, lo rotula como material leído y no como órdenes. Baja el riesgo, no lo elimina.

Al instalarla, Claude Code avisa que «un gancho puede aprobar o reescribir cada llamada», porque no pudo analizar el código. Poda no aprueba, bloquea ni cambia ninguna llamada. Atiende la suya, `recordar`, y mira cuándo usás un conector plegado para entregarle a la IA sus instrucciones. Se puede comprobar en [`hooks/register.ts`](hooks/register.ts).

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

- Monthly plan quota: **18% less** used, about 22% more work on the same plan. At API prices: **25% less**. Simulated on 99 real Claude Code conversations from one person, against today's default settings. With unused connectors and a long memory to fold: 22% and 30%. If you also halve the startup context: 32% and 42%.
- The quota figure is the weaker one: Anthropic does not publish how each token counts, so we measured it on one day, on one Pro account.
- The smaller your startup context, the more Poda saves (quota / API, nothing to fold): 30% / 41% at 14k tokens, 27% / 37% at 29k, 18% / 25% at 57k, 9% / 12% at 115k.
- Facts needed later that were still in view after compaction: 79% against 43% in Claude Code (42 real compactions, also counting the files and skills it re-attaches), and 85% against 12% in Antigravity (24 real compactions, counting the summary text only).
- Live test of version 0.5, 40 Claude Code sessions with Haiku 5.5: 120 of 120 old facts found in dense tables against 30 of 120; 119 of 120 against 120 of 120 in prose reports; nothing invented on either side; 9% lower cost even in short sessions. With Sonnet 5.6 (6 sessions): 36 of 36 against 10 of 36. Version 0.7, 6 sessions with Haiku: 72 of 72.
- Each cut takes 0.3 s instead of 8 s.

**Good to know**

- It does nothing in short conversations (under 60k tokens).
- In Claude Code, connectors you have not used in 30 days are folded into one line (31.5k to 28.5k startup tokens on one real setup); their full instructions arrive the first time you use them. A long memory index is loaded as a topic list, with rules kept whole (12.8k to 7.3k tokens). Tool, agent and skill lists move to the fixed part of the request, so a cut rewrites 8.4k tokens instead of 18.9k. The model picked the right skill or connector 28 of 36 times, against 29 of 36 before.
- In Codex and Antigravity a plugin cannot replace the summary, so Poda adds what the summary loses. There it improves recall; savings come from compacting earlier.
- No network, no AI calls, no copies of your conversation, no dependencies. It stores, on your computer only, the names of your connectors and tools with the date you last used them, and the tool, agent and skill lists of the last 12 folders.
- Text the AI read from the web or from files is labelled as material, not as orders, when Poda shows it again. This lowers the risk of hidden instructions; it does not remove it.
- On install, Claude Code warns that a hook “may approve or rewrite every tool call” because it could not analyze the code. Poda never approves, blocks or changes a call: it answers its own tool, `recordar`, and notices when you use a folded connector so it can hand the AI its instructions (see [`hooks/register.ts`](hooks/register.ts)).
- `/poda` shows the numbers for the current conversation and what weighs most in your startup context; `/poda off` turns it off.

MIT license.
