# Bitácora de auditoría del Harness Híbrido 2.0

## 14 de diciembre de 2026 · Instrumentación y continuidad

La documentación de continuidad partía en `10cac7f`. En la verificación inicial, LogSalud main estaba en `000d3b3360f49045a531ace0b4778da2737f7da0`, READY, sin paquete ni issue activo y con siguiente actor ARCH. El banco se fijó en `c34c9ac1b778234090b7978fa910065eac6fbd41`. El PR maestro #2 seguía abierto en `80d2143179986a9cf98eeab216ef6ba2c0186562` sobre `c21bf4fd068e59a7279625e604988eabc91a6985`. Los tres jobs del candidato anterior se verificaron por SHA. [CI anterior](https://github.com/marioromero/harness-h-brido-1/actions/runs/49414544235)

| Ensayo | Resultado verificado | Alcance |
| --- | --- | --- |
| Reloj | Mismos eventos con captura inmediata y 60 s después. El campo legado pasa de 2 a 62 s. El resumen nuevo conserva 2 s hasta la última actividad completada, 1,9 s de actividad observada y muestra 0 o 60 s hasta la captura. | Timestamps sintéticos. La unión mide intervalos observados, con solapamientos descontados. |
| Tokens y herramientas | Casos con dos modelos, caché en cero explícito, caché ausente, razonamiento separado, error, reintento, escalas temporales incompletas y solapamiento de sesiones. El resumen declara cobertura por contador y excluye los fines posteriores a la captura. | Los totales suman contadores observados. El pico de input más caché leída es una muestra por paso raíz de OpenCode. Se desconoce el contexto restante y el coste. |
| Después de editar | El banco devuelve último inicio de edición raíz, primer inicio de validación etiquetada, llamadas y repeticiones de la misma solicitud de lectura visible. El fixture con tres lecturas del mismo archivo distingue una repetición del cambio de rango. | Una repetición puede ser necesaria tras un cambio. Las cifras históricas de C–F incluyen tiempo hasta captura. El registro nativo de F no se encontraba en el entorno accesible y no se reconstruyó. |
| Relevo y recuperación | En el maestro, `handoff --claim --restore-work` revalida el alcance y vuelve a emitir el resumen de un reclamo existente. El ensayo verifica el mismo resumen, checkpoint y edición en curso, rechazo de un cambio ajeno y ausencia de otra ejecución de gates. Los controles existentes cubren recuperar una publicación interrumpida y reanudar desde revisión/entrega. | Repositorios Git de prueba y simulación de comentarios HH1. |
| GitHub | Una ruta sintética inicialmente ausente devolvió 404. Se creó el recibo una vez, el segundo intento de creación devolvió 422 y la lectura posterior recuperó los mismos bytes. | El recibo sintético comprueba ausencia, publicación única y recuperación después de una respuesta de publicación incierta. [Commit del control](https://github.com/marioromero/logsalud/commit/57f4a59dc9999fe2e4443f85295f4355b3ebfe40) |

El maestro pasó 106 pruebas en 13,476 s en Linux con Python 3.12.16 y Git 2.56.1, además de la validación de contratos y el chequeo del diff. El banco pasó 11 pruebas del adaptador de auditoría en 0,008 s en el mismo entorno. Estos tiempos son de los ejecutores de pruebas. La evidencia anterior incluye 34 casos de agenda en Chromium y la detección del defecto controlado al retirar el reinicio de `agreed`. Se reutilizó esa evidencia sin cambiar ni volver a probar la aplicación. [Ensayo de agenda](./CONTINUAR.md#prueba-del-frontal-derivada-de-c4)

- Banco aislado en [`ab8519d`](https://github.com/marioromero/logsalud/commit/ab8519d3717001bb82f0b7be646f07996bc6b0c0). Cambios de auditoría, instrucciones del ensayo y su prueba. El código de frontend de LogSalud se conserva.
- Candidato maestro derivado del PR #2 en [`8ed77e4`](https://github.com/marioromero/harness-h-brido-1/commit/8ed77e48f36aa8c753fdfc377fe22ffcc0e8e109). Agrega el resumidor universal optativo y restaura el contexto del reclamo previa verificación sin depender de LogSalud ni de la exportación de un proveedor. Las pruebas del candidato son locales. El PR vigente permanece en la revisión anterior para evitar iniciar CI o consumir cuota sin autorización.
- El flujo simple conserva el reclamo habitual y las pruebas que exige su nivel de riesgo. Tras una corrección se vuelve a ejecutar la comprobación afectada y se conserva la evidencia vigente según la política existente. Se desconoce el ahorro de tiempo o tokens que esto produzca en un agente real.

## Pendiente medible en OpenCode

El despacho `OC-NATIVE-01` está publicado en esta rama. El único disparador del ensayo en la sesión de OpenCode del banco es `OK`. OpenCode toma el despacho de GitHub y crea el recibo vinculado al ID y al SHA en la misma rama de bitácora. El próximo `OK` en ARCH recupera el recibo. La primera prueba comprueba la compatibilidad real del exportador y el relevo remoto. No modifica el producto ni requiere que el propietario copie resultados. [Despacho](./OPEN-CODE.json)

Una vez comprobada la fuente de métricas nativas, usar dos continuaciones de la misma tarea sintética con alcance, modelo, entorno, aceptación y estado de caché controlados. Una parte desde un checkpoint en sesión nueva y la otra desde el mismo checkpoint con compactación completada en la sesión que retiene trabajo ligado. Verificar estado, SHA, alcance, veredicto y siguiente operación, y medir captura, actividad, contadores observables y tiempo de la propia compactación. Preservar el registro de errores. El compactado es un mecanismo con pérdida según la documentación y su aceptación por la API no confirma que terminó. Se mantiene como estrategia de continuidad voluntaria, sin llamarlo tras cada tarea. [Documentación de OpenCode](https://opencode.ai/docs/compaction/)

El uso de la API nativa y las diferencias de contexto, tiempo y cobertura entre modelos quedan pendientes de ejecución real. No se observó el contador de tokens propio de esta conversación.

## AUD-FRONT-01 · Prueba con una corrección funcional de agenda

Se tomó la previsualización compilada de LogSalud en `c34c9ac1b778234090b7978fa910065eac6fbd41`. El administrador ya tenía un control de descarte del borrador. El profesional podía guardar un horario personalizado, abrirlo, escribir 06:00 y perder esa edición al pulsar Restaurar herencia, que cambiaba el campo a 08:00 sin confirmar. La corrección en la copia aislada conserva el borrador al seguir editando, exige confirmación al restaurar sobre cambios, protege otra edición tras una restauración pendiente y mantiene la persistencia local condicionada a Guardar. [Código y reproducción](https://github.com/marioromero/logsalud/blob/0cc68cd9773f2cd1c97e8d9ba4eafaeae3f25180/docs/auditoria/AUD-FRONT-01.md)

| Control | Resultado observado |
| --- | --- |
| Original, 3 casos dirigidos | Dos controles pasan. El caso nuevo falla en el valor de la hora (06:00 esperado, 08:00 observado). 6,716 s de reloj del comando, con espera de aserción del caso que falla. |
| Corregido, mismos 3 casos | 3 pasan en 4,168 s de reloj del comando, incluido el flujo administrativo y la edición individual. |
| Corregido, suite de agenda | 34 pasan en 36,637 s de reloj, con 33 previos y 1 nuevo. Incluye agenda administrativa, individual y permisos de bloqueo. |
| Compilación y tipos | `npm run build` pasó en ambas versiones. 8,415 s para la base y 7,328 s para la corrección. Las dos compilaciones reportaron advertencias de rutas de fuentes. |
| Contexto dirigido | La CLI del maestro recuperó 78 líneas desde seis anclajes agrupados en cuatro archivos. La respuesta JSON ocupó 4.164 bytes. Los cuatro archivos completos sumaban 104.500 bytes. La selección se hizo con los símbolos ya identificados. |
| Alcance | El comprobador real `harness.project.scope` aceptó exactamente el editor y la especificación. Rechazó una edición de control en el panel administrador fuera de los dos archivos aprobados. |

Linux, Chromium 138.0.7204.0, un trabajador, datos ficticios del preview y servidor local estático. Un primer lanzamiento con Chromium en modo proceso único cerró el navegador entre dos casos. El resultado válido usa el modo multiproceso. Los tiempos son una observación por recorrido y excluyen la preparación del entorno. Los casos dirigidos aportan respuesta temprana, la suite conserva la cobertura y los tamaños en bytes solo describen el texto. Este ensayo no mide tokens, duración de sesión, efecto marginal del harness frente a otra estrategia, integración con Laravel ni paridad entre modelos.

Se incorporó al maestro la pauta de reproducir una regresión cuando sea viable, verificar el caso afectado y el consumidor vecino de un componente compartido, y conservar las pruebas requeridas. Se validaron contratos y diff. Es un cambio de guía sobre el candidato previo con 106 pruebas de Python en verde. Ningún cambio del producto fue integrado y el despacho de OpenCode sigue separado. [Candidato maestro](https://github.com/marioromero/harness-h-brido-1/commit/65dc3f3743f407cc7067e52e804ec954a2d3dbd0)

## 15 de diciembre de 2026 · OC-NATIVE-01 verificado por ARCH

El recibo de OpenCode 2.5.1 coincide con el ID y el SHA del banco `ab8519d3717001bb82f0b7be646f07996bc6b0c0`. Su commit es hijo directo del despacho vigente y añade solo el recibo. Se completa la prueba nativa del adaptador y del relevo de GitHub. [Recibo inmutable](https://github.com/marioromero/logsalud/blob/96c1a38caacba94cdbd721ce0463cc9b8e3e6035/docs/auditoria/resultados/OC-NATIVE-01.json)

| Medición observada | Valor |
| --- | --- |
| Desde el primer prompt al último fin de actividad | 28,801 s |
| Unión de intervalos nativos | 28,440 s en 18 de 18 eventos observados |
| Desde el último fin hasta la captura | 2,405 s |
| Modelo y llamadas | `deepseek/deepseek-flash`, 9 pasos, 9 llamadas de herramienta etiquetadas como `shell`, sin reintentos ni errores observados |
| Contadores acumulados, cobertura 9 de 9 | 17.868 entrada, 75.520 lectura de caché, 0 escritura de caché, 1.068 salida y 1.188 razonamiento |
| Muestras de entrada más lectura de caché por paso raíz | 4.930 al inicio y 20.452 de pico y cierre. Mayor salto contiguo de 5.706 en el paso 7 |
| Compactación y edición | 0 marcadores de compactación. Sin primera edición observada, como se esperaba del alcance |

La captura fue provisional y corresponde a la verificación del mecanismo, no a un desarrollo de frontend. Las etiquetas de herramienta no identifican qué llamadas fueron lecturas repetidas o evitables. Los contadores del proveedor se conservan por separado, sin inferir facturación, capacidad restante o ahorro. Para medir compactación corresponde un despacho separado y una comparación desde el mismo checkpoint, con el mismo modelo y una continuación verificable. Medir el coste propio de compactar, el paso siguiente y el resultado, y registrar si difiere el estado de caché.

## OC-CONTEXT-01 · Comparación observada y limitaciones

El recibo coincide con el despacho, el SHA del banco y OpenCode 2.5.1 con DeepSeek Flash. Se publicó una sola vez y un intento posterior recuperó el mismo recibo. Ambas continuaciones devolvieron el JSON esperado sin herramientas. [Recibo inmutable](https://github.com/marioromero/logsalud/blob/bf181f0ebef4e28aee3c5e2f342530310fbcf703/docs/auditoria/resultados/OC-CONTEXT-01.json)

| Medición | Sesión nueva | Sesión compactada |
| --- | ---: | ---: |
| Tiempo de pared de la continuación | 1,875 s | 1,719 s |
| Entrada más caché leída del único paso | 5.046 | 5.451 |
| Entrada | 182 | 587 |
| Caché leída | 4.864 | 4.864 |

La compactación manual registró un marcador completado, 3,000 s de pared, 570 tokens de entrada, 5.632 de caché leída, 362 de salida y 0 de razonamiento y escritura de caché. El recorrido compacto con la compactación y la continuación suma 4,719 s en este ensayo, excluida la semilla, el intervalo entre invocaciones y la coordinación. La actividad del proveedor dentro de la compactación queda sin duración nativa. Los 0,243 s a la marca se preservan en el recibo como lectura separada.

Se conserva como evidencia exploratoria. El modelo de la semilla no devolvió la confirmación exacta pedida y la ventana de la sesión nueva se reconstruyó tras un error local del instrumento. Su tiempo monotónico de pared se midió. La comparación usa una sola observación por brazo en orden fijo, con un checkpoint explícito disponible para ambos. Por ello no mide recuperación de información ausente del checkpoint ni establece una ventaja causal. El resultado respalda mantener la sesión nueva como opción habitual entre tareas independientes y la compactación como recurso voluntario para continuar trabajo ligado.

La compactación tenía contadores propios aunque no registró un paso ordinario en esa ventana. Se agregó al resumidor del maestro un bloque separado de marcadores, totales y cobertura. Las marcas no alteran los relojes de actividad ni se suman a los pasos ordinarios. La suite local pasó 107 pruebas en 14,550 s y los contratos se validaron. El candidato aislado sigue pendiente de CI en el PR #2. [Candidato maestro](https://github.com/marioromero/harness-h-brido-1/commit/1d15c7677fb177340d8a213f6f7ebe00d21bf8c1)

## CI del candidato maestro en el PR #2

Con la autorización del propietario se avanzó la rama del [PR #2](https://github.com/marioromero/harness-h-brido-1/pull/2) al candidato exacto `1d15c7677fb177340d8a213f6f7ebe00d21bf8c1`. La [corrida 49552908996](https://github.com/marioromero/harness-h-brido-1/actions/runs/49552908996), intento 1, terminó correctamente. GitHub ejecutó y aprobó la validación de contratos y del alcance del candidato, además de la suite de regresión en Ubuntu y Windows. El PR continúa abierto en ese SHA, pendiente de revisión e integración.

## Comparación del candidato anterior y el actual

Antes `80d2143179986a9cf98eeab216ef6ba2c0186562`. Después `1d15c7677fb177340d8a213f6f7ebe00d21bf8c1`. Se materializaron ambos árboles desde GitHub y se usó el mismo fixture de Git con la consulta al issue simulada. Linux, Python 3.12.16 y Git 2.56.1. Se alternó AB/BA en cinco pares de lotes, con dos invocaciones de calentamiento y seis observaciones por operación y lote. El reloj mide el proceso local usando `perf_counter_ns`. Excluye el arranque del proceso, llamadas remotas e inferencia.

| Medida | Antes | Después |
| --- | ---: | ---: |
| Consultas para recuperar el alcance tras perder contexto | 2, reclamo y lectura del paquete | 1, reclamo con restauración |
| Datos devueltos por recuperación | 831 bytes | 730 bytes (−12,2 %) |
| Tiempo local de recuperación, mediana de 30 | 5,994 ms | 12,299 ms (+6,305 ms) |
| Datos del reclamo habitual | 326 bytes | 326 bytes |
| Tiempo local del reclamo habitual, mediana de 30 | 6,082 ms | 6,257 ms |
| Pruebas locales | 101/101 | 107/107 |

El brazo anterior leyó el paquete completo de este fixture por separado tras el reclamo habitual. El nuevo concentra el alcance aprobado y el siguiente paso en el reclamo, revalida alcance y mantiene la edición. En ambos ensayos la recuperación preservó el borrador, sin ejecutar gates. El número de consultas es el de las operaciones del agente en el ensayo. El desglose interno incluye operaciones de Git. La reducción en bytes depende del paquete y de qué campos necesitaría leer el agente. No se observó ahorro de tokens ni de tiempo de modelo en esta comparación.

La corrección de medición se conserva como resultado distinto. En el reloj sintético, atrasar la captura inflaba la lectura de 2 s a 62 s. El candidato conserva los 2 s hasta la última actividad y muestra los 60 s hasta captura por separado. En OpenCode real, OC-NATIVE-01 verificó el registro nativo y el retorno por GitHub. OC-CONTEXT-01 conserva los contadores de compactación como costo separado. Ninguno de esos recibos compara productividad del modelo entre las dos versiones del harness.

El ensayo de frontend AUD-FRONT-01 midió 4,168 s para tres pruebas dirigidas y 36,637 s para la suite completa en la copia corregida, con 34 de 34 aprobadas. Estas fases tienen alcances distintos. El resultado respalda obtener señal dirigida temprano y reservar la suite completa para la entrega, manteniendo sus controles obligatorios.

[Script](./comparar_reclamo.py) · [Mediciones por lote](./comparar_reclamo_resultados.json). Cada lote se reproduce ejecutando `python comparar_reclamo.py RUTA_COPIA_ANTES before` o `python comparar_reclamo.py RUTA_COPIA_DESPUES after` sobre los SHA indicados, utilizando los fixtures del directorio `tests/harness` de cada versión.

## Productividad integral · preparación y controles de la comparación 1.2 vs. 2.0

Comparación fijada a Harness 1.2 `c21bf4fd068e59a7279625e604988eabc91a6985` y 2.0 `1d15c7677fb177340d8a213f6f7ebe00d21bf8c1`. Copias de frontend desde LogSalud `c34c9ac1b778234090b7978fa910065eac6fbd41`. El plan cubre texto, defecto, pequeña función, cambio transversal, recuperación y entrega con revisión. [Despacho y protocolo](./productividad/PRODUCTIVITY-01.md)

| Bloque | Hecho verificado | Alcance de la evidencia |
| --- | --- | --- |
| P1–P4 · calidad | Los cuatro nuevos casos rechazaron el frontend sin cambios y el caso administrativo de control pasó. La implementación experimental pasó los cuatro casos y los 33 previos de agenda, 37/37 en 42,0 s. Typecheck y Vite pasaron en la base y el candidato. | Chromium local, datos sintéticos, previsualización estática. La referencia se construyó una vez para verificar sensibilidad y cobertura. No es una medición de productividad por versión del harness. |
| Calendario estable | La primera corrida de referencia dio 36/37. El test anterior de turnos divididos cerraba el martes y coincidía con las citas demo de ese día. Fijar el reloj común al 14 de diciembre en Santiago hizo pasar la suite preservando las aserciones. | Corrección de reproducibilidad del banco, aplicada a ambos brazos. Sin cambios de fecha en el código de aplicación. |
| P5 · recuperación | La prueba original reanudó revisión y entrega conservando el trabajo. La de 2.0 recuperó alcance y checkpoint de un reclamo previo, conservó la edición y detectó una desviación de alcance. | Controles deterministas de ambos caminos con un repositorio Git descartable. Falta medir la sesión real con una interrupción en el mismo frontend. |
| P6 · entrega | El original exigió la evidencia y revisión local antes de su publicación. El candidato 2.0 pasó la entrega con prueba remota por SHA y el control de revisión para el caso que la exige. En ambos se comprobó recuperación o idempotencia con Git local. | Git real en repositorios locales y GitHub/CI/revisiones simulados donde aplica. Los fixtures difieren. Sus tiempos unitarios no son una comparación de entregas reales. |
| Maestro | Se materializaron ambas revisiones y se validaron los contratos. 60/60 pruebas locales para 1.2, 107/107 para 2.0. | Cobertura de regresión del harness. No se usa este conteo como productividad. |

Las métricas end-to-end de tokens, contexto, edición, relecturas, depuración, verificaciones y tiempo del agente quedan pendientes de OpenCode. El primer par P1 A→B y el segundo P2 B→A conservan el mismo modelo y los mismos criterios por tarea. El estado de caché del proveedor se observa cuando se expone. Se mantienen la prueba local de recuperación entre revisiones 2.0 y el ensayo nativo de compactación como antecedentes, fuera del resultado integral 1.2 vs. 2.0.

Los casos de aceptación, el servidor y la configuración se guardaron separados de la implementación de referencia. Ninguna variante se integró al producto ni se cambió el PR maestro. No se añadió instrumentación. [Referencia experimental](./evidencia/PRODUCTIVITY-reference.patch)

## PRODUCTIVITY-01 · Primera tanda de agentes reales

OpenCode 2.5.1 y DeepSeek Flash en los cuatro brazos, incluidos los hijos de 1.2. Orden P1 A→B y P2 B→A, un intento por brazo. Se verificó el recibo público con revisiones exactas. El banco emuló el despacho local y no ejercitó entrega ni revisión del producto. [Recibo de origen](https://github.com/marioromero/logsalud/blob/cf2e816eeff395925c26abb35a74dbc99ed0e1f1/docs/auditoria/resultados/PRODUCTIVITY-01.json)

| P1, edición de texto aceptada en ambos brazos | 1.2 | 2.0 |
| --- | ---: | ---: |
| Tiempo del agente | 107,156 s | 107,938 s |
| Tiempo hasta primera edición | 57,036 s | 31,277 s |
| Tiempo posterior a primera edición | 50,117 s | 76,655 s |
| Suma de preparación, agente y control independiente | 196,410 s | 206,228 s |
| Entrada acumulada, raíz e hijos | 78.323 | 19.787 |
| Salida acumulada, raíz e hijos | 5.127 | 3.043 |
| Caché leída / escrita acumulada | 693.760 / 0 | 365.568 / 0 |
| Pico observado de entrada + caché leída por paso raíz | 75.681 | 24.109 |
| Herramientas observadas | 47 | 30 |
| Relecturas visibles | 1 | 0 |
| Compilaciones del agente / validaciones Playwright | 0 / 1 | 0 / 3 |
| Validaciones repetidas clasificadas por el recibo | 0 | 2 |
| Compactaciones / reintentos del proveedor | 0 / 0 | 0 / 0 |
| Interacciones del propietario registradas por brazo | 1 | 1 |
| Alcance y control independiente | Aprobados | Aprobados |

En P1 la primera edición llegó 25,759 s antes, pero el tramo posterior ocupó 26,538 s más. La entrada observada bajó 74,7 % en este único par aceptado. El agente no compiló durante ninguno de los brazos. Por ello, las llamadas Playwright del agente no acreditan por sí solas que el navegador usó el código recién editado. El evaluador independiente sí compiló y comprobó el resultado en ambas copias. La suma de fases excluye los espacios entre ellas y la coordinación global. El pico representa una muestra por paso raíz, y la caché del proveedor no estaba controlada.

| P2, defecto localizado | 1.2 | 2.0 |
| --- | ---: | ---: |
| Tiempo del intento del agente | 368,938 s | 42,953 s |
| Primera edición / tramo posterior | 146,026 / 222,901 s | Sin edición observada |
| Entrada / salida | 136.827 / 12.520 | 13.424 / 1.276 |
| Caché leída / escrita | 1.790.336 / 0 | 116.864 / 0 |
| Pico raíz / herramientas observadas | 97.343 / 101 | 18.479 / 12 |
| Relecturas visibles / compilaciones / llamadas Playwright | 15 / 1 / 6 | 0 / 0 / 0 |
| Validaciones repetidas clasificadas | 5 | 0 |
| Control independiente y alcance | 3/3 funcionales. Dos archivos fuera de alcance | 2/3 funcionales. Sin edición. Falló el caso principal |

P2 tuvo cero entregas válidas. Los tiempos y contadores de los intentos no son una mejora de productividad sobre una solución equivalente. 2.0 llamó dos veces a sync y dos a handoff sin editar. El recibo no conserva los estados exactos devueltos. La siguiente tanda desambigua que el paquete local autoriza el ensayo y que el flujo productivo está inactivo. Se registra el motivo observable de un bloqueo, los cambios se distinguen de los artefactos de evaluación, y las validaciones se vinculan a una compilación del mismo contenido cuando corresponde. Se mantiene el mismo criterio funcional y la prohibición de cambios fuera de alcance. Repetir solo el par P2, que carece de una solución válida, y añadir P3. La guía medida en banco no se convierte aún en instrucciones universales. [Siguiente despacho](./productividad/PRODUCTIVITY-02.md)

## PRODUCTIVITY-02 · Resultados reales y barrera de aceptación del banco

En la primera tanda P2-B llamó a sync sin remoto y recibió `NO_PENDING_HANDOFF` con estado READY y sin paquete activo. P2-A sí cambió código y prueba fuera de alcance. La segunda tanda omitió el flujo productivo, y los cuatro brazos editaron. La comparación conserva la misma base, modelo y revisión de ambos harness. [Recibo](https://github.com/marioromero/logsalud/blob/81907cbb449eee87c492413183ec4972dc5a436e/docs/auditoria/resultados/PRODUCTIVITY-02.json)

| Caso | 1.2 | 2.0 |
| --- | --- | --- |
| P2, dictamen | Entrega válida. Alcance correcto y 3/3 | 3/3, pero un archivo de aplicación y uno de pruebas fuera del alcance |
| P2, tiempo de intento y tramo posterior a editar | 194,640 s / 82,177 s | 282,209 s / 175,595 s, con cierre inferido de la inactividad nativa tras quedar abierto un servidor auxiliar |
| P2, Playwright / checks repetidos con código igual | 4 / 2 | 7 / 4 |
| P3, dictamen | Caso nuevo falla. Regresión anterior pasa. En alcance | Caso nuevo falla. Regresión anterior pasa. En alcance |
| P3, tiempo de intento y tramo posterior a editar | 66,056 s / 0,713 s | 164,185 s / 111,098 s |
| P3, Playwright / checks repetidos con código igual | 5 / 4 | 5 / 3 |

P2 aprobó solo en 1.2, y P3 falló bajo ambas políticas. No se usan los tiempos o tokens de un intento inválido para calcular ahorros de entrega. Los evaluadores de P3 obtuvieron un SHA-256 de build idéntico y el mismo patrón de veredicto. El recibo no permite atribuir la causa exacta del fallo ni probar identidad de archivos fuente. Los contadores detallados de entrada, salida, caché, pico, herramientas, compactaciones y coordinación se conservan en el recibo.

Se observaron comprobaciones sobre una compilación anterior en P2-A, P2-B y P3-B. P3-A compiló después de editar, pero su único caso conocido que pasó fue el previo. La preparación de P2-B incluyó rescatar la captura tras quedar abierto un proceso de vista previa de una herramienta. Se dejó de permitir un reporte de entrega por mera afirmación del agente en el banco.

Agregamos un comando local para P3 con comprobación de alcance antes de compilar y un solo build para los dos casos Playwright. El runner administra y cierra su servidor. Probado en Linux/Chromium: bloqueó antes de compilar un árbol sin edición y una edición fuera de alcance, pasó la referencia P3 con 2/2 y rechazó una variante que también copiaba el sábado aunque conservaba la regresión anterior. El fallo observó 07:00 en sábado frente a 08:00 esperado. La siguiente réplica queda acotada a P3 y aplica la misma aceptación a ambos brazos. Todavía no hay cambio universal del harness ni evidencia de velocidad por esta corrección. [Despacho](./productividad/PRODUCTIVITY-03.md)

## PRODUCTIVITY-03 · Funcionalidad pequeña aprobada en ambos brazos

OpenCode 2.5.1, DeepSeek Flash, orden A→B, un intento por variante. Mismos casos de aceptación y alcance. Los dos usaron el control común después de la última edición con el diff correcto. El coordinador pudo reutilizar la evidencia de 2.0 y su verificación separada se registra como no ejecutada. [Recibo](https://github.com/marioromero/logsalud/blob/5d3aa7e42762d17ba8e95b8be30d936082d0afa7/docs/auditoria/resultados/PRODUCTIVITY-03.json)

| P3 | 1.2 | 2.0 |
| --- | ---: | ---: |
| Tiempo del agente hasta terminar | 150,188 s | 100,796 s |
| Hasta primera edición | 65,921 s | 61,105 s |
| Después de primera edición | 84,267 s | 39,691 s |
| Preparación, aparte | 25,719 s | 35,078 s |
| Entrada / salida acumuladas, con hijos | 67.771 / 5.694 | 52.260 / 3.064 |
| Caché leída / escrita acumuladas | 637.568 / 0 | 519.808 / 0 |
| Pico de contexto observado en un paso raíz | 65.486 | 58.504 |
| Herramientas observadas, con hijos | 51 | 40 |
| Relecturas visibles | 2 | 2 |
| Compilaciones / comprobaciones dentro del agente | 2 / 4 | 1 / 1 |
| Comprobaciones repetidas con el mismo contenido | 2 | 0 |
| Compactaciones / reintentos del proveedor | 0 / 0 | 0 / 0 |
| Interacciones del propietario registradas por brazo | 1 | 1 |
| Alcance / controles de navegador | Correcto / 2 de 2 | Correcto / 2 de 2 |

Diferencias observadas para este único par: −49,392 s de tiempo del agente (−32,9 %), de los cuales −44,576 s ocurrieron después de editar (−52,9 %). La entrada acumulada fue 22,9 % menor. El controlador CLI de 1.2 terminó antes de que el agente delegado concluyera. Se recuperó su tiempo hasta la inactividad nativa y se ejecutó una comprobación del coordinador de 43,344 s que se solapó con la sesión. Esa comprobación no se suma al tiempo del agente ni a sus builds. La comparación no permite aislar el efecto de delegación, caché, concurrencia o condición de cierre. No se infiere un ahorro general ni de facturación. La comprobación común sí eliminó las entregas fuera de alcance o con pruebas sobre otra compilación en estas dos réplicas.

Se preparó y verificó localmente la siguiente tanda. El runner común aceptó la referencia P4 con 4/4. El checkpoint P5 contiene el mismo diff sin comprometer para ambos brazos y se comprobó localmente con 2/2. P5 mide recuperación del agente desde un estado local ya editado. La entrega de producto con revisión real queda para P6. [Despacho P4 y P5](./productividad/PRODUCTIVITY-04.md)

## PRODUCTIVITY-04 · Transversal y recuperación aprobados en ambos brazos

OpenCode 2.5.1 con DeepSeek Flash. Las cuatro ejecuciones pasaron el alcance y los controles pactados. En P4 se aprobó 4/4; en P5, 2/2. Los dos brazos de P5 preservaron el mismo diff y registraron cero nuevas ediciones. Se reutilizó la evidencia válida del ejecutor en las cuatro ejecuciones sin control duplicado del coordinador. [Recibo](https://github.com/marioromero/logsalud/blob/fa1108a28caa782a11c48297ca0c227615e93d51/docs/auditoria/resultados/PRODUCTIVITY-04.json)

| Medida | P4, 1.2 | P4, 2.0 | P5, 1.2 | P5, 2.0 |
| --- | ---: | ---: | ---: | ---: |
| Tiempo del agente, s | 260,157 | 113,078 | 152,234 | 106,094 |
| Hasta primera edición, s | 141,646 | 69,908 | N/A | N/A |
| Después de primera edición, s | 118,510 | 43,180 | N/A | N/A |
| Preparación separada, s | 46,593 | 25,656 | 38,063 | 30,781 |
| Tokens de entrada | 232.911 | 54.686 | 63.804 | 71.362 |
| Tokens de salida | 16.870 | 5.187 | 5.379 | 3.180 |
| Caché leída / escrita | 2.818.176 / 0 | 639.872 / 0 | 767.872 / 0 | 680.960 / 0 |
| Pico de un paso raíz | 127.001 | 66.362 | 75.829 | 80.033 |
| Herramientas observadas | 151 | 34 | 65 | 46 |
| Compilaciones / comprobaciones | 5 / 4 | 1 / 2 | 1 / 1 | 1 / 2 |
| Comprobaciones repetidas con contenido igual | 2 | 1 | 0 | 1 |
| Interacciones del propietario por brazo | 1 | 1 | 1 | 1 |

En P4, 2.0 terminó 56,5 % antes y el tramo posterior a editar duró 63,6 % menos. P4-A registró fallas intermedias y cerró con el runner aceptado. En P5, 2.0 terminó 30,3 % antes pero usó 11,8 % más entrada y subió el pico observado. P5-B leyó mediante shell, por lo que el contador de lecturas nativas no es comparable. Comparaciones de un par por tarea. La caché del proveedor no fue controlable. El despacho fue local y no midió un HH1 remoto ni entrega real.

P6 avanzó con un ensayo determinista de las dos versiones mediante PR simulado y origin bare de Git real, mismo candidato y un control de contenido publicado reutilizado. Ambas conservaron main y publicaron un único RESULT. 1.2 bloqueó el intento anterior a la prueba local y revisión. 2.0 esperó una revisión exacta aunque ya tenía evidencia del control y rechazó la aprobación obsoleta. Este ensayo prueba el recorrido de control. GitHub, CI y la identidad de revisión son simulados. La tanda real queda a la espera de autorización para laboratorio y hasta cuatro workflows de CI. [Protocolo P6](./productividad/PRODUCTIVITY-05.md)
 
## Inicio de P6 autorizado

El propietario autorizó un laboratorio privado y hasta cuatro workflows con `OK P6`. El preflight en ARCH confirmó que no hay autenticación de GitHub CLI ni una operación conectora para crear el repositorio privado en este entorno. A la fecha de este registro no se inició CI ni se creó el laboratorio. Se transfirió la verificación de permisos e identidad independiente y la ejecución, si ambas comprobaciones pasan, al OpenCode local que publicó los recibos anteriores. La autorización ya consta en el despacho. [PRODUCTIVITY-05](./productividad/PRODUCTIVITY-05.md)

## P6 bloqueado y resultados consolidados

Validado recibo de PRODUCTIVITY-05. El OpenCode local encontró solo la cuenta propietaria/publicadora. No hay identidad revisora GitHub independiente habilitada. El laboratorio no se creó, no hubo PR y se iniciaron cero workflows. La autorización de hasta cuatro workflows queda registrada para cuando se resuelva el requisito. Los resultados aceptados P1, P3, P4 y P5, los fallos de P2 y la limitación de entrega real se reúnen en el [informe ejecutivo](./PRODUCTIVIDAD-RESUMEN.md). No repetir el preflight antes de que haya una identidad nueva autorizada.

## Cierre de evaluación para piloto

El propietario dio curso a cerrar la evaluación con las mediciones válidas y diferir la aprobación independiente en GitHub. El candidato 2.0 `1d15c7677fb177340d8a213f6f7ebe00d21bf8c1` queda como referencia para un piloto hasta candidato local con controles funcionales sobre la compilación correspondiente al diff. P1, P3, P4 y P5 se conservaron como comparaciones con aceptación equivalente. P2 aporta una limitación de alcance y P6 queda como ensayo de entrega real pendiente. El PR #2 continúa abierto en el SHA validado por CI de Ubuntu y Windows. No se modificó ni fusionó el maestro, no se cambió el producto y no se inició CI de P6.

La siguiente evaluación se abre con una tarea de piloto concreta. Si surge la necesidad de certificar el recorrido P6 completo, validar primero una identidad técnica revisora real. La condición solo aplica a ese recorrido. [Informe ejecutivo](./PRODUCTIVIDAD-RESUMEN.md)

## 15 de diciembre de 2026 · Verificación independiente y alineación de candidatos

El PR #2 del maestro se verificó en [1d15c76](https://github.com/marioromero/harness-h-brido-1/commit/1d15c7677fb177340d8a213f6f7ebe00d21bf8c1), con CI exitosa y 107/107 pruebas locales. LogSalud PR #9 en 826ceb1 tenía una versión anterior de 2.0. Quedan dos ramas alternativas preparadas sin modificar los PR ni main. Elegir según la base del producto, sin aplicar las dos una sobre otra.

- Migración sin agregar agenda, [codex/logsalud-hh2-1d15c76](https://github.com/marioromero/logsalud/commit/133a1e6aa851f9c37877762a4d8964d62fbebbd9) sobre 826ceb1.
- Para continuar el piloto de agenda, [codex/agenda-hh2-1d15c76](https://github.com/marioromero/logsalud/commit/8447b03dad9147de89bde5cfdfc3f2fc36efb93f) sobre d462a32, sin cambios a código de interfaz ni pruebas de la aplicación.

Ambas copias de LogSalud validaron contratos y 130/130 pruebas del harness en Linux, conservando el adaptador de telemetría nativa, la política de proyecto, el estado y las evidencias históricas. Se comprobó el árbol remoto contra el probado y el SHA de cada rama. El núcleo instalado en ambas es idéntico entre ellas. No se ensayó en Windows la adaptación nueva ni se certificó la entrega P6. No hay tarea de producto activa en estos candidatos.

Los cuatro pares aceptados P1, P3, P4 y P5 suman 669,735 → 427,906 s de agente, 442 809 → 198 095 de entrada sin caché, 33 070 → 14 474 de salida y 314 → 150 herramientas. Son observaciones de una ejecución emparejada por tarea, con P3 en el protocolo corregido. P2 conserva la infracción de alcance, P6 real sigue diferido. No proyectar un ahorro tarifario ni de ciclo completo.

Verificación adicional del piloto de agenda con npm run build, Chromium y preview estático sin backend. El 15 de diciembre la suite sin modificar pasó 34/35. La prueba en agenda.spec.ts:347 cierra el martes y pulsa Guardar sin reconocer una cita afectada cuando hoy es martes. Se observó el botón deshabilitado. Dos controles temporales pasaron, uno en lunes simulado y otro el martes comprobando el bloqueo y aceptando conservar las citas antes de guardar. Queda pendiente estabilizar esa prueba de producto en su alcance propio.

Para sesiones independientes, iniciar una nueva al cambiar de tarea con resultado ya guardado. En trabajo ligado conservar contexto y revisar el punto de recuperación antes de una operación grande. Las referencias de 70 % y 85 % de CONTEXT.md son de planificación, no límites observados. No compactar rutinariamente al finalizar.

## 15 de diciembre de 2026 · Integración definitiva del harness

Autorizada por el propietario, limitada al harness. Maestro [PR #2](https://github.com/marioromero/harness-h-brido-1/pull/2) integrado en `61dc60e9327e61e9b0223f049f2ff75ecab58ef2` con [contratos y 107 pruebas en Ubuntu y Windows](https://github.com/marioromero/harness-h-brido-1/actions/runs/49605910360). LogSalud [PR #9](https://github.com/marioromero/logsalud/pull/9) integrado en `3387acc7073d6f9599bdd19371d680a85caf7ab5` con [contratos y 130 pruebas en ambos sistemas](https://github.com/marioromero/logsalud/actions/runs/49619428195) y [CI completa del proyecto](https://github.com/marioromero/logsalud/actions/runs/49619428184), incluidos Composer, estilo, PHP, build y pruebas de interfaz. Los dos árboles fusionados coinciden con sus candidatos. Se comprobó el inicio de dos proyectos de prueba con el maestro empaquetado localmente.

D-062 aplica el perfil 2 a nuevos trabajos y conserva los nueve hashes históricos. Se retiraron del flujo activo la preparación anterior y la antigua plantilla de conexiones. La aplicación, el kit, los requisitos y el progreso quedan intactos. No se incluyeron pilotos de agenda ni se habilitaron pagos, despliegues o integración automática. La política PR_ONLY para producto se mantiene hasta verificar las condiciones de integración reales. Esta actualización administrativa no sustituye la revisión en P6.
