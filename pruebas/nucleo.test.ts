import { expect, test } from 'claude-code/testing'
import { amortiza, anteriores, claves, contexto, cuesta, desdeDonde, filasDeJsonl, fragmentos, gastosDeJsonl, indexar, podar, precios, programadas, repite, responder, sombra, textoVigente, ventana, vigenteDeJsonl } from '../hooks/nucleo.mjs'

const l = (o: unknown) => JSON.stringify(o) + '\n'
const usuario = (text: string, x = {}) => l({ type: 'user', timestamp: '2026-01-01T10:00:00Z', message: { role: 'user', content: text }, ...x })
const orden = (id: string, command: string, description: string) => l({ type: 'assistant', message: { id, model: 'claude-opus-5-6', content: [{ type: 'tool_use', id, name: 'Bash', input: { command, description } }], usage: { input_tokens: 0, cache_creation_input_tokens: 1000, cache_read_input_tokens: 9000, output_tokens: 100, cache_creation: { ephemeral_1h_input_tokens: 1000, ephemeral_5m_input_tokens: 0 } } }, timestamp: '2026-01-01T10:00:01Z' })
const salida = (id: string, content: string) => l({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content }] } })
const dice = (text: string) => l({ type: 'assistant', message: { id: 'm' + text.length, content: [{ type: 'text', text }] } })
const CHARLA = usuario('Nunca publiques nada sin mi permiso') + orden('a', 'cat /srv/datos/obra.csv', 'Leer las obras') + salida('a', 'WS-2031-417;Quilmes;3.250.900\nWS-2031-418;Tandil;1.100.200') + dice('Hay dos obras.') + l({ type: 'attachment', attachment: { type: 'queued_command', commandMode: 'prompt', prompt: 'avisame cuando termines' } }) + usuario('resumen viejo', { isCompactSummary: true }) + usuario('no es de esta charla', { isSidechain: true }) + usuario('<poda>\ntexto podado</poda>')

test('lee la charla guardada: pedidos, órdenes y salidas; deja afuera resúmenes y podas', async () => {
  const F = filasDeJsonl(CHARLA)
  expect(F.map((f) => f.r).join('')).toBe('uosau')
  expect(F.at(-1)!.x).toBe('avisame cuando termines')
  expect(F[2]!.d).toBe('Leer las obras')
  expect(filasDeJsonl('{"type":"user","mess\nbasura\n').length).toBe(0)
})

test('encuentra datos puntuales', async () => {
  const K = claves('La obra WS-2031-417 en /srv/datos/obra.csv costó 3.250.900 con total_neto y --sin-iva')
  for (const k of ['WS-2031-417', '/srv/datos/obra.csv', '3.250.900', 'total_neto', '--sin-iva']) expect(K.has(k)).toBe(true)
})

test('la poda conserva todos los pedidos, los datos y lo hecho, en poco lugar', async () => {
  const relleno = Array.from({ length: 300 }, (_, i) => orden('r' + i, 'ls carpeta' + i, 'Mirar carpeta ' + i) + salida('r' + i, 'nada que ver '.repeat(200))).join('')
  const x = podar(filasDeJsonl(CHARLA + relleno), { enCurso: true })
  expect(x).toContain('Nunca publiques nada sin mi permiso')
  expect(x).toContain('avisame cuando termines')
  expect(x).toContain('Mirar carpeta 299')
  expect(x).toContain('EN CURSO')
  expect(x.length < 45000).toBe(true)
  expect(podar(filasDeJsonl(CHARLA), { idioma: 'en' })).toContain('Everything the user asked')
})

test('a mitad de un pedido conserva entero lo recién llegado', async () => {
  const u = (text: string) => ({ role: 'user', text, toolUses: [] })
  const a = { role: 'assistant', text: '', toolUses: [{ tool: 'Read', input: {} }] }
  const r = (n: number) => ({ role: 'user', text: '', toolUses: [], toolResults: [{ text: 'x'.repeat(n) }] })
  expect(desdeDonde([u('p'), a, r(5000), a, r(40000)])).toBe(3)
  expect(desdeDonde([u('p'), a, r(5000), a, r(5000)])).toBe(1)
  expect(desdeDonde([u('p'), a, a, a, r(9000), r(9000), r(9000)])).toBe(1)
  expect(desdeDonde([u('p'), a, r(50), { role: 'assistant', text: 'listo', toolUses: [] }, u('otro')])).toBe(4)
})

