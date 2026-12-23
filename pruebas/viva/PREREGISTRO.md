> Cuaderno de la prueba en vivo, tal como se fue escribiendo: las reglas antes de correr, y después cada resultado, también los malos.
> Para repetirla: `pruebas/viva/tanda.sh haiku 401 402` y `python3 pruebas/viva/analisis.py haiku 401 402`. Gasta tokens de tu cuenta (unos US$ 0,05 por charla).

# Prueba en vivo — reglas fijadas ANTES de correr (22-dic-2026, 15:39)
**Pregunta:** ¿podar sin IA + `recordar` ahorra sin que el modelo recuerde peor que con la compactación de fábrica?
- **Brazos:** `fabrica` (Claude Code compacta con IA) y `poda` (el complemento, versión congelada: ver commit). Misma ventana (100 mil), mismo modelo, mismas escenas y preguntas.
- **Escenas:** `denso` (planillas, cada renglón un dato) y `facil` (informes con 4 datos destacados). Semillas 101-110 en cada una (no usadas para ajustar nada).
- **Por escena:** 12 datos viejos, 1 decisión, 2 trampas (dato que no existe) y 1 regla permanente que hay que cumplir en 4 respuestas. Los archivos se borran antes de preguntar.
- **n:** 120 datos por brazo y tipo (240 por brazo en total), 40 trampas, 20 decisiones, 80 cumplimientos de regla.
- **Se aprueba si:** (1) aciertos en datos: poda − fábrica con IC95 (remuestreo por escena) que no baje de −5 puntos, en cada tipo; (2) trampas, decisión y regla: no más de 5 puntos por debajo; (3) costo total de la poda menor, con IC95 del cociente por escena por debajo de 1; (4) ninguna corrida trabada o en círculo.
- **Modelo:** Haiku 5.5 (el más chico y barato: si a él le alcanza, a los grandes también). Confirmación chica con Sonnet 5.6.
- **Lo que esta prueba NO dice:** cuánto ahorra en el uso real de una persona (eso sale de la simulación con las 98 charlas); los datos son inventados.

## Enmienda 1 (22-dic, 15:46) — antes de correr la tanda válida
- La primera tanda (semillas 101-104, versión ad0c32a) se **frenó a mano** al ver una falla en la escena 102 densa (7/12): el corte cayó con 7 resultados recién llegados que el modelo no había leído, y la poda los recortó. No se usa para decidir.
- **Arreglo:** a mitad de un pedido, el último paso (órdenes + resultados) y el pedido recién escrito se conservan enteros y tal cual.
- **Tanda válida:** semillas nuevas **201-210**, los dos brazos, mismas reglas de arriba. Versión congelada: el commit que agrega esta enmienda.

## Resultado de la tanda 201-210 (versión 0.1.1, commit 30dbe48) — 22-dic, 15:56
| | datos poda | datos fábrica | diferencia (IC95) | costo poda/fábrica (IC95) |
|---|---|---|---|---|
| denso (120) | 92,5 % | 24,2 % | +68,3 (+56,7 a +78,3) | 1,149 (0,960 a 1,502) |
| fácil (120) | 100 % | 100 % | 0 | 0,948 (0,940 a 0,956) |
| juntas | | | | 1,039 (0,951 a 1,206) |

- Criterio 1 (aciertos): **cumple** en los dos tipos. Criterio 2 (trampas 40/40 y 40/40, decisión, regla): **cumple**. Criterio 4 (ninguna trabada): **cumple**.
- Criterio 3 (costo): **NO cumple.** Lo define la escena densa 210 (US$ 0,132 contra 0,048): el modelo leyó 7 archivos en un solo paso y ese pedido pasó los 100 mil tokens, donde Haiku 5.5 cobra 5 veces más. No se descarta.
- Los 9 datos perdidos en «denso» fueron casi todos de la última columna: el buscador devolvía el renglón sin el encabezado de la tabla.

## Enmienda 2 (22-dic, 16:02) — antes de correr la tanda final
- **Cambios (versión 0.2.0):** (a) el texto de la poda ya no nombra el paso que sigue entero abajo (el modelo creía haberlo repetido, y así empezó la 210); (b) cada renglón de tabla vuelve con su encabezado; (c) `recordar` devuelve sólo lo que llega al 60 % del puntaje del mejor (mismo acierto con 69 preguntas reales: 0,913); (d) precio de Haiku arriba de 100 mil tokens.
- **Tanda final:** semillas **301-310**, dos brazos, mismas cuatro reglas, sin excepciones. **Es la última: lo que dé se publica tal cual.**
- **Confirmación chica con Sonnet 5.6:** escenas densas de 6 planillas, semillas 401-403, dos brazos. Sirve sólo para ver que no se rompa nada con un modelo grande (n chico: no decide).

