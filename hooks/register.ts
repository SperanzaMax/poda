// Poda para Claude Code: corta la charla vieja sin gastar tokens y deja un buscador para lo que quedó afuera.
import type { Register } from 'claude-code'
import type { Fila, Gasto, Idioma, Indice } from './nucleo.mjs'
import { amortiza, anteriores, contexto, cuesta, desdeDonde, filasDeJsonl, filasDeMensajes, fragmentos, gastosDeJsonl, indexar, largo, podar, programadas, repite, responder, sombra, textoVigente, ventana, vigenteDeJsonl, vigenteVacio } from './nucleo.mjs'

const TROZO = 4 * 1024 * 1024
const LETRAS = 3.1 // letras por token, medido en charlas reales
const PASOS = 20 // se poda cuando se paga sola en 20 pasos o menos (elegido con la mitad de las charlas, confirmado con la otra)
const PISO = 60000

const vacio = (ruta = '') => ({ ruta, desde: 0, F: [] as Fila[], V: new Set<string>(), G: new Map<string, Gasto>(), W: vigenteVacio(), I: undefined as Indice | undefined, hasta: -1 })
let A = vacio()
const S = { podas: 0, sacados: 0, buscadas: 0, apagada: false, ultima: '', idioma: 'es' as Idioma, desde: 0, propio: false }
let reloj: { cancel(): void } | undefined

const es = () => S.idioma === 'es'
const mil = (n: number) => (es() ? `${Math.round(n / 1000)} mil` : `${Math.round(n / 1000)}k`)
const bytes = (s: string) => { let n = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); n += c < 128 || c === 0xfffd ? 1 : c < 2048 || (c >= 0xd800 && c < 0xe000) ? 2 : 3 } return n }

/** Lee sólo lo que se agregó a la charla guardada desde la última vez. */
async function alDia($: any) {
  const { transcriptPath } = await $.session.info()
  if (!transcriptPath) return
  if (A.ruta !== transcriptPath) A = vacio(transcriptPath)
  let size = 0
  try { size = (await $.fs.stat(transcriptPath)).size } catch { return }
  while (A.desde < size) {
    const largo = Math.min(TROZO, size - A.desde)
    const trozo: string = await $.fs.read(transcriptPath, { offset: A.desde, length: largo })
    const fin = trozo.lastIndexOf('\n')
    if (fin < 0) { if (largo < TROZO) break; A.desde += largo; continue }
    const t = trozo.slice(0, fin + 1)
    for (const f of filasDeJsonl(t, A.F.at(-1)?.p ?? 0, A.V)) A.F.push(f)
    gastosDeJsonl(t, A.G)
    vigenteDeJsonl(t, A.W)
    A.desde += bytes(t)
  }
}

/** Lo que tiene que seguir a la vista después del corte: plan, skills en uso, ganchos de arranque y órdenes en segundo plano. */
async function vigente($: any) {
  const aj = ((await $.settings.read()) ?? {}) as { hooks?: { SessionStart?: unknown } }
  let plan = ''
  if (A.W.plan) try { plan = await $.fs.read(A.W.plan) } catch { /* no llegó a escribirse, o ya se borró */ }
  return textoVigente(A.W, { idioma: S.idioma, ganchos: aj.hooks?.SessionStart, plan, desde: S.desde })
}

/** Tokens que ocupa el arranque (instrucciones, herramientas, memoria): lo que ninguna poda puede sacar. */
const arranque = () => { const g = A.G.values().next().value; return g ? Math.max(5000, contexto(g) - (A.F[0]?.x.length ?? 0) / LETRAS) : 25000 }

/** Tope para los pedidos largos: de fábrica son 400 mil. Si la persona ya eligió uno, se respeta. */
async function tope($: any) {
  if (S.propio) return
  const base = A.G.size ? arranque() : (await $.session.usage({ breakdown: 'summary' })).context.breakdown?.totalTokens ?? 40000
  const v = S.apagada ? undefined : String(ventana(base, await $.session.model()))
  await $.env.set('CLAUDE_CODE_AUTO_COMPACT_WINDOW', v)
  await $.env.set('PODA_VENTANA', v) // para distinguir la nuestra de una que haya elegido la persona
}