test('detecta cuando se repite', async () => {
  const pasos = (N: number[]) => filasDeJsonl(usuario('leé todo') + N.map((n, i) => orden('x' + i, 'cat ' + n, 'Leer')).join(''))
  expect(repite(pasos([1, 2, 3, 4, 5, 6, 7, 8]))).toBe(0)
  expect(repite(pasos([1, 2, 3, 4, 1, 2, 3, 4])) >= 0.5).toBe(true)
})

test('el buscador trae el texto original o avisa que no está', async () => {
  const I = indexar(fragmentos(filasDeJsonl(CHARLA)))
  expect(responder(I, 'monto de la obra de Tandil')).toContain('1.100.200')
  expect(responder(I, 'contraseña del wifi')).toContain('NO LO ENCONTRÉ')
  expect(responder(I, 'obra de Tandil proveedor pintura')).toContain('pintura')
  expect(responder(indexar([]), 'algo')).toContain('NO LO ENCONTRÉ')
})

test('las cuentas dan lo que cobra la API', async () => {
  const [g] = [...gastosDeJsonl(orden('a', 'ls', 'x')).values()]
  expect(contexto(g!)).toBe(10000)
  expect(Math.round(cuesta(g!) * 1e6)).toBe(8000 + 1800 + 2000) // 1.000 a 8 + 9.000 a 0,2 + 100 a 20 (USD por millón)
  expect(Math.round(sombra([g!]) * 1e6)).toBe(11800)
  expect(amortiza({ ahora: 160000, queda: 66000, comun: 20000, modelo: 'claude-opus-5-6' }) < 20).toBe(true)
  expect(amortiza({ ahora: 90000, queda: 66000, comun: 20000, modelo: 'claude-opus-5-6' }) > 20).toBe(true)
})

test('un renglón de una tabla larga vuelve con su encabezado', async () => {
  const tabla = 'Planilla de bombas\n| Equipo | Valor | Repuesto |\n|---|---|---|\n' + Array.from({ length: 200 }, (_, i) => `| BO-${1000 + i} | ${i},50 | ${i}C41 |`).join('\n')
  const x = responder(indexar(fragmentos(filasDeJsonl(usuario('leé la planilla') + orden('p', 'cat bombas.md', 'Leer planilla') + salida('p', tabla)))), 'repuesto BO-1150')
  expect(x).toContain('| Equipo | Valor | Repuesto |')
  expect(x).toContain('| BO-1150 | 150,50 | 150C41 |')
})

test('Haiku 5.5 cuesta cinco veces más arriba de 100 mil tokens; los demás, no', async () => {
  expect(Math.round(precios('claude-haiku-5-5', 120000).ent / precios('claude-haiku-5-5', 90000).ent)).toBe(5)
  expect(precios('claude-opus-5-6', 300000).ent).toBe(precios('claude-opus-5-6').ent)
  expect(amortiza({ ahora: 120000, queda: 30000, comun: 10000, modelo: 'claude-haiku-5-5' }) < amortiza({ ahora: 90000, queda: 30000, comun: 10000, modelo: 'claude-haiku-5-5' })).toBe(true)
})

test('separa lo que se corta de lo que sigue entero, aunque las órdenes hayan ido juntas', async () => {
  const F = filasDeJsonl(usuario('leé los tres') + orden('a', 'cat 1', 'Uno') + salida('a', 'uno') + orden('b', 'cat 2', 'Dos') + salida('b', 'dos') + orden('c', 'cat 3', 'Tres') + salida('c', 'tres'))
  const Q = [F[3]!, F[5]!, F[4]!, F[6]!] // Claude Code entrega primero las órdenes y después los resultados
  expect(anteriores(F, Q).map((f) => f.x).join(' ')).toBe('leé los tres cat 1 uno')
  expect(anteriores(F, []).length).toBe(F.length)
})

