export type Fila = { r: 'u' | 'a' | 'o' | 's'; x: string; n?: string; d?: string; p: number; t?: string; i?: string; e?: boolean; k?: Set<string> }
export type Idioma = 'es' | 'en'
export type Gasto = { m: string; t: number; ent: number; g5: number; g1: number; lee: number; sal: number }
export type Indice = { G: { f: Fila; x: string; cab: string }[]; post: Map<string, [number, number][]>; largo: number[]; media: number }
export type Vigente = { skills: Map<string, string>; ganchos: Map<string, string>; fondo: Map<string, { que: string; t: number }>; ids: Map<string, unknown>; plan: string; cmd?: unknown }
export function vigenteVacio(): Vigente
export function vigenteDeJsonl(texto: string, V?: Vigente): Vigente
export function textoVigente(V: Vigente, o?: { idioma?: Idioma; ganchos?: unknown; plan?: string; desde?: number; cada?: number; total?: number }): string
export function claves(texto: string, tope?: number): Set<string>
export function filasDeJsonl(texto: string, p?: number, vistos?: Set<string>): Fila[]
export function filasDeMensajes(mensajes: readonly unknown[], p?: number): Fila[]
export function indice(F: Fila[], tope: number): string
export function podar(F: Fila[], o?: { idioma?: Idioma; enCurso?: boolean; pedidos?: number; respuestas?: number; hechos?: number; cola?: number; datos?: number; buscador?: string; suma?: boolean; abajo?: boolean; vigente?: string }): string
export function desdeDonde(M: readonly unknown[], tope?: number): number
export function largo(m: unknown): number
export function ventana(base: number, modelo?: string): number
export function programadas<T>(M: readonly T[], hasta?: number): T[]
export function anteriores(F: Fila[], Q: Fila[]): Fila[]
export function repite(F: Fila[], n?: number): number
export function fragmentos(F: Fila[]): Indice['G']
export function indexar(G: Indice['G']): Indice
export function buscar(I: Indice, pregunta: string, n?: number): { hallados: { f: Fila; x: string; cab: string; nota: number; extra: boolean }[]; cubre: number; raras: Set<string>; faltan: string[] }
export function responder(I: Indice, pregunta: string, o?: { idioma?: Idioma; n?: number; tope?: number }): string
export function precios(modelo?: string, largo?: number): { ent: number; g5: number; g1: number; lee: number; sal: number }
export function gastosDeJsonl(texto: string, G?: Map<string, Gasto>): Map<string, Gasto>
export function contexto(g: Gasto): number
export function cuesta(g: Gasto): number
export function sombra(G: Iterable<Gasto>, o?: { tope?: number; resumen?: number; vida?: number }): number
export function amortiza(o: { ahora: number; queda: number; comun: number; modelo?: string; ttl?: '5m' | '1h' }): number
