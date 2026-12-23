import { expect, mock, test } from 'claude-code/testing'

const l = (o: unknown) => JSON.stringify(o) + '\n'
const uso = (C: number) => ({ input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: C, output_tokens: 50 })
const paso = (i: number, C: number, t: string) => l({ type: 'assistant', timestamp: t, message: { id: 'm' + i, model: 'claude-opus-5-6', usage: uso(C), content: [{ type: 'tool_use', id: 't' + i, name: 'Bash', input: { command: 'cat obra' + i, description: 'Leer obra ' + i } }] } }) + l({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't' + i, content: `obra ${i}: código WS-2040-${100 + i}` }] } })
const charla = (C: number, t = '2026-01-01T10:00:00Z') => l({ type: 'user', timestamp: t, message: { role: 'user', content: 'Revisá las obras y no publiques nada' } }) + paso(1, 30000, t) + paso(2, C, t) + l({ type: 'assistant', timestamp: t, message: { id: 'fin', content: [{ type: 'text', text: 'Listo, revisadas.' }] } })

// Hace de Claude Code: la charla guardada, el uso y lo que el complemento registra.
function motor(on: any, { C = 180000, texto = charla(C), t = '2026-01-01T10:00:00Z', ajustes = {} as object, ruta = '/c.jsonl', modelo = 'claude-opus-5-6', arranque = 33000, puestas = {} as Record<string, string>, quieta = false } = {}) {
  const v = { compactar: 0, herramienta: undefined as any, ventana: undefined as unknown, reloj: [] as { ms: number }[] }
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('settings.read', () => ({ value: { language: 'español', ...ajustes } }))
  on('env.get', (_: any, e: any) => ({ value: puestas[e.name] }))
  on('env.set', (_: any, e: any) => { if (e.name === 'CLAUDE_CODE_AUTO_COMPACT_WINDOW') v.ventana = e.value; return { value: {} } })
  on('tool.register', (_: any, e: any) => { v.herramienta = e; return { value: { tool: 'mcp__poda__recordar' } } })
  on('command.register', () => ({ value: { command: 'poda' } }))
  on('session.info', () => ({ value: { transcriptPath: ruta } }))
  on('fs.stat', () => ({ value: { size: texto.length + 40 } }))
  on('fs.read', (_: any, e: any) => ({ value: (e.offset ?? 0) > 0 ? '' : texto }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: C, window: 1000000, breakdown: { totalTokens: arranque, categories: [{ id: 'skills', tokens: 7592 }, { id: 'mcp_tools', tokens: 7192 }, { id: 'mcp_instructions', tokens: 3400 }], mcpTools: [{ serverName: 'dibujos', tokens: 7192, isLoaded: true }, { serverName: 'notas', tokens: 900, isLoaded: false }], memoryFiles: [{ tokens: 800 }] } }, rateLimits: [], promptCache: { isWarm: true, ttl: '1h', expiresAt: Date.parse(t) + 3600e3 } } }))
  on('session.model', () => ({ value: modelo }))
  if (!quieta) {
    on('clock.now', () => ({ value: Date.parse(t) + 1000 }))
    on('clock.sleep', () => ({ value: undefined }))
  }
  on('session.compact', () => { v.compactar++; return { messages: [{ role: 'user', text: 'RESUMEN DE FÁBRICA', toolUses: [] }] } })
  on('turn.complete', () => ({ text: 'Listo' }))
  return v
}
const M = [{ role: 'user', text: 'Revisá las obras y no publiques nada', toolUses: [] }, { role: 'assistant', text: '', toolUses: [{ tool_use_id: 't2', tool: 'Bash', input: { command: 'cat obra2' } }] }, { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 't2', text: 'obra 2: código WS-2040-102', isError: false }] }]

test('a mitad de un pedido poda sin llamar al resumen de fábrica y deja entero lo recién llegado', async ($, on) => {
  const v = motor(on)
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  const r: any = await $.session.compact({ trigger: 'auto', messages: M } as any)
  expect(v.compactar).toBe(0)
  expect(r.messages[0].text).toContain('no publiques nada')
  expect(r.messages[0].text).toContain('EN CURSO')
  expect(r.messages[0].text).toContain('WS-2040-101')
  expect(r.messages.length > 1).toBe(true)
  // el paso que sigue entero abajo no se cuenta también arriba: si aparece dos veces, el modelo cree que lo repitió
  expect(r.messages[0].text).toContain('seguí desde ahí')
  expect(r.messages[0].text.includes('WS-2040-102')).toBe(false)
  expect(v.ventana).toBe('139000') // 2 × 33 mil de arranque + 73 mil
})

