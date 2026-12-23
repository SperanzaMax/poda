// Poda para Claude Code: corta la charla vieja sin gastar tokens y deja un buscador para lo que quedó afuera.
import type { Register } from 'claude-code'
import type { Fila, Gasto, Idioma, Indice } from './nucleo.mjs'
import { amortiza, anteriores, contexto, cuesta, desdeDonde, filasDeJsonl, filasDeMensajes, fragmentos, gastosDeJsonl, indexar, largo, podar, programadas, repite, responder, sombra, textoVigente, ventana, vigenteDeJsonl, vigenteVacio } from './nucleo.mjs'
import type { Listas } from './pliegue.mjs'
import { cambioMucho, diferencia, enUso, espera, esRegla, LISTAS, notasDe, paraFijar, plegarConectores, plegarHerramientas, plegarMemoria, sumar, textoFijo, usosDeJsonl } from './pliegue.mjs'

const TROZO = 4 * 1024 * 1024
const LETRAS = 3.1 // letras por token, medido en charlas reales
const PASOS = 20 // se poda cuando se paga sola en 20 pasos o menos (elegido con la mitad de las charlas, confirmado con la otra)
const PISO = 60000

const vacio = (ruta = '') => ({ ruta, desde: 0, F: [] as Fila[], V: new Set<string>(), G: new Map<string, Gasto>(), W: vigenteVacio(), I: undefined as Indice | undefined, hasta: -1 })
let A = vacio()
const S = { podas: 0, sacados: 0, buscadas: 0, apagada: false, ultima: '', idioma: 'es' as Idioma, desde: 0, propio: false, interactiva: false }
// Pliegue del arranque: `U`, lo usado en los últimos 30 días; sin ese dato no se pliega nada.
const Q = { U: undefined as Set<string> | undefined, conocidos: new Set<string>(), textos: new Map<string, string>(), letras: 0 }
// Listas fijas: `fijas`, las que están en la parte del sistema; `vivas`, las de ahora; `faltan`, las que Claude Code todavía tiene que anunciar enteras.
const J = { ruta: undefined as string | undefined, fijas: {} as Listas, vivas: {} as Listas, faltan: new Set<string>(), elegir: true, letras: 0 }
let reloj: { cancel(): void } | undefined
let relojL: { cancel(): void } | undefined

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
  const pasos = (queda: number) => amortiza({ ahora, queda, comun: base * 0.35 + J.letras / LETRAS, modelo, ttl })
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

/** Una vez por día mira en las charlas guardadas qué conectores se usan, de la más vieja a la más nueva. Todo queda en esta computadora. */
async function mirarUso($: any) {
  const ahora = await $.clock.now()
  // `t`: hasta qué fecha se leyó; `dia`: última vez que se llegó al final. Con una lectura a medias no se pliega nada.
  const g = ((await $.store.get('uso')) ?? { t: 0, dia: 0, uso: {} }) as { t: number; dia: number; uso: Record<string, number> }
  if (g.dia) Q.U = enUso(g.uso, ahora)
  if (ahora - (g.dia ?? 0) < 86400e3) return
  $.clock.after(5000, async () => {
    try {
      const { transcriptPath } = await $.session.info()
      const raiz = /^(.*[\\/])[^\\/]+[\\/][^\\/]+$/.exec(transcriptPath ?? '')?.[1]
      if (!raiz) return
      const L: { ruta: string; size: number; t: number }[] = []
      for (const d of await $.fs.list(raiz)) {
        if (d.kind !== 'dir') continue
        for (const f of await $.fs.list(raiz + d.name)) if (f.name.endsWith('.jsonl') && f.mtimeMs > Math.max(g.t, ahora - 30 * 86400e3)) L.push({ ruta: `${raiz}${d.name}/${f.name}`, size: f.size, t: f.mtimeMs })
      }
      for (const f of L.sort((x, y) => x.t - y.t)) {
        const U = new Set<string>()
        for (let o = 0; o < f.size; o += TROZO - 500) usosDeJsonl(await $.fs.read(f.ruta, { offset: o, length: Math.min(TROZO, f.size - o) }), U)
        for (const k of U) g.uso[k] = Math.max(g.uso[k] ?? 0, f.t)
        g.t = f.t
        await $.store.set('uso', g)
      }
      g.dia = ahora
      await $.store.set('uso', g)
    } catch { /* sigue en la próxima charla, desde donde quedó */ }
  })
}

