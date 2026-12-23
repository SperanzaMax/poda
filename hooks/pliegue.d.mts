export function norma(s: string): string
export function usosDeJsonl(texto: string, U?: Set<string>): Set<string>
export function enUso(uso: Record<string, number> | undefined, ahora: number): Set<string>
export function plegarHerramientas(texto: string, U: Set<string>): string
export function plegarConectores(texto: string, U: Set<string>, conocidos: Set<string>, guardados?: Map<string, string>): string
export function espera(tool: string, U: Set<string>): boolean

export function notasDe(texto: string): string[]
export function esRegla(cabeza: string): boolean
export function plegarMemoria(texto: string, reglas: Set<string>, idioma?: 'es' | 'en'): string
export type Listas = Partial<Record<'deferred_tools_delta' | 'agent_listing_delta' | 'skill_listing', string>>
export const LISTAS: Record<keyof Listas, RegExp>
export function paraFijar(tipo: keyof Listas, t: string): string
export function sumar(lista: string, t: string): string
export function textoFijo(listas: Listas, tools: readonly string[]): string
export function diferencia(tipo: keyof Listas, fija: string, t: string): string
export function cambioMucho(fijas: Listas, vivas: Listas): boolean