test('si el corte cae al llegar un pedido nuevo, ese pedido sigue tal cual y lo anterior figura como hecho', async ($, on) => {
  const nuevo = 'Ahora mandame el total de las obras'
  motor(on, { texto: charla(180000) + l({ type: 'user', timestamp: '2026-01-01T10:00:00Z', message: { role: 'user', content: nuevo } }) })
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  const r: any = await $.session.compact({ trigger: 'auto', messages: [...M, { role: 'assistant', text: 'Listo, revisadas.', toolUses: [] }, { role: 'user', text: nuevo, toolUses: [] }] } as any)
  expect(r.messages.at(-1).text).toBe(nuevo)
  expect(r.messages[0].text.includes(nuevo)).toBe(false)
  expect(r.messages[0].text.includes('EN CURSO')).toBe(false)
  expect(r.messages[0].text).toContain('WS-2040-102')
})

test('con Haiku, que cobra más caro arriba de 100 mil, usa una ventana más chica', async ($, on) => {
  const v = motor(on, { modelo: 'claude-haiku-5-5' })
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  expect(v.ventana).toBe('128000')
})

test('respeta la ventana elegida por la persona y /compact con indicaciones', async ($, on) => {
  const v = motor(on, { ajustes: { autoCompactWindow: 300000 } })
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  expect(v.ventana).toBe(undefined)
  const r: any = await $.session.compact({ trigger: 'manual', instructions: 'quedate con el plan', messages: M } as any)
  expect(r.messages[0].text).toBe('RESUMEN DE FÁBRICA')
  const s: any = await $.session.compact({ trigger: 'auto', agentId: 'a1', messages: M } as any)
  expect(s.messages[0].text).toBe('RESUMEN DE FÁBRICA')
})

test('no deja pagar un resumen por adelantado', async ($, on) => {
  const v = motor(on)
  const r: any = await $.session.compact({ trigger: 'precompute', messages: M } as any)
  expect(typeof r.skip).toBe('string')
  expect(v.compactar).toBe(0)
})

test('si no puede leer la charla guardada, usa lo que le da Claude Code', async ($, on) => {
  motor(on, { ruta: '' })
  const r: any = await $.session.compact({ trigger: 'auto', messages: M } as any)
  expect(r.messages[0].text).toContain('no publiques nada')
})

test('recordar trae el dato viejo y avisa lo que no está', async ($, on) => {
  const v = motor(on)
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  expect(v.herramienta.isDeferred).toBe(false)
  const r: any = await $.tool.call({ tool: 'mcp__poda__recordar', pregunta: 'código de la obra 1' } as any)
  expect(String(r.result)).toContain('WS-2040-101')
  const s: any = await $.tool.call({ tool: 'mcp__poda__recordar', pregunta: 'contraseña wifi' } as any)
  expect(String(s.result)).toContain('NO LO ENCONTRÉ')
})

for (const [C, veces, caso] of [[180000, 1, 'poda al terminar el turno cuando se paga sola en pocos pasos'], [70000, 0, 'no poda si todavía no conviene'], [40000, 0, 'no mira charlas cortas']] as const)
  test(caso, async ($, on) => {
    const v = motor(on, { C })
    await $.session.start({ cwd: '/', surface: null, isInteractive: false })
    await $.turn.complete({ turnId: 'x', reason: 'answer', answer: 'Listo', durationMs: 1, isAborted: false } as any)
    expect(v.compactar).toBe(veces)
  })