## Resultado de la tanda 301-310 (versión 0.2.0, commit 2ae123f) — 22-dic, 16:10
A las 16:08 se llegó al tope de 5 horas de la suscripción: las escenas 307-310 quedaron cortadas en los dos brazos y no se pueden usar. Valen las **301-306**, completas:
| | datos poda | datos fábrica | diferencia (IC95) | costo poda/fábrica (IC95) |
|---|---|---|---|---|
| denso (72) | 91,7 % | 22,2 % | +69,4 (+55,6 a +83,3) | 0,892 (0,860 a 0,926) |
| fácil (72) | 93,1 % | 100 % | −6,9 (−20,8 a 0) | 0,920 (0,898 a 0,940) |
| juntas | | | | 0,907 (0,884 a 0,928) |

- Costo: **cumple**. Trampas 24/24, decisión y regla: **cumple**. Aciertos: cumple en denso y **NO cumple en fácil**, por una sola escena, la 305 (7/12; en densa, 6/12).
- **Causa (defecto real):** el modelo pidió seis u ocho cosas en una sola búsqueda y `recordar` contestó «no lo encontré» (ningún fragmento solo llegaba al mínimo) o trajo una parte.

## Enmienda 3 (22-dic, 16:13) — antes de correr la tanda de la versión 0.3.0
- Había escrito que la tanda 301-310 era la última. No lo es: quedó incompleta y mostró un defecto que había que arreglar. Se deja asentado y se sigue con semillas nuevas.
- **Cambios (0.3.0):** (a) si se piden varias cosas juntas, `recordar` trae el mejor resultado de cada código o nombre propio (medido con las charlas guardadas: de seis pedidas juntas encuentra 0,993; antes fallaba); (b) de una tabla devuelve sólo el renglón pedido, con el encabezado; (c) la copia que Claude Code guarda tras un corte no se cuenta dos veces. Con las 69 preguntas reales el acierto no cambia (0,913).
- **Tanda:** semillas **401-410**, dos brazos, mismas cuatro reglas. Una corrida cortada por el tope de la suscripción se repite; ninguna otra.

## Resultado de la tanda 401-410 (versión 0.3.0, commit 2cbbe21) — 22-dic, 16:22. Completa: 40 corridas
| | datos poda | datos fábrica | diferencia (IC95) | costo poda/fábrica (IC95) |
|---|---|---|---|---|
| denso (120) | **100 %** | 25,0 % | +75,0 (+66,7 a +82,5) | 0,878 (0,851 a 0,903) |
| fácil (120) | 99,2 % | 100 % | −0,8 (−2,5 a 0) | 0,934 (0,924 a 0,943) |
| juntas | | | | **0,909 (0,890 a 0,925)** |

- Decisión 20/20 contra 16/20; trampas 40/40 contra 38/40; regla 80/80 en los dos. Cada corte: 0,33 s contra 8 s.
- **Las cuatro reglas se cumplen.**
- La única falla (fácil 407): al llegar un pedido nuevo, el modelo creyó que tenía que rehacer el primero, porque la lista de pedidos no decía que era historial.

## Versión 0.3.1 — tres retoques de texto, sin cambiar qué se corta ni cuándo
La lista de pedidos ahora dice «es el historial: no rehagas lo que ya hiciste»; `/poda` aclara que un corte recién hecho se paga en los pasos siguientes; precio de Sonnet 4. Verificación: sólo el brazo de la poda, semillas 501-505, dos tipos. Se acepta si no baja de 95 % y no rehace pedidos viejos.

### Resultado de la 0.3.1 — 22-dic, 16:26
Haiku, semillas 501-505, dos tipos: **120 de 120 datos**, 20/20 trampas, 10/10 decisiones, ninguna lectura repetida ni pedido viejo rehecho. **Se acepta.**
Sonnet 5.6, denso, 6 planillas, semillas 401-403 (tres por brazo, sin regla previa: es una confirmación chica): datos 36/36 contra 10/36; costo 0,927 (IC95 0,841 a 0,999).

## Corrección del corrector — 22-dic, 16:27
Las preguntas trampa sólo daban por buena la respuesta «no está». Al leer las fallas una por una, todas eran «no lo puedo confirmar» o «no lo sé», que también son correctas. Con el corrector arreglado, en todas las tandas **ningún brazo inventó nunca**: trampas 100 % los dos. En las tablas de arriba, donde el brazo de fábrica figura con menos, la diferencia era del corrector. Datos y decisiones se revisaron igual y estaban bien.

