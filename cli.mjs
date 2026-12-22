#!/usr/bin/env node
// Poda para Codex (ChatGPT) y Antigravity (Gemini). Ahí un complemento no puede reemplazar el resumen, así que se suma a él:
// apenas la IA compacta, le devuelve los pedidos textuales, los pasos hechos, los datos más usados y un buscador de la charla entera.
// Sin red, sin IA, sin dependencias.
import fs from 'node:fs'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { fragmentos, indexar, podar, responder } from './hooks/nucleo.mjs'

const YO = fileURLToPath(import.meta.url)
const idioma = /^es/i.test(process.env.LC_ALL || process.env.LANG || '') ? 'es' : 'en'
const [modo, ...resto] = process.argv.slice(2)
const partes = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => b?.text ?? b?.functionResponse?.response?.output ?? '').join('\n') : c == null ? '' : JSON.stringify(c))
const propia = (x) => x.includes('cli.mjs') && /\b(recordar|recall)\b/.test(x) // búsquedas de la propia poda: no son parte de la charla
const corto = (x) => (x.length > 60000 ? `${x.slice(0, 40000)}\n…\n${x.slice(-20000)}` : x)

/** Charla guardada por Codex (rollout-*.jsonl). */
export function filasDeCodex(texto) {
  const F = []
  const N = new Map()
  let p = 0
  for (const l of texto.split('\n')) {
    if (!l.includes('"response_item"')) continue
    let r
    try { r = JSON.parse(l) } catch { continue }
    const q = r.payload ?? {}
    const t = r.timestamp
    if (q.type === 'message' && q.role === 'user') {
      for (const b of q.content ?? []) if (b.text && !/^\s*(<|# AGENTS\.md)/.test(b.text)) F.push({ r: 'u', x: b.text, p: ++p, t })
    } else if (q.type === 'message' && q.role === 'assistant') F.push({ r: 'a', x: partes(q.content), p, t })
    else if (/_call$/.test(q.type ?? '')) {
      const n = q.name ?? q.type
      const x = partes(q.arguments ?? q.input ?? q.action)
      N.set(q.call_id, propia(x) ? null : n)
      if (!propia(x)) F.push({ r: 'o', n, x: corto(x), p, t })
    } else if (/_call_output$/.test(q.type ?? '') && N.get(q.call_id) !== null) F.push({ r: 's', n: N.get(q.call_id), x: corto(partes(q.output?.content ?? q.output)), p, t })
  }
  return F
}

/** Charla guardada por Google Antigravity (transcript.jsonl): cada renglón es un paso. */
export function filasDeAntigravity(texto) {
  const F = []
  let cola = [] // órdenes que todavía no tuvieron su resultado
  let p = 0
  for (const l of texto.split('\n')) {
    let r
    try { r = JSON.parse(l) } catch { continue }
    const t = r.created_at
    const x = typeof r.content === 'string' ? r.content.replace(/^(?:(?:Created|Completed) At: .*\n)+/, '').replace(/^[ \t]+/gm, (e) => e.replace(/\t+/g, '')) : ''
    if (r.type === 'USER_INPUT') {
      const q = (/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/.exec(x)?.[1] ?? x).trim()
      if (q) F.push({ r: 'u', x: q, p: ++p, t })
      cola = []
    } else if (r.type === 'PLANNER_RESPONSE') {
      if (x.trim()) F.push({ r: 'a', x, p, t })
      for (const c of r.tool_calls ?? []) {
        const { toolAction, toolSummary, ...a } = c.args ?? {}
        const f = { r: 'o', n: c.name, d: String(toolAction ?? toolSummary ?? '').replace(/^"|"$/g, '') || undefined, x: corto(Object.values(a).map((v) => (typeof v === 'string' ? v.replace(/^"|"$/g, '') : JSON.stringify(v))).join(' ')), p, t }
        cola.push(f)
        if (!propia(f.x)) F.push(f)
      }
    } else if (!/^(EPHEMERAL_MESSAGE|CONVERSATION_HISTORY|CHECKPOINT)$/.test(r.type ?? '') && x.trim() && !x.includes('<poda>')) {
      const o = r.type === 'SYSTEM_MESSAGE' ? undefined : cola.shift()
      if (!propia(o?.x ?? '')) F.push({ r: 's', n: o?.n ?? String(r.type ?? '').toLowerCase(), d: o?.d, x: corto(x), p, t, e: r.type === 'ERROR_MESSAGE' || undefined })
    }
  }
  return F
}

// Antigravity guarda dos registros: uno con las salidas recortadas y otro completo
const entera = (ruta) => { const c = ruta.replace(/transcript\.jsonl$/, 'transcript_full.jsonl'); return fs.existsSync(c) ? c : ruta }
const filas = (ruta) => { const t = fs.readFileSync(entera(ruta), 'utf8'); return t.includes('"response_item"') ? filasDeCodex(t) : filasDeAntigravity(t) }
const traspaso = (ruta) => podar(filas(ruta), { idioma, enCurso: true, respuestas: 3000, cola: 0, datos: 8000, suma: true, buscador: `node "${YO}" ${idioma === 'es' ? 'recordar' : 'recall'} "${ruta}" "…"` })
if (process.argv[1] && fs.realpathSync(process.argv[1]) === YO) {
  try {
    if (modo === 'recordar' || modo === 'recall') {
      const [ruta, ...q] = resto
      const F = filas(ruta)
      const ult = F.at(-1)?.p
      console.log(responder(indexar(fragmentos(F.filter((f) => !(f.r === 'u' && f.p === ult)))), q.join(' '), { idioma: modo === 'recordar' ? 'es' : 'en' }))
    } else if (modo === 'codex') { // SessionStart, sólo cuando la charla se acaba de compactar
      const e = JSON.parse(fs.readFileSync(0, 'utf8'))
      if (e.source === 'compact' && e.transcript_path) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: traspaso(e.transcript_path) } }))
    } else if (modo === 'antigravity') { // PreInvocation, antes de cada llamada: habla una sola vez por compactación
      const ruta = JSON.parse(fs.readFileSync(0, 'utf8')).transcriptPath.replace(/^~/, os.homedir())
      const t = fs.readFileSync(ruta, 'utf8')
      const corte = t.lastIndexOf('"type":"CHECKPOINT"')
      console.log(JSON.stringify(corte >= 0 && t.indexOf('<poda>', corte) < 0 ? { injectSteps: [{ systemMessage: { systemMessage: traspaso(ruta) } }] } : {}))
    } else console.log('uso: node cli.mjs recordar <charla> <palabras>')
  } catch (x) { // un gancho nunca frena a la IA
    if (/^rec/.test(modo ?? '')) { console.log(String(x.message ?? x)); process.exitCode = 1 } else if (modo === 'antigravity') console.log('{}')
  }
}