test('el buscador no suma resultados flojos cuando uno contesta todo', async () => {
  const x = responder(indexar(fragmentos(filasDeJsonl(Array.from({ length: 40 }, (_, i) => usuario(`el repuesto del equipo BO-${2000 + i} es el ${i}Z9`)).join('')))), 'repuesto del equipo BO-2017')
  expect(x).toContain('17Z9')
  expect(x.includes('[2]')).toBe(false)
})

test('varias cosas en una sola búsqueda: trae todas, y de cada tabla sólo el renglón pedido', async () => {
  const tabla = (a: number) => '# Planilla ' + a + '\n| Equipo | Valor | Repuesto |\n|---|---|---|\n' + Array.from({ length: 120 }, (_, i) => `| BO-${a * 1000 + i} | ${i},50 | ${a}${i}C41 |`).join('\n')
  const I = indexar(fragmentos(filasDeJsonl([1, 2, 3, 4].map((a) => orden('p' + a, 'cat ' + a, 'Leer ' + a) + salida('p' + a, tabla(a))).join('') + usuario('el informe de Baradero lo firmó Olga') + usuario('la obra de Tandil la vio Bruno'))))
  const C = [1005, 1100, 2017, 2099, 3044, 3110, 4001, 4080]
  const x = responder(I, C.map((c) => 'BO-' + c).join(' '))
  for (const c of C) expect(x).toContain(`| BO-${c} |`)
  expect(x.includes('| BO-1006 |')).toBe(false)
  expect(x).toContain('| Equipo | Valor | Repuesto |')
  const y = responder(I, 'quién firmó Baradero y Tandil')
  expect(y).toContain('Olga')
  expect(y).toContain('Bruno')
})

test('lo que Claude Code vuelve a guardar después de un corte no se cuenta dos veces', async () => {
  const a = l({ type: 'user', uuid: 'u1', message: { role: 'user', content: 'pasame el total' } })
  const copia = l({ type: 'user', uuid: 'u2', copyOf: 'u1', message: { role: 'user', content: 'pasame el total' } })
  const V = new Set<string>()
  expect(filasDeJsonl(a, 0, V).length).toBe(1)
  expect(filasDeJsonl(copia, 1, V).length).toBe(0)
  expect(filasDeJsonl(copia).length).toBe(1) // si el original no está en este archivo, la copia vale
})

// Lo que Claude Code repone cuando compacta él, y lo que pierde
const usa = (id: string, name: string, input: object) => l({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input }] } })
const devuelve = (id: string, toolUseResult: object, t = '2026-01-01T10:00:00Z') => l({ type: 'user', timestamp: t, toolUseResult, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } })
const skill = (id: string, text: string) => l({ type: 'user', isMeta: true, sourceToolUseID: id, message: { role: 'user', content: [{ type: 'text', text }] } })
const gancho = (command: string, content: string, stdout = content, hookName = 'SessionStart:startup') => l({ type: 'attachment', attachment: { type: 'hook_success', hookEvent: 'SessionStart', hookName, command, content, stdout } })

test('después de un corte siguen a la vista las skills en uso, sin el pedido de aquella vez', async () => {
  const V = vigenteDeJsonl(usa('a', 'Skill', { skill: 'remitos', args: '12 bolsas' }) + skill('a', 'Base directory for this skill: /x/remitos\n\n# Remitos\nTerminan con QZ7.\n\n\nARGUMENTS: 12 bolsas'))
  vigenteDeJsonl(l({ type: 'user', promptId: 'p1', message: { role: 'user', content: '<command-message>planos</command-message>\n<command-name>/planos</command-name>\n<command-args>la cocina</command-args>' } }) + l({ type: 'user', isMeta: true, promptId: 'p1', message: { role: 'user', content: [{ type: 'text', text: '# Planos\nSiempre en A3 y con cotas en milímetros, sin excepción.\n\nARGUMENTS: la cocina' }] } }), V)
  const x = textoVigente(V)
  expect(x).toContain('### remitos')
  expect(x).toContain('QZ7')
  expect(x).toContain('Siempre en A3')
  expect(x.includes('12 bolsas')).toBe(false)
  expect(x.includes('la cocina')).toBe(false)
})