test('lo que sigue vigente entra en la poda: skills en uso y ganchos de arranque', async ($, on) => {
  const t = '2026-01-01T10:00:05Z'
  const gancho = l({ type: 'attachment', attachment: { type: 'hook_success', hookEvent: 'SessionStart', hookName: 'SessionStart:startup', command: 'norma', content: 'Los pañoles son verde petróleo', stdout: '' } })
  const invoca = l({ type: 'assistant', timestamp: t, message: { id: 's1', model: 'claude-opus-5-6', usage: uso(180000), content: [{ type: 'tool_use', id: 'k1', name: 'Skill', input: { skill: 'remitos' } }] } }) + l({ type: 'user', timestamp: t, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'k1', content: 'Launching skill: remitos' }] } }) + l({ type: 'user', isMeta: true, timestamp: t, sourceToolUseID: 'k1', message: { role: 'user', content: [{ type: 'text', text: 'Base directory for this skill: /x/remitos\n\n# Remitos\nTerminan siempre con el sello QZ7.' }] } })
  motor(on, { texto: gancho + charla(180000) + invoca, ajustes: { hooks: { SessionStart: [{ matcher: 'startup', hooks: [{ command: 'norma' }] }] } } })
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  const r: any = await $.session.compact({ trigger: 'auto', messages: [...M, { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'k1', tool: 'Skill', input: { skill: 'remitos' } }] }, { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'k1', text: 'Launching skill: remitos' }] }] } as any)
  expect(r.messages[0].text).toContain('EN CURSO')
  expect(r.messages[0].text).toContain('verde petróleo')
  expect(r.messages[0].text).toContain('QZ7')
})

test('el tope sale del arranque, se corrige con el gasto real y se devuelve al apagar Poda', async ($, on) => {
  const primero = l({ type: 'assistant', timestamp: '2026-01-01T09:59:00Z', message: { id: 'm0', model: 'claude-opus-5-6', usage: uso(50000), content: [{ type: 'text', text: 'Hola' }] } })
  const v = motor(on, { arranque: 116000, texto: primero + charla(180000) })
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  expect(v.ventana).toBe('305000')
  await $.turn.complete({ turnId: 'x', reason: 'answer', answer: 'Listo', durationMs: 1, isAborted: false } as any)
  expect(v.ventana).toBe('173000') // el primer paso guardado dice cuánto ocupa de verdad: 50 mil
  await $.command.run({ command: 'poda', args: 'no' } as any)
  expect(v.ventana).toBe(undefined)
  await $.command.run({ command: 'poda', args: 'si' } as any)
  expect(v.ventana).toBe('173000')
})

test('una ventana que puso otra Poda (la de la terminal de arriba) no se toma como elegida por la persona', async ($, on) => {
  const v = motor(on, { puestas: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '209000', PODA_VENTANA: '209000' } })
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  expect(v.ventana).toBe('139000')
})

test('/poda dice qué es lo que más pesa del arranque y se puede apagar', async ($, on) => {
  motor(on)
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  const r: any = await $.command.run({ command: 'poda', args: '' } as any)
  expect(r.text).toContain('11 mil de conectores (/mcp; pesan más: dibujos, notas) · 8 mil de skills')
  expect(r.text.includes('memoria e instrucciones')).toBe(false) // lo que pesa poco no se nombra
})

test('con el repaso de uso a medias no pliega nada; terminado, pliega sólo lo que no se usa', async ($, on) => {
  const linea = 'mcp__dibujos__a\nmcp__dibujos__b\nmcp__dibujos__c'
  const guardado = { uso: { t: 1, uso: { 'm:notas': Date.parse('2026-01-01T09:00:00Z') } } as any }
  motor(on)
  on('store.get', () => ({ value: guardado.uso }))
  on('store.set', () => ({ value: undefined }))
  on('prompt.attachment', (_: any, e: any) => ({ text: e.text }))
  const ver = async () => ((await $.prompt.attachment({ type: 'deferred_tools_delta', text: linea } as any)) as any).text
  await $.session.start({ cwd: '/', source: 'startup' } as any)
  expect(await ver()).toBe(linea)
  guardado.uso = { ...guardado.uso, dia: Date.parse('2026-01-01T09:30:00Z') }
  await $.session.start({ cwd: '/', source: 'startup' } as any)
  expect(await ver()).toContain('mcp__dibujos__* (3 tools')
})

test('el índice de memoria largo entra como lista de temas; CLAUDE.md no se toca', async ($, on) => {
  const nota = '---\nmetadata:\n  type: project\n---\n'
  const L = Array.from({ length: 40 }, (_, i) => `- [Tema ${i}: ${'detalle que se lee en la nota, '.repeat(8)}](t${i}.md)`).join('\n')
  motor(on, { texto: nota })
  let visto: any
  on('prompt.context', (_: any, e: any) => { visto = e.instructionFiles; return { blocks: e.blocks, instructionFiles: e.instructionFiles } })
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  await $.prompt.context({ blocks: [], instructionFiles: [{ path: '/m/MEMORY.md', kind: 'memory', content: L }, { path: '/CLAUDE.md', kind: 'project', content: L }] } as any)
  expect(visto[0].content.length < L.length / 2).toBe(true)
  expect(visto[0].content).toContain('(t39.md)')
  expect(visto[1].content).toBe(L)
})