const TEMAS = new Map<string, string>() // mismo índice, mismo texto: así no se rompe la caché
async function temas($: any, f: { path: string; content: string }) {
  const ya = TEMAS.get(f.content)
  if (ya) return ya
  const dir = f.path.replace(/[^\\/]+$/, '')
  const reglas = new Set<string>()
  await Promise.all(notasDe(f.content).map(async (n) => {
    try { if (esRegla(await $.fs.read(dir + n, { offset: 0, length: 1200 }))) reglas.add(n) } catch { reglas.add(n) } // sin la nota, la línea es lo único que hay
  }))
  const x = plegarMemoria(f.content, reglas, S.idioma)
  TEMAS.set(f.content, x)
  return plegado(f.content, x)
}

/** Elige las listas que van en la parte fija: al empezar, las de la última charla en esta carpeta; al cortar, las de ahora si cambiaron bastante. */
async function elegirFijas($: any) {
  await alDia($)
  if (J.ruta !== A.ruta) { // charla nueva o reanudada; la reanudada ya trae sus listas: Claude Code no las repite hasta el próximo corte
    Object.assign(J, { ruta: A.ruta, vivas: {}, elegir: true })
    otroAnuncio(!A.G.size)
  }
  if (!J.elegir) return
  J.elegir = false
  if (S.apagada) return
  if (Object.keys(J.vivas).length) { if (cambioMucho(J.fijas, J.vivas)) J.fijas = { ...J.vivas }; return }
  const g = ((await $.store.get('listas')) ?? {}) as Record<string, { listas: Listas }>
  J.fijas = g[await carpeta($)]?.listas ?? {}
}

/** Después de un corte Claude Code anuncia las listas enteras otra vez, y es el único momento en que cambiar la parte fija no cuesta de más. */
const otroAnuncio = (si = true) => { J.elegir = true; J.faltan = new Set(si ? Object.keys(LISTAS) : []) }

/** Las charlas sin pantalla no siempre esperan a los conectores: su lista se guarda aparte. */
const carpeta = async ($: any) => `${S.interactiva ? '' : '-p '}${await $.session.cwd()}`

async function guardarListas($: any) {
  const g = ((await $.store.get('listas')) ?? {}) as Record<string, { t: number; listas: Listas }>
  const k = await carpeta($)
  if (JSON.stringify(g[k]?.listas) === JSON.stringify(J.vivas)) return
  g[k] = { t: await $.clock.now(), listas: J.vivas }
  await $.store.set('listas', Object.fromEntries(Object.entries(g).sort((x, y) => y[1].t - x[1].t).slice(0, 12)))
}

