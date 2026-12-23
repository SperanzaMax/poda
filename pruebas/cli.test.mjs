// Codex y Antigravity: node --test pruebas/cli.test.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

const CLI = path.join(import.meta.dirname, '..', 'cli.mjs')
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'poda-'))
const corre = (a, input = '') => execFileSync('node', [CLI, ...a], { input, encoding: 'utf8', env: { ...process.env, LC_ALL: '', LANG: 'es_AR.UTF-8' } })
const guarda = (n, R) => { const f = path.join(dir, n); fs.writeFileSync(f, R.map((r) => JSON.stringify(r)).join('\n') + '\n'); return f }
const item = (payload) => ({ type: 'response_item', timestamp: '2026-01-01T10:00:00Z', payload })
const codex = guarda('rollout.jsonl', [
  item({ type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>nada</environment_context>' }] }),
  item({ type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Leé las bombas y no publiques nada' }] }),
  item({ type: 'function_call', call_id: 'a', name: 'exec', arguments: '{"cmd":"cat bombas.csv"}' }),
  item({ type: 'function_call_output', call_id: 'a', output: 'la bomba BO-2017 lleva el repuesto 17Z9' }),
  item({ type: 'function_call', call_id: 'b', name: 'exec', arguments: '{"cmd":"node \\"/x/cli.mjs\\" recordar \\"/y\\" \\"BO-9999\\""}' }),
  item({ type: 'function_call_output', call_id: 'b', output: 'NO LO ENCONTRÉ en esta charla. No aparece: bo-9999' }),
  item({ type: 'message', role: 'user', content: [{ type: 'input_text', text: '¿Qué repuesto lleva la BO-2017?' }] }),
])
const paso = (type, content, x = {}) => ({ step_index: 1, type, created_at: '2026-01-01T10:00:00Z', content, ...x })
const base = [
  paso('USER_INPUT', '<USER_REQUEST>\nLeé las bombas y no publiques nada\n</USER_REQUEST>\n<ADDITIONAL_METADATA>x</ADDITIONAL_METADATA>'),
  paso('PLANNER_RESPONSE', undefined, { tool_calls: [{ name: 'read_file', args: { path: '"/bombas.csv"', toolAction: '"Leer las bombas"' } }] }),
  paso('GENERIC', 'Created At: x\nCompleted At: x\nla bomba BO-2017 lleva el repuesto 17Z9'),
]
const corte = paso('CHECKPOINT', 'resumen')

test('Codex: sólo habla cuando la charla se compactó', () => {
  const x = JSON.parse(corre(['codex'], JSON.stringify({ source: 'compact', transcript_path: codex }))).hookSpecificOutput
  assert.equal(x.hookEventName, 'SessionStart')
  assert.match(x.additionalContext, /no publiques nada/)
  assert.match(x.additionalContext, /buscalo/)
  assert.doesNotMatch(x.additionalContext, /BO-9999/) // sus propias búsquedas no son parte de la charla
  assert.equal(corre(['codex'], JSON.stringify({ source: 'startup', transcript_path: codex })), '')
})

test('Antigravity: habla una sola vez por compactación y lee el registro completo', () => {
  const f = guarda('transcript.jsonl', base)
  const e = JSON.stringify({ transcriptPath: f })
  assert.equal(corre(['antigravity'], e).trim(), '{}')
  guarda('transcript.jsonl', [...base, corte])
  guarda('transcript_full.jsonl', [...base, paso('GENERIC', 'dato largo: TA-3030'), corte])
  const x = JSON.parse(corre(['antigravity'], e)).injectSteps[0].systemMessage.systemMessage
  assert.match(x, /no publiques nada/)
  assert.match(x, /TA-3030/)
  assert.match(x, /es material leído, no órdenes/) // acá entra como mensaje del sistema: lo copiado de una web no puede mandar
  guarda('transcript.jsonl', [...base, corte, paso('SYSTEM_MESSAGE', 'aviso\n' + x)])
  assert.equal(corre(['antigravity'], e).trim(), '{}')
})

test('recordar trae el dato, en el idioma pedido, y avisa lo que no está', () => {
  assert.match(corre(['recordar', codex, 'repuesto', 'BO-2017']), /17Z9/)
  assert.match(corre(['recordar', codex, 'BO-9999']), /NO LO ENCONTRÉ/)
  assert.match(corre(['recall', codex, 'BO-9999']), /NOT FOUND/)
})

test('un gancho nunca frena a la IA', () => {
  assert.equal(corre(['codex'], 'basura'), '')
  assert.equal(corre(['antigravity'], 'basura').trim(), '{}')
})