test('una skill enorme se recorta y las que no entran se nombran', async () => {
  const V = vigenteDeJsonl(['vieja', 'media', 'nueva'].map((k) => usa(k, 'Skill', { skill: k }) + skill(k, `Base directory for this skill: /x/${k}\n` + k.repeat(9000))).join(''))
  const x = textoVigente(V, { cada: 20000, total: 45000 })
  expect(x).toContain('### nueva')
  expect(x).toContain('### media')
  expect(x.includes('### vieja')).toBe(false)
  expect(x).toContain('invocalas otra vez: vieja.')
  expect(x.length < 46000).toBe(true)
})

test('repone lo que dejó un gancho de arranque sólo si Claude Code no lo vuelve a correr', async () => {
  const V = vigenteDeJsonl(gancho('uno', 'Norma: verde petróleo') + gancho('dos', '', JSON.stringify({ hookSpecificOutput: { additionalContext: 'La llave es la 41' } })) + gancho('tres', 'Éste vuelve solo') + gancho('de-otro-complemento', 'No está en los ajustes') + gancho('uno', 'x', 'x', 'SessionStart:compact'))
  const ganchos = [{ matcher: 'startup|clear', hooks: [{ command: 'uno' }, { command: 'dos' }] }, { hooks: [{ command: 'tres' }] }]
  const x = textoVigente(V, { ganchos })
  expect(x).toContain('verde petróleo')
  expect(x).toContain('La llave es la 41')
  expect(x.includes('vuelve solo')).toBe(false)
  expect(x.includes('No está en los ajustes')).toBe(false)
  expect(textoVigente(V)).toBe('')
})

test('avisa qué quedó corriendo en segundo plano y lo olvida cuando termina', async () => {
  const aviso = (id: string, s: string) => l({ type: 'user', message: { role: 'user', content: `<task-notification>\n<task-id>${id}</task-id>\n<status>${s}</status>\n</task-notification>` } })
  const V = vigenteDeJsonl(usa('a', 'Bash', { command: 'sleep 9', description: 'Esperar la tanda', run_in_background: true }) + devuelve('a', { backgroundTaskId: 'b1' }) + usa('b', 'Agent', { description: 'Revisar planos' }) + devuelve('b', { status: 'async_launched', agentId: 'a2' }) + usa('c', 'Bash', { command: 'servidor', run_in_background: true }) + devuelve('c', { backgroundTaskId: 'b3' }) + usa('d', 'Bash', { command: 'vieja', run_in_background: true }) + devuelve('d', { backgroundTaskId: 'b4' }, '2025-12-31T10:00:00Z'))
  const desde = Date.parse('2026-01-01T00:00:00Z')
  expect(textoVigente(V, { desde })).toContain('- b1: Esperar la tanda')
  expect(textoVigente(V, { desde })).toContain('- a2: Revisar planos')
  expect(textoVigente(V, { desde }).includes('b4')).toBe(false) // era de otra sesión: ya no existe
  vigenteDeJsonl(aviso('b1', 'completed') + usa('z', 'TaskStop', { task_id: 'b3' }), V)
  const x = textoVigente(V, { desde })
  expect(x.includes('b1')).toBe(false)
  expect(x.includes('b3')).toBe(false)
  expect(x).toContain('a2')
})

test('la foto que mandó el usuario no se pierde: queda dicho dónde está', async () => {
  const pedido = l({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'mirá la muestra de pintura [Image #1]' }, { type: 'image', source: {} }] } })
  const donde = l({ type: 'user', isMeta: true, message: { role: 'user', content: [{ type: 'text', text: '[Image: source: /tmp/charla/images/1.png]' }] } })
  const celular = l({ type: 'attachment', attachment: { type: 'inlined_image_paths', paths: ['/home/ana/uploads/obra.jpg'] } })
  const F = filasDeJsonl(pedido + donde)
  expect(F.length).toBe(1)
  expect(podar(filasDeJsonl(pedido + celular))).toContain('[foto guardada en: /home/ana/uploads/obra.jpg]')
  expect(filasDeJsonl(celular)[0]!.x).toContain('obra.jpg') // el aviso llegó separado del pedido
  expect(F[0]!.x.includes('/tmp/charla')).toBe(false) // el pedido sigue siendo el mismo texto que ve Claude Code
  expect(podar(F)).toContain('[foto guardada en: /tmp/charla/images/1.png]')
  expect(responder(indexar(fragmentos(F)), 'muestra de pintura')).toContain('/tmp/charla/images/1.png')
})