/** Al terminar un turno: ¿conviene podar ahora? Si no, deja un reloj para cuando la caché se venza, que es gratis. */
async function decidir($: any) {
  reloj?.cancel(); reloj = undefined
  if (S.apagada) return
  const u = await $.session.usage()
  const ahora = u.context.tokens ?? 0
  if (ahora < PISO) return
  await alDia($)
  await tope($)
  const base = arranque()
  const modelo = await $.session.model()
  const ttl = u.promptCache?.ttl ?? '1h'
  const pasos = (queda: number) => amortiza({ ahora, queda, comun: base * 0.35, modelo, ttl })
  let queda = base + 6000 // cuenta rápida; la exacta, sólo si está cerca de convenir
  if (pasos(queda) <= PASOS) queda = base + podar(A.F, { idioma: S.idioma, vigente: await vigente($) }).length / LETRAS
  if (pasos(queda) <= PASOS) return cortar($)
  const falta = (u.promptCache?.expiresAt ?? 0) - (await $.clock.now())
  if (falta > 0 && ahora - queda > 5000) reloj = $.clock.after(falta + 2000, () => cortar($))
}

/** Al volver a una charla vieja la caché ya venció: podar antes del primer pedido evita pagar todo de nuevo. */
async function alVolver($: any) {
  await alDia($)
  await tope($)
  const g = [...A.G.values()].at(-1)
  if (S.apagada || !g || contexto(g) < PISO || (await $.clock.now()) - g.t < 3600e3) return
  if (contexto(g) - arranque() - podar(A.F, { idioma: S.idioma, vigente: await vigente($) }).length / LETRAS > 5000) await cortar($)
}

async function cortar($: any) {
  try { await $.session.compact() } catch { /* empezó otro turno, o no hay pantalla: se decide de nuevo en el próximo */ }
}

/** De lo que se relee en cada paso, qué puede apagar la persona y cuánto pesa. */
async function apagable($: any) {
  const b = (await $.session.usage({ breakdown: 'summary' })).context.breakdown
  const de = (L: any[] | undefined, k: string) => L?.find((x) => (x.id ?? x.name) === k)?.tokens ?? 0
  const peso = new Map<string, number>() // por conector: lo cargado, más el renglón de cada herramienta que espera su turno
  for (const h of b?.mcpTools ?? []) peso.set(h.serverName, (peso.get(h.serverName) ?? 0) + (h.isLoaded ? h.tokens : 20))
  const cuales = [...peso].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k]) => k).join(', ')
  const L: [number, string][] = [
    [de(b?.categories, 'mcp_tools') + de(b?.categories, 'mcp_instructions') + de(b?.messageBreakdown?.attachmentsByType, 'deferred_tools_delta'), es() ? `conectores (/mcp; pesan más: ${cuales})` : `connectors (/mcp; heaviest: ${cuales})`],
    [de(b?.categories, 'skills'), 'skills (/skills)'],
    [(b?.memoryFiles ?? []).reduce((a: number, m: any) => a + (m.tokens ?? 0), 0), es() ? 'memoria e instrucciones (/memory)' : 'memory and instructions (/memory)'],
  ]
  return L.filter(([n]) => n >= 1500).sort((x, y) => y[0] - x[0]).map(([n, t]) => `${mil(n)} ${es() ? 'de' : 'from'} ${t}`).join(' · ')
}

