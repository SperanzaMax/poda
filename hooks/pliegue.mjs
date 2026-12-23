// Pliegue del arranque: lo que la persona no usa hace tiempo queda en una línea y se despliega al primer uso.
// No se saca nada: las herramientas se cargan con ToolSearch y las instrucciones se entregan enteras en ese momento.
// Las descripciones de las skills NO se tocan: acortarlas ahorraba 3.000 tokens más, pero la IA dejaba de elegirlas (10 de 16 contra 15 de 16).

const DIA = 86400e3
const VIDA = 30 * DIA // lo usado en los últimos 30 días queda entero
export const norma = (s) => s.replace(/[^\w-]/g, '_')
/** Herramientas propias de Claude Code que pocos usan y ocupan mucho: pueden esperar en el buscador. */
const NATIVAS = new Set(['ListAgents', 'ReportFindings', 'ScheduleWakeup', 'NotebookEdit'])

/** Conectores y herramientas usados en un pedazo de charla guardada: `m:claude_ai_Gmail`, `h:ToolSearch`. */
export function usosDeJsonl(texto, U = new Set()) {
  for (const m of texto.matchAll(/"type":"tool_use","id":"[^"]*","name":"([^"]+)"/g)) U.add(m[1].startsWith('mcp__') ? `m:${m[1].split('__')[1]}` : `h:${m[1]}`)
  return U
}

/** Lo que sigue en uso, según la fecha en que se usó por última vez. */
export const enUso = (uso, ahora) => new Set(Object.entries(uso ?? {}).filter(([, t]) => ahora - t < VIDA).map(([k]) => k))

/** Lista de herramientas en espera: las de un conector sin uso quedan en un renglón. */
export function plegarHerramientas(texto, U) {
  const L = texto.split('\n')
  const N = new Map()
  const de = (l) => /^mcp__([\w-]+?)__[\w-]+(?::|$)/.exec(l)?.[1]
  for (const l of L) { const s = de(l); if (s && s !== 'poda' && !U.has(`m:${s}`)) N.set(s, (N.get(s) ?? 0) + 1) }
  const ult = new Map(L.map((l, i) => [de(l), i])) // el renglón va en la última mención: la lista general, no la de recién conectadas
  return L.flatMap((l, i) => {
    const s = de(l)
    if (!s || !((N.get(s) ?? 0) > 2)) return [l]
    if (ult.get(s) !== i) return []
    return [`mcp__${s}__* (${N.get(s)} tools; find them with ToolSearch query "+${s.replace(/^claude_ai_|^plugin_/, '').split(/[_-]/)[0].toLowerCase()} <what you need>")`]
  }).join('\n').replace(/^The following tools just became available[^\n]*:\n\s*(?=\n|$)/gm, '').trim()
}

/** Instrucciones de cada conector: las de los que no se usan se guardan y se entregan cuando se usa. */
export function plegarConectores(texto, U, conocidos, guardados = new Map()) {
  const P = texto.split(/\n(?=## )/)
  const B = []
  for (const p of P) { // un subtítulo dentro de las instrucciones sigue siendo del mismo conector
    const s = norma(/^## (.+)/.exec(p)?.[1].trim() ?? '')
    if (conocidos.has(s) || !B.length) B.push({ s: conocidos.has(s) ? s : '', x: p })
    else B.at(-1).x += `\n${p}`
  }
  return B.map(({ s, x }) => {
    if (!s || U.has(`m:${s}`) || x.length < 400) return x
    guardados.set(s, x.trim())
    return `${x.slice(0, x.indexOf('\n'))}\n(Its instructions arrive the first time you load or call one of its tools.)\n`
  }).join('\n')
}

/** ¿Puede esperar en el buscador de herramientas? Sólo si ese buscador se usa en esta instalación. */
export const espera = (tool, U) => U.has('h:ToolSearch') && (tool.startsWith('mcp__') ? !tool.startsWith('mcp__poda__') && !U.has(`m:${tool.split('__')[1]}`) : NATIVAS.has(tool) && !U.has(`h:${tool}`))

// ── Índice de memoria: queda la lista de temas; el detalle se lee en la nota cuando hace falta ──
const PROHIBE = /(^|[^\p{L}])(NO|NUNCA|[Nn]unca|[Jj]amás|NEVER|[Nn]ever|[Dd]on't|[Dd]o not|DO NOT|[Mm]ust|no (?:tocar|usar|insistir|mandar|enviar|publicar|borrar|recordar)|sin OK)(?=[^\p{L}]|$)|⛔|⚠/u
const ENLACE = /\[((?:[^[\]]|\[\[?[^\]]*\]\]?)+)\]\(([^)\s]+)\)/g
const LARGA = 160 // una línea más corta que esto no se toca
const TITULO = 90

/** Corta en una pausa natural; si no hay, entre palabras. */
function titulo(s) {
  s = s.trim()
  if (s.length <= TITULO) return s
  const c = s.slice(0, TITULO)
  const p = Math.max(...[': ', '; ', '. ', ' — ', ' (', ', '].map((x) => c.lastIndexOf(x)))
  return `${(p > 45 ? c.slice(0, p) : c.replace(/\s\S*$/, '')).replace(/[\s,;:(+·—]+$/, '')}…`
}

/** Notas que menciona el índice en líneas largas: hay que mirar su tipo antes de acortar. */
export const notasDe = (texto) => [...new Set(texto.split('\n').filter((l) => l.length > LARGA && /^\s*[-*] /.test(l)).flatMap((l) => [...l.matchAll(ENLACE)].map((m) => m[2])))]

/** ¿La nota guarda una regla o algo de la persona? Esas líneas quedan enteras: nadie busca una regla que no sabe que existe. */
export const esRegla = (cabeza) => !/^\s*type:\s*["']?(project|reference)\b/m.test(cabeza)

/** Índice con una línea por tema. `reglas`: notas cuya línea no se acorta. Devuelve el mismo texto si no vale la pena. */
export function plegarMemoria(texto, reglas, idioma = 'en') {
  const sale = texto.split('\n').map((l) => {
    if (l.length <= LARGA || !/^\s*[-*] /.test(l)) return l
    const E = [...l.matchAll(ENLACE)]
    if (!E.length || E.some((m) => reglas.has(m[2]))) return l
    const avisos = l.replace(ENLACE, '$1').replace(/^\s*[-*] /, '').replace(/\*\*/g, '').split(/(?<=[;.])\s+|\s+—\s+|\s+·\s+/).filter((x) => PROHIBE.test(x)).map((x) => x.trim().slice(0, 200))
    const T = E.map((m) => `[${titulo(m[1])}](${m[2]})`).join(' · ')
    const faltan = avisos.filter((a) => !T.includes(a.replace(/[;.]$/, '')))
    const n = `${/^\s*[-*] /.exec(l)[0]}${T}${faltan.length ? ` — ${faltan.join(' ')}` : ''}`
    return n.length < l.length ? n : l
  }).join('\n')
  if (texto.length - sale.length < 1500) return texto
  return `${idioma === 'es'
    ? '(Lista de temas: las líneas que terminan en «…» están resumidas. Antes de contestar o decidir algo sobre un tema, leé su nota; la línea completa está en este mismo archivo.)'
    : '(Topic list: lines ending in "…" are shortened. Before answering or deciding anything about a topic, read its note; the full line is in this same file.)'}\n${sale}`
}

// ── Listas fijas: herramientas, agentes y skills van en la parte del pedido que ningún corte vuelve a escribir ──
// Lo que escribe un conector (instrucciones y descripciones) NO va ahí: es de un tercero y no tiene por qué pesar como las del sistema.
/** Tipo de lista → herramienta que tiene que existir para que la lista tenga sentido. */
export const LISTAS = { deferred_tools_delta: /^ToolSearch$/, agent_listing_delta: /^(Agent|Task)$/, skill_listing: /^Skill$/ }
const NOMBRE = { deferred_tools_delta: 'Deferred tools', agent_listing_delta: 'Agent types', skill_listing: 'Skills' }
const partes = (tipo, t) => t.split(tipo === 'deferred_tools_delta' ? /\n/ : /\n(?=- )/).map((x) => x.trim()).filter(Boolean)
const nombre = (tipo, u) => (tipo === 'deferred_tools_delta' ? /^[^:\s]+/ : /^- (.+?)(?=: |$)/m).exec(u)?.at(-1) ?? u.slice(0, 60)

/** Lo que conviene dejar fijo. De las herramientas, sólo el nombre: su descripción puede ser de un tercero y sigue llegando por la charla. Los avisos de conectores caídos o recién cargados son de cada charla y no van. */
export function paraFijar(tipo, t) {
  if (tipo !== 'deferred_tools_delta') return t.trim()
  const [cab, ...L] = (t.split(/\n\s*\n/).find((p) => /^The following deferred tools are now available/.test(p.trim())) ?? '').trim().split('\n')
  return [cab, ...L.flatMap((l) => (/^mcp__[\w-]+__\* \(\d+ tools; /.test(l) ? [l] : /^([\w-]+)(?::|$)/.exec(l)?.slice(1, 2) ?? []))].join('\n')
}

/** Suma a la lista las herramientas de un conector que terminó de conectarse más tarde. */
export function sumar(lista, t) {
  const ya = new Set(lista.split('\n'))
  const mas = paraFijar('deferred_tools_delta', t).split('\n').slice(1).filter((l) => l && !ya.has(l))
  return lista && mas.length ? `${lista}\n${mas.join('\n')}` : lista
}

/** Texto de la parte fija: sólo las listas que esta charla puede usar. */
export function textoFijo(listas, tools) {
  const L = Object.keys(LISTAS).filter((k) => listas?.[k] && tools.some((n) => LISTAS[k].test(n))).map((k) => listas[k])
  return L.length ? `# Available tools, agents and skills\n\n${L.join('\n\n')}` : ''
}

/** Lo que falta decir en la charla cuando la lista ya está fija: nada, las diferencias o, si cambió mucho, la lista entera. */
export function diferencia(tipo, fija, t) {
  const A = partes(tipo, fija)
  const B = partes(tipo, t)
  const a = new Set(A)
  const b = new Set(B)
  const mas = B.filter((x) => !a.has(x))
  const hay = new Set(B.map((x) => nombre(tipo, x)))
  const de = (n) => /^mcp__(.+?)__/.exec(n)?.[1]
  const quedan = new Set([...hay].map(de))
  const menos = new Set(A.filter((x) => !b.has(x)).map((x) => nombre(tipo, x)).filter((n) => !hay.has(n) && !(n.endsWith('__*') && quedan.has(de(n)))).map((n) => (de(n) && !quedan.has(de(n)) ? `mcp__${de(n)}__*` : n)))
  const que = NOMBRE[tipo]
  if (!mas.length && !menos.size) return tipo === 'deferred_tools_delta' ? `${que}: the list in the system prompt stands.` : ''
  const d = [`${que}: the list in the system prompt stands, with these changes.`, ...(mas.length ? [`Added or updated:\n${mas.join('\n')}`] : []), ...(menos.size ? [`Not available now: ${[...menos].join(', ')}`] : [])].join('\n')
  return d.length < t.length * 0.6 ? d : `This replaces the list of ${que.toLowerCase()} in the system prompt.\n${t}`
}

/** Al cortar: ¿vale la pena volver a escribir la parte fija? Sólo si las listas cambiaron bastante. */
export const cambioMucho = (fijas, vivas) => Object.keys(LISTAS).reduce((n, k) => n + (vivas[k] ? (fijas[k] ? diferencia(k, fijas[k], vivas[k]).length : vivas[k].length) : 0), 0) > 0.2 * Object.values(vivas).join('').length