const plegado = (antes: string, desp: string) => { Q.letras += antes.length - desp.length; return desp }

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
    ? [`Esta charla: ${G.length} pasos, ${mil(lee)} tokens releídos y ${mil(sal)} escritos. Equivale a US$ ${real.toFixed(2)} de API.`, `Con el ajuste de fábrica habría sido US$ ${otro.toFixed(2)} (estimado): ${pct >= 0 ? `${pct} % menos` : `${-pct} % más${S.podas ? ', hasta que la poda se pague en los próximos pasos' : ''}`}.`, `Podas: ${S.podas} (${mil(S.sacados)} tokens sacados sin gastar). Datos viejos buscados: ${S.buscadas}.${Q.letras > 3000 ? ` Arranque plegado: ${mil(Q.letras / LETRAS)} tokens menos.` : ''}`, `Ahora hay ${mil(contexto(G.at(-1)!))} tokens; ${mil(arranque())} son del arranque y se releen en cada paso.${sobra ? ` Podés achicarlo si apagás lo que no uses: ${sobra}.` : ''}`, 'Opciones: /poda ya · /poda no · /poda si'].join('\n')
    : [`This conversation: ${G.length} steps, ${mil(lee)} tokens re-read and ${mil(sal)} written. Worth US$ ${real.toFixed(2)} of API.`, `With factory settings it would have been US$ ${otro.toFixed(2)} (estimate): ${pct >= 0 ? `${pct}% less` : `${-pct}% more${S.podas ? ', until the prune pays for itself in the next steps' : ''}`}.`, `Prunes: ${S.podas} (${mil(S.sacados)} tokens removed for free). Old facts looked up: ${S.buscadas}.${Q.letras > 3000 ? ` Startup folded: ${mil(Q.letras / LETRAS)} tokens less.` : ''}`, `Context is ${mil(contexto(G.at(-1)!))} tokens; ${mil(arranque())} are startup, re-read on every step.${sobra ? ` You can trim it by turning off what you do not use: ${sobra}.` : ''}`, 'Options: /poda now · /poda off · /poda on'].join('\n')
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    S.interactiva = !!e.isInteractive
    const r = await next(e)
    S.desde = await $.clock.now()
    const aj = ((await $.settings.read()) ?? {}) as { language?: string; autoCompactWindow?: number }
    S.idioma = /^(es|espa|spanish|castell)/i.test(aj.language || (await $.env.get('LC_ALL')) || (await $.env.get('LANG')) || '') ? 'es' : 'en'
    const v = await $.env.get('CLAUDE_CODE_AUTO_COMPACT_WINDOW')
    S.propio = !!((v && v !== (await $.env.get('PODA_VENTANA'))) || aj.autoCompactWindow)
    await tope($)
    try { await mirarUso($) } catch { /* sin el registro de uso no se pliega nada */ }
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

  // Índice de memoria largo: entra la lista de temas. Los archivos no se tocan y las reglas quedan enteras.
  on('prompt.context', async ($, e, next) => {
    if (!e.instructionFiles || S.apagada) return next(e)
    const instructionFiles = []
    for (const f of e.instructionFiles) instructionFiles.push(f.kind === 'memory' && f.content.length > 6000 ? { ...f, content: await temas($, f) } : f)
    return next({ ...e, instructionFiles })
  }).catch(($, e, next) => next(e))

  // Las listas largas van en la parte fija: los cortes la releen en vez de escribirla de nuevo.
  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    await elegirFijas($)
    const text = textoFijo(J.fijas, e.tools)
    J.letras = Math.max(J.letras, text.length)
    return text ? { sections: [...r.sections, { id: 'poda:listas', scope: 'session' as const, text }] } : r
  }).catch(($, e, next) => next(e))
  on('prompt.attachment', { type: /^(deferred_tools_delta|agent_listing_delta|skill_listing)$/ }, async ($, e, next) => {
    const tipo = e.type as keyof Listas
    // Lo que no se usa queda en una línea; se manda así desde el principio, de modo que nunca rompe la caché.
    const text = tipo === 'deferred_tools_delta' && Q.U && !S.apagada ? plegado(e.text, plegarHerramientas(e.text, Q.U)) : e.text
    if (e.agentId || !text) return next({ ...e, text })
    const entera = J.faltan.delete(tipo)
    if (entera) J.vivas[tipo] = paraFijar(tipo, text)
    else if (tipo === 'deferred_tools_delta') J.vivas[tipo] = sumar(J.vivas[tipo] ?? '', text)
    relojL?.cancel(); relojL = $.clock.after(1500, () => guardarListas($).catch(() => {}))
    if (!entera || !J.fijas[tipo]) return next({ ...e, text })
    const x = diferencia(tipo, J.fijas[tipo]!, text)
    return x ? next({ ...e, text: x }) : { text: null }
  }).catch(($, e, next) => next(e))
  on('prompt.attachment', { type: 'mcp_instructions_delta' }, async ($, e, next) => {
    if (!Q.U || S.apagada) return next(e)
    for (const t of await $.tool.list()) if (t.name.startsWith('mcp__')) Q.conocidos.add(t.name.split('__')[1]!)
    return next({ ...e, text: plegado(e.text, plegarConectores(e.text, Q.U, Q.conocidos, Q.textos)) })
  }).catch(($, e, next) => next(e))
  on('tool.describe', async ($, e, next) => {
    const r = await next(e)
    return Q.U && !S.apagada && !e.isDeferred && r.isDeferred === undefined && espera(e.tool, Q.U) ? { ...r, isDeferred: true } : r
  }).catch(($, e, next) => next(e))

  // Primer uso de algo plegado: se entregan sus instrucciones y desde el próximo corte vuelve entero.
  on('tool.call', { tool: /^(ToolSearch|mcp__(?!poda__).+)$/ }, async ($, e, next) => {
    const r = await next(e)
    if (!Q.U || r.deny !== undefined) return r
    const x = e as unknown as { tool: string }
    const S2 = x.tool === 'ToolSearch' ? [...Q.textos.keys()].filter((s) => (r.text ?? JSON.stringify(r.result) ?? '').includes(`mcp__${s}__`)) : [x.tool.split('__')[1]!]
    const dar = S2.flatMap((s) => { Q.U!.add(`m:${s}`); const t = Q.textos.get(s); Q.textos.delete(s); return t ? [t] : [] })
    return dar.length ? { ...r, context: [...(r.context ?? []), ...dar] } : r
  })

  on('session.compact', async ($, e, next) => {
    if (e.trigger === 'precompute') return { skip: 'poda' } // evita que se pague un resumen por adelantado
    // Resumen de fábrica: con la poda apagada, en /compact con indicaciones y en los subagentes (su charla se guarda aparte).
    if (e.agentId) return next(e)
    const fabrica = async () => { const r = await next(e); if (!r.skip) otroAnuncio(); return r }
    if (S.apagada || (e.trigger === 'manual' && e.instructions)) return fabrica()
    await alDia($)
    const M = filasDeMensajes(e.messages)
    const ult = M.at(-1)
    const esta = () => !ult || A.F.slice(-40).some((f) => f.x.slice(0, 200) === ult.x.slice(0, 200))
    if (!esta()) { await $.clock.sleep(300); await alDia($) } // la charla se guarda con un instante de demora
    const F = !A.F.length ? M : esta() ? A.F : [...A.F, { ...ult!, p: A.F.at(-1)!.p + (ult!.r === 'u' ? 1 : 0) }]
    const cierre = e.messages.at(-1)
    const enCurso = e.trigger === 'auto' && !(cierre?.role === 'assistant' && !cierre.toolUses.length)
    // Freno: si a mitad de un pedido se repiten órdenes, este corte lo hace el resumen de fábrica.
    if (!F.length || (enCurso && repite(F) >= 0.5)) return fabrica()
    const queda = enCurso ? e.messages.slice(desdeDonde(e.messages)) : [] // lo recién llegado sigue entero
    const nuevo = queda[0]?.role === 'user' && !queda[0].toolResults?.length // el corte cayó justo al llegar un pedido
    const text = podar(anteriores(F, filasDeMensajes(queda)), { idioma: S.idioma, enCurso: enCurso && !nuevo, abajo: true, cola: enCurso ? 6000 : 9000, vigente: await vigente($) })
    const antes = (await $.session.usage()).context.tokens ?? 0
    const desp = arranque() + queda.reduce((a, m) => a + largo(m), text.length) / LETRAS
    otroAnuncio()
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