test('las listas van fijas desde la segunda charla, no se repiten en los mensajes y el corte no las cambia', async ($, on) => {
  const skills = 'The following skills are available:\n\n- obras: Todo lo de Obras. ' + 'Detalle. '.repeat(80)
  const nueva = l({ type: 'user', timestamp: '2026-01-01T10:00:00Z', message: { role: 'user', content: 'Hola' } })
  const caja: Record<string, any> = { listas: { '-p /obras': { t: 1, listas: { skill_listing: skills } } } }
  motor(on, { texto: nueva })
  on('store.get', (_: any, e: any) => ({ value: caja[e.key] }))
  on('store.set', (_: any, e: any) => { caja[e.key] = e.value; return { value: undefined } })
  on('session.cwd', () => ({ value: '/obras' }))
  on('prompt.compose', () => ({ sections: [{ id: 'base', scope: 'shared', text: 'BASE' }] }))
  on('prompt.attachment', (_: any, e: any) => ({ text: e.text }))
  const arma = async () => ((await $.prompt.compose({ model: 'm', promptModel: 'm', tools: ['Skill', 'Bash'], outputStyle: null, traits: [], surfaces: [] } as any)) as any).sections.map((x: any) => x.text).join('|')
  const lista = async (text: string, agentId?: string) => ((await $.prompt.attachment({ type: 'skill_listing', text, ...(agentId ? { agentId } : {}) } as any)) as any).text
  await $.session.start({ cwd: '/obras', surface: null, isInteractive: false })
  const fijo = await arma()
  expect(fijo).toContain('- obras')
  expect(await lista(skills)).toBe(null)
  expect(await lista('- nueva: Llegó a mitad de la charla.')).toBe('- nueva: Llegó a mitad de la charla.') // un agregado pasa tal cual
  expect(await lista(skills, 'sub')).toBe(skills) // un subagente tiene otra parte fija
  await $.session.compact({ trigger: 'auto', messages: M } as any)
  expect(await arma()).toBe(fijo)
  expect(await lista(skills)).toBe(null)
})

test('una charla reanudada ya trae sus listas: no se le saca ninguna', async ($, on) => {
  const skills = '- obras: Todo lo de Obras. ' + 'Detalle. '.repeat(80)
  motor(on)
  on('store.get', (_: any, e: any) => ({ value: e.key === 'listas' ? { '-p /obras': { t: 1, listas: { skill_listing: skills } } } : undefined }))
  on('store.set', () => ({ value: undefined }))
  on('session.cwd', () => ({ value: '/obras' }))
  on('prompt.compose', () => ({ sections: [] }))
  on('prompt.attachment', (_: any, e: any) => ({ text: e.text }))
  await $.session.start({ cwd: '/obras', surface: null, isInteractive: false })
  await $.prompt.compose({ model: 'm', promptModel: 'm', tools: ['Skill'], outputStyle: null, traits: [], surfaces: [] } as any)
  expect(((await $.prompt.attachment({ type: 'skill_listing', text: skills } as any)) as any).text).toBe(skills)
})

test('charla quieta: corta una sola vez, cuando la caché ya venció, y no llama a la IA', async ($, on) => {
  const reloj = mock.clock(on, { now: Date.parse('2026-01-01T10:00:00Z') })
  const v = motor(on, { C: 66000, quieta: true })
  let ia = 0
  for (const n of ['model.fork', 'model.complete'] as const) on(n as any, () => { ia++; return { value: {} as any } })
  const cortes = async () => v.compactar + Number(/Podas: (\d+)/.exec(((await $.command.run({ command: 'poda', args: '' } as any)) as any).text)?.[1])
  await $.session.start({ cwd: '/', surface: null, isInteractive: true })
  await $.turn.complete({ reason: 'answer', answer: 'Listo', messages: M, durationMs: 1 } as any)
  await reloj.advance(3590e3)
  expect(await cortes()).toBe(0)
  await reloj.advance(6 * 3600e3)
  expect(await cortes()).toBe(1)
  expect(ia).toBe(0)
})