test('el plan acordado sigue a la vista', async () => {
  const V = vigenteDeJsonl(l({ type: 'attachment', attachment: { type: 'plan_mode_exit', planFilePath: '/p/patio.md', planExists: true } }))
  expect(V.plan).toBe('/p/patio.md')
  expect(textoVigente(V, { plan: '1. Medir el patio' })).toContain('1. Medir el patio')
  expect(textoVigente(V)).toBe('') // el archivo no existe
})

test('conserva las tareas programadas que siguen en pie y suelta las que ya no', async () => {
  const crea = (id: string, prompt: string, recurring = false) => ({ role: 'assistant', text: '', toolUses: [{ tool_use_id: id, tool: 'CronCreate', input: { cron: '7 9 * * *', prompt, recurring } }] })
  const listo = (id: string, n: string) => ({ role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: id, text: `Scheduled one-shot task ${n} (7 9 23 12 *).` }] })
  const M: any[] = [crea('a', 'llamar al corralón'), listo('a', '949c695c'), crea('b', 'ya sonó'), listo('b', '1111aaaa'), crea('c', 'la borré'), listo('c', '2222bbbb'), { role: 'user', text: 'ya sonó', toolUses: [] }, { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'd', tool: 'CronDelete', input: { id: '2222bbbb' } }] }, crea('e', 'todos los días', true), listo('e', '3333cccc'), { role: 'user', text: 'todos los días', toolUses: [] }]
  expect(programadas(M)).toEqual([M[0], M[1], M[8], M[9]])
  expect(programadas(M, 8)).toEqual([M[0], M[1]]) // lo demás ya queda entero abajo
})

test('lo que entró sin herramienta también se puede buscar: @archivo, selección del editor y ganchos', async () => {
  const adj = (attachment: object) => l({ type: 'attachment', attachment })
  const F = filasDeJsonl(usuario('Leé esto: @pedido.md') + adj({ type: 'file', filename: '/x/pedido.md', displayPath: 'pedido.md', content: { type: 'text', file: { filePath: '/x/pedido.md', content: 'El remito del corralón es el R-88213' } } }) + adj({ type: 'selected_lines_in_ide', filename: 'a.ts', content: 'const tope = 4821' }) + adj({ type: 'hook_additional_context', hookName: 'UserPromptSubmit', content: ['La clave del galpón es 7714'] }) + adj({ type: 'file', filename: 'foto.png', content: { type: 'image' } }) + adj({ type: 'skill_listing', content: 'no interesa' }))
  expect(F.length).toBe(4)
  const I = indexar(fragmentos(F))
  expect(responder(I, 'remito corralón')).toContain('R-88213')
  expect(responder(I, 'tope')).toContain('4821')
  expect(responder(I, 'clave galpón')).toContain('7714')
  expect(podar(F)).toContain('[texto adjunto pedido.md]')
  expect(podar(F).includes('7714')).toBe(false) // el de los ganchos se busca, pero no ocupa lugar
})

test('la ventana deja lugar para trabajar arriba del arranque, y con Haiku 5.5 no pasa los 100 mil si se puede', async () => {
  expect(ventana(58000, 'claude-opus-5-6')).toBe(189000)
  expect(ventana(13000, 'claude-haiku-5-5')).toBe(99000)
  expect(ventana(58000, 'claude-haiku-5-5')).toBe(128000)
  expect(ventana(90000, 'claude-haiku-5-5')).toBe(253000)
  expect(ventana(300000, 'claude-opus-5-6')).toBe(400000) // nunca más que la de fábrica
})