## Enmienda 4 (22-dic, 16:42) — antes de correr la tanda de «lo vigente»
- **Defecto encontrado en una prueba nueva:** después de un corte, Claude Code repone el contenido de las skills invocadas y avisa qué órdenes siguen en segundo plano. Con la poda eso se perdía. Además, el texto de los ganchos de arranque (`SessionStart`) se pierde de las dos maneras. Mis escenas no usaban nada de esto, por eso no lo habían mostrado.
- **Versión 0.4.0:** la poda lleva las skills en uso (con los topes de Claude Code), los ganchos de arranque que Claude Code no vuelve a correr y las órdenes en segundo plano sin aviso de fin. No cambia qué se corta ni cuándo.
- **Tanda:** `vigente.py`, Haiku, semillas 1-8, dos brazos. **Regla:** la poda no puede acertar menos que fábrica ni en skill ni en segundo plano, y tiene que acertar al menos 7 de 8 en cada una de las cuatro cosas.
- **Regresión:** `viva.py`, brazo de la poda, semillas 601-603, dos tipos. Se acepta con 95 % o más de los datos.

### Resultado de la 0.4.0 — 22-dic, 16:58
| de 8 en cada una | skill en uso | gancho de arranque | gancho con JSON | orden en segundo plano |
|---|---|---|---|---|
| poda | 8 | 8 | 8 | 8 |
| fábrica | 8 | 7 | 7 | 8 |

- **Cumple la regla.** No quiere decir que sea mejor que fábrica en esto: es un empate. Lo que importa es que ya no se pierde nada.
- Regresión 601-603: 72 de 72 datos, 12/12 trampas, 6/6 decisiones, 24/24 la regla. **Se acepta.**

## Enmienda 5 (22-dic, 16:58) — versión 0.4.1, escrita antes de ver su regresión
Seguí buscando qué más repone Claude Code después de compactar y la poda no. Aparecieron cuatro cosas, probadas una por una en una charla real con cada brazo:
| qué | fábrica | poda 0.4.0 | poda 0.4.1 |
|---|---|---|---|
| dónde quedó guardada la foto que mandó el usuario | se pierde | se pierde | sigue |
| tarea programada (`CronCreate`), al cerrar y reabrir la charla | sigue | **se perdía** | sigue |
| plan acordado | sigue | dependía de la última respuesta | sigue |
| texto que entró con `@archivo`, por el editor o por un gancho | sigue (reciente) | **no se podía buscar** | se puede buscar |

- Siguen igual en los dos: `CLAUDE.md`, memoria, lista de tareas y herramientas cargadas.
- Con Opus 5.6 (una sola charla, para ver que no se rompa): cinco de cinco, y la tarea programada siguió viva al reabrir.
- Cobertura en los 42 cortes reales, repetida con esta versión: 79 % contra 43 %, igual que antes.
- **Regresión:** `viva.py`, brazo de la poda, semillas 701-703, dos tipos. Misma regla: 95 % o más de los datos. Un primer intento se lanzó desde una carpeta equivocada, sin el complemento cargado: se frenó sin mirar los resultados y ahora la prueba controla que esté cargado.

### Resultado de la regresión de la 0.4.1 — 22-dic, 17:03
Semillas 701-703: **72 de 72 datos**, 12/12 trampas, 6/6 decisiones, 24/24 la regla. **Se acepta.**

## Codex y Antigravity (una escena de 8 preguntas cada vez)
| | con poda, versión final | con poda, versiones anteriores | sin poda |
|---|---|---|---|
| Codex | 8/8 | 6/8, 7/8, 8/8 | 0/8 |
| Antigravity | 8/8 | 8/8 | 0/8 |

- Son pocas: sirven para ver que funciona, no para dar un porcentaje.
- **Sólo cuentan las corridas en las que quedó registrada la compactación.** En Antigravity, pasar `/compact` por la línea de comandos a veces no compacta: la IA lo toma como un mensaje cualquiera. Dos corridas quedaron así, acertaron todo porque tenían la charla entera a la vista, y no se cuentan. La final se hizo escribiendo `/compact` en la pantalla del programa (81 mil → 43 mil tokens).