async function informe($: any) {
  await alDia($)
  const G = [...A.G.values()]
  if (!G.length) return es() ? 'Todavía no hay nada para contar en esta charla.' : 'Nothing to report in this conversation yet.'
  const real = G.reduce((a, g) => a + cuesta(g), 0)
  const otro = sombra(G)
  const sal = G.reduce((a, g) => a + g.sal, 0)
  const lee = G.reduce((a, g) => a + g.lee, 0)
  const pct = Math.round(100 * (1 - real / otro))
  const sobra = await apagable($)
  return es()
    ? [`Esta charla: ${G.length} pasos, ${mil(lee)} tokens releídos y ${mil(sal)} escritos. Equivale a US$ ${real.toFixed(2)} de API.`, `Con el ajuste de fábrica habría sido US$ ${otro.toFixed(2)} (estimado): ${pct >= 0 ? `${pct} % menos` : `${-pct} % más${S.podas ? ', hasta que la poda se pague en los próximos pasos' : ''}`}.`, `Podas: ${S.podas} (${mil(S.sacados)} tokens sacados sin gastar). Datos viejos buscados: ${S.buscadas}.`, `Ahora hay ${mil(contexto(G.at(-1)!))} tokens; ${mil(arranque())} son del arranque y se releen en cada paso.${sobra ? ` Podés achicarlo si apagás lo que no uses: ${sobra}.` : ''}`, 'Opciones: /poda ya · /poda no · /poda si'].join('\n')
    : [`This conversation: ${G.length} steps, ${mil(lee)} tokens re-read and ${mil(sal)} written. Worth US$ ${real.toFixed(2)} of API.`, `With factory settings it would have been US$ ${otro.toFixed(2)} (estimate): ${pct >= 0 ? `${pct}% less` : `${-pct}% more${S.podas ? ', until the prune pays for itself in the next steps' : ''}`}.`, `Prunes: ${S.podas} (${mil(S.sacados)} tokens removed for free). Old facts looked up: ${S.buscadas}.`, `Context is ${mil(contexto(G.at(-1)!))} tokens; ${mil(arranque())} are startup, re-read on every step.${sobra ? ` You can trim it by turning off what you do not use: ${sobra}.` : ''}`, 'Options: /poda now · /poda off · /poda on'].join('\n')
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    S.desde = await $.clock.now()
    const aj = ((await $.settings.read()) ?? {}) as { language?: string; autoCompactWindow?: number }
    S.idioma = /^(es|espa|spanish|castell)/i.test(aj.language || (await $.env.get('LC_ALL')) || (await $.env.get('LANG')) || '') ? 'es' : 'en'
    const v = await $.env.get('CLAUDE_CODE_AUTO_COMPACT_WINDOW')
    S.propio = !!((v && v !== (await $.env.get('PODA_VENTANA'))) || aj.autoCompactWindow)
    await tope($)
    await $.tool.register({
      name: 'recordar',
      description: es()
        ? 'Busca en TODA esta charla, también en lo que ya no ves porque se podó, y devuelve el texto original. Usala antes de decir que no te acordás, de adivinar un dato o de volver a leer un archivo que ya leíste.'
        : 'Searches this WHOLE conversation, including what you no longer see because it was pruned, and returns the original text. Use it before saying you do not remember, guessing a fact, or re-reading a file you already read.',
      inputSchema: { type: 'object', properties: { pregunta: { type: 'string', description: es() ? 'Palabras concretas de UNA sola cosa: nombre, código, archivo, monto o tema. Para varias, hacé varias búsquedas a la vez.' : 'Concrete words for ONE thing: a name, code, file, amount or topic. For several, run several searches at once.' } }, required: ['pregunta'] },
      isDeferred: false, isReadOnly: true, isConcurrencySafe: true,
    })
    await $.command.register({ name: 'poda', description: es() ? 'Cuánto gastó esta charla y cuánto se ahorró (ya: podar ahora · no: apagar)' : 'What this conversation cost and saved (now: prune · off: disable)' })
    if (e.isInteractive) $.clock.after(800, () => alVolver($))
    return r
  })

  on('tool.call', { tool: 'mcp__poda__recordar' }, async ($, e) => {
    await alDia($)
    const ult = A.F.at(-1)?.p
    if (A.hasta !== A.F.length) { A.I = indexar(fragmentos(A.F.filter((f) => !/__recordar$/.test(f.n ?? '') && !(f.r === 'u' && f.p === ult)))); A.hasta = A.F.length }
    S.buscadas++
    return { result: responder(A.I!, String((e as { pregunta?: unknown }).pregunta ?? ''), { idioma: S.idioma }) }
  }).catch(($, e, next) => next(e))

  on('session.compact', async ($, e, next) => {
    if (e.trigger === 'precompute') return { skip: 'poda' } // evita que se pague un resumen por adelantado
    // Resumen de fábrica: con la poda apagada, en /compact con indicaciones y en los subagentes (su charla se guarda aparte).
    if (S.apagada || e.agentId || (e.trigger === 'manual' && e.instructions)) return next(e)
    await alDia($)
    const M = filasDeMensajes(e.messages)
    const ult = M.at(-1)
    const esta = () => !ult || A.F.slice(-40).some((f) => f.x.slice(0, 200) === ult.x.slice(0, 200))
    if (!esta()) { await $.clock.sleep(300); await alDia($) } // la charla se guarda con un instante de demora
    const F = !A.F.length ? M : esta() ? A.F : [...A.F, { ...ult!, p: A.F.at(-1)!.p + (ult!.r === 'u' ? 1 : 0) }]
    const cierre = e.messages.at(-1)
    const enCurso = e.trigger === 'auto' && !(cierre?.role === 'assistant' && !cierre.toolUses.length)
    // Freno: si a mitad de un pedido se repiten órdenes, este corte lo hace el resumen de fábrica.
    if (!F.length || (enCurso && repite(F) >= 0.5)) return next(e)
    const queda = enCurso ? e.messages.slice(desdeDonde(e.messages)) : [] // lo recién llegado sigue entero
    const nuevo = queda[0]?.role === 'user' && !queda[0].toolResults?.length // el corte cayó justo al llegar un pedido
    const text = podar(anteriores(F, filasDeMensajes(queda)), { idioma: S.idioma, enCurso: enCurso && !nuevo, abajo: true, cola: enCurso ? 6000 : 9000, vigente: await vigente($) })
    const antes = (await $.session.usage()).context.tokens ?? 0
    const desp = arranque() + queda.reduce((a, m) => a + largo(m), text.length) / LETRAS
    S.podas++; S.sacados += Math.max(0, antes - desp)
    S.ultima = es() ? `✂ Charla podada sin gastar tokens${antes ? `: ${mil(antes)} → ${mil(desp)}` : ''}. Lo anterior se puede buscar. /poda para ver las cuentas.` : `✂ Conversation pruned for free${antes ? `: ${mil(antes)} → ${mil(desp)}` : ''}. Everything older stays searchable. /poda for the numbers.`
    return { messages: [{ role: 'user', text, toolUses: [] }, ...programadas(e.messages, e.messages.length - queda.length), ...queda] }
  }).catch(($, e, next) => next(e)) // si algo falla, compacta Claude Code como siempre

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (!e.agentId && e.reason === 'answer') await decidir($)
    return r
  })

  on('ui.render', { component: 'UserMessage' }, ($, e, next) =>
    e.props.text.startsWith('<poda>') && !e.props.isExpanded ? next({ ...e, props: { ...e.props, text: S.ultima || (es() ? '✂ Charla podada.' : '✂ Conversation pruned.') } }) : next(e))

  on('command.run', { command: 'poda' }, async ($, e) => {
    const a = (e.args ?? '').trim().toLowerCase()
    if (/^(no|off)$/.test(a)) { S.apagada = true; reloj?.cancel(); await tope($); return { text: es() ? 'Poda apagada en esta charla.' : 'Poda is off for this conversation.' } }
    if (/^(si|sí|on)$/.test(a)) { S.apagada = false; await tope($); return { text: es() ? 'Poda encendida.' : 'Poda is on.' } }
    if (/^(ya|now)$/.test(a)) { $.clock.after(50, () => cortar($)); return { text: es() ? 'Podando…' : 'Pruning…' } }
    return { text: await informe($) }
  })
}