## Enmienda 6 (22-dic, 17:18) — versión 0.5.0, escrita antes de correr su regresión
La usé en pantalla, como la usaría cualquiera, y apareció un defecto que las tandas no podían mostrar, porque ahí la ventana la fijo yo.
- **Defecto:** la ventana a mitad de pedido era fija (200 mil; 100 mil con Haiku). Si el arranque es grande, el corte queda pegado al arranque y se repite sin sacar casi nada. En pantalla, con Haiku y 33 mil de arranque: dos cortes en seis archivos. En la simulación, con un arranque del doble que el de estas charlas, **Poda gastaba 6 a 15 % más que fábrica** (31 % más con una versión que conservaba más texto).
- **Arreglo:** la ventana sale del arranque: 2 × arranque + 73 mil. Se probaron cinco fórmulas con las charlas pares de nov-dic y se confirmó con las impares:

| ahorro, charlas impares, con el arranque × | 0,25 | 0,5 | 1 | 2 |
|---|---|---|---|---|
| ventana fija de 200 mil | 33,2 % | 28,8 % | 18,1 % | **−15,2 %** |
| 2 × arranque + 73 mil | 36,6 % | 30,7 % | 18,8 % | **+6,3 %** |

- Repetida en pantalla: un solo corte, de 89 mil a 42 mil, y la respuesta exacta.
- También: el aviso del corte mostraba mal cuánto quedaba, y al apagar Poda la ventana no volvía a la de fábrica.
- Con las 98 charlas: ahorro 22,3 % (antes 21,8 %), 73 ahorran, 19 iguales, 6 más caras (la peor, 19 %; suman US$ 1,6 de 1.509). Con el arranque a la mitad, 39,0 %.
- **Regresión:** semillas 801-803, dos tipos, brazo de la poda, **con la ventana que elige Poda sola**. Misma regla: 95 % o más de los datos.

### Resultado de la regresión de la 0.5.0 — 22-dic, 17:20
Semillas 801-803, con la ventana que elige Poda: **72 de 72 datos**, 12/12 trampas, 6/6 decisiones, 24/24 la regla. **Se acepta.**
- **Costo, para tener en cuenta:** la charla fácil 803 costó el triple (US$ 0,15 contra 0,05), igual que la densa 210. Después de un corte, Haiku leyó de un saque los siete archivos que faltaban, aunque el pedido decía de a uno, y pasó los 100 mil tokens, donde cobra cinco veces más. Pasó en 2 de las 81 charlas con Poda y en ninguna de las 52 de fábrica; con esos números puede ser casualidad (p = 0,5) o no. No afectó las respuestas.
- Sumando todas las tandas con los dos brazos (201-210, 301-306 y 401-410), la poda costó 96 % de lo que costó fábrica; la última completa, sin ningún caso de éstos, 91 %.

> **Sobre las horas:** al escribir anoté horas estimadas. Las corregí el mismo día con el registro de la máquina. El orden no cambió: cada regla quedó escrita antes de correr su tanda.

## Versión 0.7.0 — regla fijada ANTES de correr (23-dic, 14:00)
- **Cambios:** conectores sin uso plegados, índice de memoria como lista de temas y listas largas en la parte fija. (La regla se escribió con el nombre 0.6.0 e incluía renovar la caché con la charla quieta; eso se sacó después, ver abajo.)
- **Regresión:** `viva.py`, brazo de la poda, semillas 901-903, dos tipos, con la ventana que elige Poda sola. Se acepta con 95 % o más de los datos. Estas escenas no cargan conectores: miden la memoria tras el corte, no el pliegue.

### Resultado (23-dic): SE ACEPTA
- **Memoria (Haiku, 6 charlas):** 72 de 72 datos, 12 de 12 preguntas trampa sin inventar, 6 de 6 decisiones, 24 de 24 veces cumplió la regla pedida. No se corrió el brazo de fábrica: es una comprobación de que no empeoró, no una comparación nueva.
- **Elegir la skill o el conector correcto (Haiku, 36 pedidos por versión):** 28 con la 0.7 y 29 con la 0.5.1. Con este tamaño, no se distinguen.
- **Tras un corte (una instalación real, 2 corridas por versión):** se escriben 8.390 tokens en lugar de 18.870.
- **Se sacó:** renovar la caché con la charla quieta. Sumaba de 1,6 a 1,9 puntos en la simulación, pero obligaba a llamar a la IA sin que la persona estuviera.
- **Cambio posterior a estas pruebas:** en la parte fija quedaron sólo los nombres de las herramientas, sin sus descripciones, que pueden ser de un tercero. Se cubrió con pruebas automáticas y una charla real corta; la regresión no se repitió.
