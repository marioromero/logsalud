# Bitácora de auditoría · Harness Híbrido y LogSalud

**Inicio del registro 14 de diciembre de 2026 · Versión 1.1 · Documento externo al software**

Esta bitácora permite auditar el rediseño del generador y las pruebas posteriores en LogSalud. No forma parte de las instrucciones de ejecución. No cargarla completa en el contexto de un agente que vaya a programar. Las secciones 3 y 10 reúnen las cifras comparables y los datos reutilizables.

## 1. Punto de partida y pregunta de auditoría

El propietario buscaba avanzar con una autorización corta («OK»), conservar la revisión proporcional al riesgo y evitar que cada cambio arrastrara el historial de los anteriores. El arquitecto define el alcance y revisa. OpenCode (OC) implementa y verifica. GitHub conserva versiones y ejecuta controles. Los pilotos locales tienen otro recorrido y se identifican por separado.

En la plantilla 1.2, incluso una corrección pequeña podía movilizar varios roles, validación local, revisión y publicación. Cada cambio legítimo podía invalidar evidencia. La demora se sentía como una sola espera, aunque editar el texto, verificar un candidato acumulado e integrar una rama eran trabajos distintos. Ese es el origen de la «bola de nieve» reportada. La hipótesis inicial de que todo el exceso provenía de las instrucciones permanentes resultó insuficiente.

El rediseño de la plantilla 2.0 permitió edición directa según riesgo, entrega por PR, consulta selectiva de contratos, reutilización limitada de evidencia y controles específicos. LogSalud conservó reglas y auditoría nativas propias. Los ensayos posteriores añadieron orientación hacia archivos, cambios de sesión y ajustes en los prompts. La política de interfaz concisa se incorporó al generador en una rama de revisión. La aplicación se usó como caso de prueba, sin convertir su tecnología o sus reglas de negocio en requisitos universales.

**Balance al corte.** El propietario considera satisfactorio el resultado visual de E/F. La constitución de una sesión ligera está documentada. El consumo crece mucho durante la exploración y también después de editar. No hay un ensayo pareado que demuestre cuánto ahorra el generador completo, ni una comparación con un modelo de pago. La revisión de cobertura al final detectó pérdidas específicas. Esta bitácora no otorga aprobación de integración, promoción de F-003 ni cierre de HH1.

### Evidencia heredada de LogSalud

Fuente secundaria para esta revisión, encargo maestro §3 y decisiones D-060/D-061. Los casos tienen alcances distintos y algunas ventanas se solapan.

| Caso | Intervención y tiempos aportados | Qué permite concluir |
|---|---|---|
| C04 | 1.339 s de actividad observada, 22 min 19 s | Antecedente de una ventana larga. Sin desglose fiable de la causa. |
| C05 | 11,5 s del implementador, 444,9 s de unión de actividad y 193,6 s de controles locales | Una edición de pocas líneas puede ser una fracción pequeña del trabajo. No sumar las tres cifras. |
| C06 | 856,5 s, 113 pasos, 175 llamadas, 11 lecturas del mismo archivo de pruebas entre roles | Indicio directo de repetición. Falta distinguir qué porciones y versiones se leyeron. |
| C07 | Revisión detectó textos fuera del alcance. Bloqueo previo a publicación. Transferencia compacta y verificación inconclusa | El control detectó un defecto real. Sin tiempos desglosados. |
| C08 | 6,609 s desde delegación a dos sustituciones, 40,461 s desde la orden a esas ediciones, 224,688 s de controles finales locales y CI adicional | Los relojes de edición están anidados. El candidato abarcaba 15 archivos previos. No es una referencia de coste íntegro de una corrección aislada. |

### Fuentes y alcance

- **Registros locales de pruebas** conservados en el espacio de trabajo, informe de entrega y código del generador. Se consultaron resultados históricos, sin presentarlos como ejecuciones nuevas.
- **Informes OC** aportados por el propietario, incluidos los textos pegados 5 y 6, snapshots y diagnósticos retrospectivos. No se dispone de los exportes nativos completos para volver a medir todas las sesiones. Las cifras conservan la precisión publicada.
- **Verificación del arquitecto** mediante revisión de GitHub, pruebas propias indicadas expresamente y cálculos derivados. El propietario realizó la evaluación de uso. La valoración visual es independiente del resultado de CI.
- **Limitación de archivos**. E y F comparten el mismo commit Git. El estado intermedio E se conoce por informe. Un diff D→F no permite decidir en cuál de las dos sesiones se eliminó una aserción.
- **Entorno OC**. Windows y PowerShell 5.1, OpenCode v2.5.1 observado en la revisión inicial. Modelo gratuito de referencia `opencode/deepseek-v4.1-flash-free`. Catálogo local de C con 200.000 tokens de contexto y 32.000 de salida máxima. No hay prueba individual del binario o configuración efectiva para cada sesión. Sin ensayo pagado. El coste cero informado no permite estimar facturación de otro proveedor.

## 2. Ensayos del generador y traslado a LogSalud

### 2.1 Regresión local

La base de la plantilla fue [c21bf4f](https://github.com/marioromero/harness-h-brido-1/commit/c21bf4fd068e59a7279625e604988eabc91a6985). El encargo identificaba 81 archivos y 60 métodos de prueba en la entrada. El entorno documentado en RELEASE.md fue Linux, Python 3.12.16, Git 2.56.1 y Node 24.24.0. Los nombres de registro identifican trazas locales, no archivos desplegados. Las corridas incluyen repeticiones y ampliaciones de la misma suite. **No sumar casos para calcular pruebas únicas.**

| Registro | Casos | Tiempo de suite (s) | Resultado y alcance |
|---|---:|---:|---|
| baseline | 60 | 9,992 | Base original correcta |
| t1 | 60 | 0,673 | 52 errores de bloqueo de ruta sensible. El tiempo corto se debe a fallos tempranos |
| t2 | 60 | 9,735 | 3 errores, dos por rutas sensibles y uno por detección de ruta de credenciales. El mensaje no demuestra una credencial expuesta |
| t3 | 60 | 10,286 | Regresión de compatibilidad correcta |
| newtests | 13 | 1,093 | Subconjunto nuevo correcto |
| full | 73 | 11,999 | Correcto |
| full2 | 73 | 11,550 | Repetición correcta |
| full3 | 77 | 11,724 | Suite ampliada correcta |
| full4 | 77 | 11,691 | Repetición correcta |
| full5 | 80 | 11,952 | 60 pruebas conservadas y 20 nuevas en la entrega |
| winlocal | 80 | 12,660 | Repetición local correcta. El nombre del registro no certifica ejecución nativa en Windows |
| porttests | 96 | 12,956 | Traslado al proyecto correcto |
| portfinal | 99 | 12,831 | Verificación ampliada del traslado correcta |
| Btests | 101 | 12,971 | Preparación del piloto B correcta |
| leanlog | 82 | 12,254 | Generador con orientación inicial correcta |
| weeklytests | 104 | 13,145 | Preparación del piloto semanal en LogSalud correcta |
| Regla de diseño bilingüe | 1 | 0,631 | Prueba aislada correcta |
| Generador en 53b5e3a | 83 | 57,241 | Suite completa correcta. El entorno y las cargas no están controlados para atribuir el aumento a una regla |

Los mensajes de fallos técnicos simulados en pruebas negativas se distinguen del veredicto final de unittest. La plantilla pasó también validate y diff --check según la entrega. No hay tiempos fiables para esos dos comandos en la entrega ni referencias Git individuales para todas las corridas intermedias.

### 2.2 Microprueba determinista de edición literal

Una iteración de calentamiento y 30 medidas. Se prepara un archivo mínimo, se corrigen dos literales en una escritura, se verifica que literal_check reconozca dos objetivos y se miden ambas etapas con reloj monotónico. La creación de la muestra se excluye. La comprobación sí usa Git local.

| Serie | Edición mediana en ms | Mín.–máx. edición | Verificación mediana en ms | Mín.–máx. verificación |
|---|---:|---:|---:|---:|
| Informe de entrega | 0,014 | N/D | 10,289 | 9,850–13,131 |
| Repetición durante esta auditoría | 0,01538 | 0,01402–0,25654 | 14,56398 | 11,58838–43,81395 |

Repetición desde la raíz del generador en Linux con `PYTHONPATH=. python tests/harness/benchmark.py`. Árbol Git comprobado `016ebd7c7a171a09c033975c3b1e63b4e255a27f`. No intervienen modelo, arranque de CLI, red, revisión, CI ni aceptación. Las medianas en milisegundos no predicen la duración de una tarea OC.

### 2.3 Piloto D-060 de instrucciones mínimas

LogSalud en `000d3b3`. Dos directorios aislados con el mismo blob de `20ff715`, instrucción y modelo. No se editó el repositorio real. Informe OC con coste declarado cero.

| Condición | Desde prompt a edición | Hasta reposo | Cola después de editar, calculada | Herramientas | Pasos | Resultado |
|---|---:|---:|---:|---:|---:|---|
| A sin AGENTS | 10,72 s | 12,29 s | 1,57 s | 3 | 4 | Exacto byte por byte |
| C con AGENTS mínimo | 8,85 s | 13,59 s | 4,74 s | 4 | 5 | Exacto y comprobación de diff |

La ventaja hasta editar fue 1,87 s y solo 0,23 s desde el primer paso nativo. C terminó en reposo 1,30 s después que A. Una pareja sin inversión del orden no separa calentamiento de efecto de instrucciones. D-061 cerró el piloto como exploratorio. Informe original local en `.harness/.run/D-060/result.md`, sin comentario en issue 6 cerrado.

## 3. Diccionario de medición y serie de campo

La ventana comienza en la primera solicitud del usuario registrada y termina en el corte del snapshot. Puede incluir esperas. **Antes** mide hasta el inicio de la primera herramienta nativa de escritura que terminó bien. **Después** es la resta de esa cifra al total. Incluye la escritura, ejecución del modelo, validación, reintentos y otras esperas. Una edición hecha desde shell puede no figurar como primera edición. Los tiempos de comandos marcados con «+» son instantes desde el inicio, nunca duraciones del comando.

El contexto aproximado de un paso es `input + cache_read` de la sesión raíz. El máximo de esos pasos no es el consumo facturable, la memoria de la máquina ni el número de tokens nuevos. Diferencias entre muestras indican crecimiento neto observado. Un salto posterior a una llamada no mide con exactitud su salida. La suma de todas las entradas vuelve a contar prefijos. Una compactación interrumpe la serie. «N/D» indica evidencia insuficiente.

| Piloto | Total s | Antes s | Después s | % del tiempo antes | Paso de edición | Pasos totales | Herramientas antes / totales | Compactaciones |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| B bloqueo simple | 476,5 | 237,288 | ≈239,212 | 49,8 % | 34 | 54 | 45¹ / 66 | 0 |
| C horario semanal | 2.081,725 | 357,045 | 1.724,680 | 17,2 % | 26 | 118 | 49 / 163 | 1 |
| D herencia por consulta | 668,186 | 131,560 | 536,626 | 19,7 % | 11 | 46 | 14 / 50 | 0 |
| E administración | 908,176 | 185,646 | 722,530 | 20,4 % | 24 | 90 | 27 / 114 | 1 |
| F simplificación | 1.127,536 | 100,381 | 1.027,155 | 8,9 % | 18 | 81 | 29 / 133 | 0 |

¹ B reconstruido sumando las categorías del diagnóstico, sin JSON integral de snapshot. C–F tienen una sesión cada uno, todos los pasos del corte medidos, cero marcas de tiempo ausentes y estado LOCAL_PROVISIONAL. Los tiempos de publicación manual y revisión externa no están incluidos. Los redondeos de B se heredan del informe.

| Piloto | Inicio | Edición | Aumento previo | Pico | Último | Pico / 200.000 | Salto máximo y paso |
|---|---:|---:|---:|---:|---:|---:|---|
| B | 6.099 | 52.388 | 46.289 | 72.110 | 72.110 | 36,1 % | +9.251 en 28 |
| C | 6.077 | 108.684 | 102.607 | 168.360 | 124.944 | 84,2 % | +17.428 en 22 |
| D | 4.866 | 43.831 | 38.965 | 83.714 | 83.714 | 41,9 % | +8.248 en 12 |
| E | 5.732 | 122.442 | 116.710 | 169.763 | 134.729 | 84,9 % | +17.350 en 13 |
| F | 5.898 | 70.194 | 64.296 | 163.632 | 163.632 | 81,8 % | +9.459 en 51 |

La suma del tiempo de B a F es aproximadamente 5.262,123 s, 87 min 42 s. No representa todo el proyecto. Son cinco tareas distintas, con código reutilizado de las anteriores, pruebas diferentes y sin control de carga del proveedor. No hay cinco réplicas de una misma tarea.

## 4. Compatibilidad y primer piloto visual

### 4.1 Migración de LogSalud y agenda inicial · PR 9 y 10

**Objetivo.** Reducir coste de orientación sin invalidar contratos anteriores. OC examinó la versión migrada, los permisos y una agenda de solo navegación en un directorio aislado en `b1c8b15`.

- En el generador base, AGENTS.md pasó de 2.517 a 509 bytes. Sumado al rol principal, de 2.902 a 901. La guía de ejecución previa añadía 3.546 bytes. En LogSalud la base era otra, de 4.313 a 509 bytes para AGENTS.md, aproximadamente −88 %. EXECUTION.md bajó 68 % y opencode.json aumentó 55 % por matrices de permisos. Bytes de configuración no equivalen a contexto incorporado.
- OC v2.5.1 cargó 97 reglas del orquestador y 75 del revisor. Python 3.12, validate, doctor, status y 9 digests de legacy.json correctos. En la revisión, main carecía de protección y no se acreditó identidad independiente de revisión. La política PR_ONLY por sí sola no obligaba a GitHub a hacerla cumplir. Comprobar el estado vigente antes de integrar.
- PR 10 contenía cuatro archivos. Pasaron tres pruebas de navegador, temas y ancho móvil. La persona revisora detectó una hora seleccionada que sobrevivía a la navegación y duración truncada a 1.280 px pese a que el texto figuraba en el DOM. Existían dos fuentes de fixtures de agenda. PR 10 estaba apilado sobre PR 9.
- Tiempo de revisión ≈450 s en 40 turnos. Build 12,29 s y Playwright 13,9 s. CI PR 10 ≈100 s. PR 9 controles ≈99 s, harness Linux 26 s y Windows 160 s. Son ventanas potencialmente simultáneas. No sumar CI al tiempo interactivo.
- ≈40 llamadas shell, dos lecturas de imagen, dos grep, una escritura denegada, tres relecturas y cero subagentes. Entrada acumulada 103.565, salida 13.991, razonamiento 15.080 y caché leída 1.926.016. Sin pytest local. Pruebas de harness cubiertas por CI según OC.

### 4.2 Corrección visual dirigida · 481ed45

**Cambio.** Limpiar selección al cambiar semana, vista o fecha y hacer visible la duración. OC verificó 1.280 × 800, texto completo en dos líneas, ancho real y disponible de 90 px y alto de 32 px, sin elipsis ni errores de página. Se restableció aria-pressed a falso. El propietario valoró bien la presentación e identificó que aún no había operación de bloqueo.

**Coste.** ≈78 s de intervención, 10,59 s de compilación y menos de 10 s de inspección focalizada. ≈10 operaciones shell, una captura, sin ediciones ni subagentes en esa comprobación. Cuatro turnos al exportar, entrada 8.766, salida 1.876, razonamiento 2.854 y caché 448.896. Pico de un paso 117.114, de los cuales 115.584 en caché. Sin evento de compactación. CI verde reutilizada, sin repetir suite de núcleo no afectada. El estado previo de sesión desaconseja comparar ese pico con un arranque limpio.

## 5. Ensayos funcionales B y C

### 5.1 B · Bloquear una hora

Base `5642ee5`, worktree logsalud-f003-review, puerto 8123. OC añadió confirmación y cancelación, bloqueo de 60 minutos, comprobación de colisiones, conteos diarios y reversión exclusiva de bloqueos propios. Dos archivos modificados, estado en memoria. Build correcto, Playwright 4/4 y diff limpio. Sin duraciones diferenciadas de build y prueba.

La primera edición llegó a +237,288 s. La unión sin doble conteo de herramientas previas ocupó 62,921 s. Quedan 174,367 s sin atribuir, que no pueden asignarse automáticamente a inferencia. Hubo una llamada fallida y ningún final de herramienta perdido. Registro de los mayores saltos:

| Paso | Entrada y caché | Aumento | Operación precedente |
|---|---:|---:|---|
| 22 | N/D | 5.510 | Lectura de WeekCalendar.vue |
| 26 | 31.843 | N/D | Referencia antes de la siguiente subida |
| 27 | 38.027 | 6.184 | AppButton, AppCard y otra lectura |
| 28 | 47.278 | 9.251 | Lectura por shell |
| 29 | 48.732 | 1.454 | Otra operación shell |

**Evaluación.** El usuario confirmó el funcionamiento y rechazó la ergonomía de bloquear una hora cada vez. Una prueba técnica positiva no predijo aceptación de la interacción.

### 5.2 Rangos y modo bloqueo · PR 11

Se introdujeron períodos por horas, días y meses, permisos por profesional, motivos administrativos y personales, lista plegable y vista limpia. Preview independiente en 8124, preservando 8123. Preparación `26cc9b5`, compilación y respuestas HTTP 200. Tras el comentario del propietario se corrigió la secuencia en `8d7833d`.

OC verificó botón accesible antes de elegir una hora, selección durante el gesto y modal al soltar. La respuesta de app.js coincidió por SHA-256 con el archivo recompilado. El propietario había abierto inicialmente el puerto 8123, correspondiente a la versión antigua. Confirmó la nueva interacción al abrir 8124. Sin tiempo total, pico ni snapshot comparables. No imputar a este ensayo los números de B.

### 5.3 C · Horarios semanales y disponibilidad dinámica

Base `5362c2f` derivada de PR 11. Primer ensayo de orientación con start_files en un flujo local, sin ejecutar el recorrido completo de entrega. OC implementó jornadas partidas, cierres, copia, validación y conflictos, manteniendo citas, almuerzo y bloqueos. Cuatro archivos. Build correcto, 18/18 pruebas de agenda, 10 previas y 8 nuevas. Preview 8126. Publicado posteriormente en `b018f13`.

| Instante desde el prompt (s) | Observación |
|---|---|
| 3,4 | Primera lectura fallida en el directorio principal |
| 67,1 / 79,5 / 93,9 | Pasos 15, 18 y 21, subidas de 10.565, 11.256 y 12.399 tras reconocimiento, lectura de calendario y pruebas, y listados |
| 258,3 | Paso 22, +17.428 tras dos búsquedas Select-String. Intervalo previo de 164,4 s sin causa probada |
| 322,0 | Paso 24, +9.798 tras documentación y shell |
| 335,6 / 336,9 | Cambio al worktree y reinyección de instrucciones. No demuestra que todo el trabajo anterior se perdiera |
| 350,3 / 357,045 / 370,6 | Creación del registro de escritura, arranque medido de la primera escritura exitosa, primera herramienta edit. Comparar siempre con el segundo valor |
| 472,1 / 476,0 | Primer intento de build fallido y siguiente invocación |
| 518,6 / 638,3 / 754,4 | Fallos de pruebas. En 754,4 también se invocó build |
| 857,6 | Rechazo de un comando por estructura no analizable |
| 905,7 / 908,4 | Última edición antes de la compactación y evento automático entre pasos 59 y 60. De 168.360 a 26.037 |
| 935,8 / 1.045,6 | Fallo de prueba y subida de 10.166 posterior a extracción de traza |
| 1.141,3 / 1.206,9 / 1.230,2 / 1.273,5 / 1.334,6 | Build, dos pruebas temporales, fallo y tercera prueba temporal |
| 1.383,9 / 1.453,2 / 1.522,9 | Tres builds. Los dos primeros comandos eran idénticos. Verificar cambios entre ellos antes de calificarlos de redundantes |
| 1.804,6 / 1.922,8 | Fallos reportados. Último inicio de build registrado en 1.922,8 |
| 2.081,725 | Corte de medición. La ejecución final de pruebas fue correcta según OC |

**Desglose.** 357,045 s antes de editar, 551,355 s entre primera edición y compactación, 1.173,325 s posteriores al evento. No hay duración de la compactación. La suma de entrada y caché de las peticiones fue aproximadamente 10,38 millones. El pico simultáneo observado fue 168.360.

- 64 shell, 54 read, 34 edit, 5 grep, 4 glob, 1 execute, 1 write. De las 54 lecturas, 32 rutas distintas. Agenda.spec 8 veces, RangeCalendar 7 y AgendaPanel 6. Una misma ruta puede cambiar entre lecturas.
- 8 invocaciones de build, 16 relacionadas con Playwright, incluidas operaciones auxiliares, y 7 fallos de prueba. El informe menciona tanto 2 como 4 extracciones de traza. No hay cifra fiable única. Diez salidas de shell no cero, un fallo de lectura y un rechazo se deben mantener separados.
- 90 herramientas antes de compactar y 73 después. 24 y 11 escrituras respectivamente. Siete de diez rutas consultadas después ya habían aparecido. No prueba pérdida causal de memoria.
- Fallos de interacción táctil, cierre inmediato por clic sintetizado y navegación en pantalla estrecha. La segunda compactación descrita en el diagnóstico posterior quedó fuera de la ventana.
- La política de agentes denegó add, commit y push. El propietario publicó desde PowerShell. El coste operativo de ese paso no aparece en la medición. No se alteraron permisos.

**Evaluación.** La función era práctica. El propietario observó una aparente semana bloqueada al arrastrar cuatro casillas. Se comprobó posteriormente que la causa visible era la expansión de todas las columnas a medianoche.

## 6. Intervención del arquitecto y ensayo D

### 6.1 Entre C y D · Prueba de regresión y anticipación

El arquitecto desarrolló esta intervención directamente antes de que el propietario reservase la programación de LogSalud a OC. Excluirla de cualquier comparación entre sesiones del modelo gratuito. Se partió de `b018f13` y se publicó en dos cambios, `402f062` y `4bac8a8`. No se tocó main.

- **Preparación.** Instalación de 77 paquetes en 12 s. El primer arranque del navegador falló por ejecutable ausente. El entorno alternativo instaló dos paquetes auxiliares en 12 s. Un intento posterior encontró el servidor inaccesible. Se usó un servidor local temporal que suministraba la página Inertia de preview al frontend compilado. Sin PHP/Laravel, sin afirmación sobre rutas reales o autenticación.
- **Reproducción antes del arreglo.** Build Vite de referencia 4,52 s. La nueva prueba canceló una semana, arrastró de miércoles 08:00 a jueves 09:00 y confirmó. Se almacenaron dos mañanas 08:00–10:00. La aserción final esperó cero celdas de medianoche y encontró siete. Intervalo de espera de esa aserción 5 s. No se reprodujo un bloqueo real de siete días.
- **Corrección.** Se ajustaron límites de la grilla, se reforzó el inicio de borrador, se cambió el botón por candado y se diferenció el aviso de días completos. 19/19 en 20,6 s. Corrida dirigida de dos pruebas en 2,8 s, una de ellas con semana anterior confirmada y arrastre inverso.
- **Anticipación.** Predeterminado de dos meses, excepción por profesional, días/semanas/meses, herencia, fin de mes y límite inclusivo. Operar bloqueos sigue permitido fuera de la ventana de reserva. Build con verificación de tipos correcto. Registro final 21/21 en 25,0 s, contratos y diff correctos. Hubo advertencias sobre fuentes al compilar. El servidor temporal respondió correctamente a solicitudes de fuentes. Árbol de GitHub idéntico al verificado.
- **Límite de medición.** Los tiempos de suites parciales son corridas separadas y superpuestas en cobertura. No se conoce el tiempo total comparable del arquitecto ni un snapshot de OC para este tramo.

### 6.2 D · Horario general con excepciones individuales

Base `4bac8a8`. Sesión nueva iniciada en el worktree correcto con archivos y símbolos de entrada. OC añadió horario general editable, excepciones, restauración y conflictos de profesionales que heredan, sin nombres de pacientes en avisos agregados. La ventana semanal pasó a ajustarse a los horarios, con conservación de citas y bloqueos parciales externos. Una fila sigue representando 60 minutos con precisión parcial a 15 minutos.

Tiempo hasta editar 131,560 s, tramo restante 536,626 s. Mayor subida en paso 12, inmediatamente después del paso de edición, sin atribución de coste. Se obtuvo el snapshot al identificar la sesión exacta. El intento inicial ambiguo no produjo medición. Build correcto, Playwright 31/31 (21 anteriores y 10 nuevas), diff limpio. Tiempos por comando N/D. Publicado como `97cf851`. El propietario validó las funciones y pidió reorganizar la configuración.

La revisión estática encontró que guardar después de restaurar y editar podía ignorar las ediciones. Cambiar de ámbito también podía borrar un borrador sin advertencia. Estas observaciones motivaron E.

## 7. Ensayos transversales E y F

### 7.1 E · Menú, administración y extracción del editor

OC trabajó en la base `97cf851`. Se reorganizaron los menús, se crearon las pestañas Consulta, Agenda y Papelera y se separó la configuración de la vista operativa. Se reportó solución de los dos defectos de D. El propietario consideró la función operativa pero detectó ruido visual y mezcla de alcances. Cambios locales conservados para F.

Informe OC de 15:18:42 a 15:33:52, ≈910 s. Snapshot a 908,176 s con 90 pasos y 114 herramientas. El export terminó con 92 pasos y 115 herramientas. La propia medición comenzó en el paso 91, +907,4 s. El análisis excluyó la sesión de diagnóstico. Ambos conteos son compatibles con cortes diferentes.

#### Secuencia completa previa a editar en E

Operación de la fila anterior al punto medido. La ordenación temporal no identifica cuánto aportó cada herramienta.

| Paso | Entrada + caché | Δ | Actividad anterior |
|---:|---:|---:|---|
| 1 | 5732 | — | Prompt |
| 2 | 5865 | 133 | Git, raíz y estado |
| 3 | 6865 | 1000 | Listado de tres directorios |
| 4 | 7840 | 975 | Tamaños de archivos |
| 5 | 13670 | 5830 | adapters.ts |
| 6 | 20641 | 6971 | IdentityShell.vue |
| 7 | 26486 | 5845 | Preview.vue |
| 8 | 30977 | 4491 | IdentitySettingsForm.vue |
| 9 | 40618 | 9641 | AgendaPanel.vue |
| 10 | 46048 | 5430 | weekly, blocks, booking, LeadTimeFields, schedule |
| 11 | 46617 | 569 | Listado de pruebas y package.json |
| 12 | 62891 | 16274 | agenda.spec.ts |
| 13 | 80241 | 17350 | identity.spec.ts |
| 14 | 83098 | 2857 | identity.spec.ts desde 1190 |
| 15 | 84335 | 1237 | Documentación y primeras 120 líneas de EXECUTION.md |
| 16 | 87035 | 2700 | AppTabs, AppCard, FormSection, AppModal |
| 17 | 90653 | 3618 | Playwright, FirstRunSetup y useIdentityPreview |
| 18 | 97585 | 6932 | storage.ts, 140 líneas |
| 19 | 99348 | 1763 | Búsqueda en fixtures.ts |
| 20 | 103898 | 4550 | AppAutocomplete.vue |
| 21 | 105054 | 1156 | Búsqueda en RangeCalendar.vue |
| 22 | 111267 | 6213 | Búsqueda en pruebas de UI |
| 23 | 112406 | 1139 | catalog.spec.ts, líneas 1 a 80 |
| 24 | 122442 | 10036 | Inspección binaria de AgendaPanel, salida mínima reportada |

Los pasos 12 y 13 suman 33.624, el 28,8 % del crecimiento previo de 116.710. La subida de 6.971 sucede tras IdentityShell, pese a que un resumen la asignó a adapters. Se da prioridad a la cronología. El salto del paso 24 ilustra por qué no se puede facturar una diferencia de contexto a un comando concreto.

14 llamadas read sobre 13 archivos, 12 sin rango explícito y 2 parciales. Diez operaciones de lectura por shell. El informe clasifica 26 archivos distintos e incluye 20 de implementación, 3 de pruebas, 2 de configuración y 1 del harness. No es un inventario de bytes entregados al modelo.

#### Reloj de E

| Instante (s) | Evento | Interpretación |
|---:|---|---|
| 0 | Instrucción inicial | Inicio |
| 185,646 | Primera edición | La traza alternativa indicó 185,2 s |
| 301,8 | Primer control de tipos reportado | 116,154 s después de la primera edición |
| 423,5 | Compactación automática, pasos 61→62 | 237,854 s tras primera edición. De 169.763 a 38.743, caída de 131.020 |
| 514,0 | Siguiente edición observada | 90,5 s después. Hubo 18 lecturas o búsquedas en los pasos 63–79. No equivale a tiempo de resumen |
| 552,8 | Playwright según la cronología aportada | No hay duración individual |
| 647,5 | Última edición reportada | 461,854 s entre primera y última, con verificaciones intercaladas |
| 907,4 | Inicio del snapshot | 259,9 s después de la última edición |
| 908,176 | Corte | 260,676 s desde la última edición |

32 de 39 ediciones anteriores al evento y 7 posteriores. Resumen de 6.993 caracteres. Petición de compactación con 1.683 de entrada y 103.936 de caché. No se debe sumar a la ocupación del paso 61. Ocurrió durante la implementación. No hay evidencia suficiente para atribuirle cada relectura posterior.

OC informó 1 build (paso 81), 3 registros de typecheck (46 fallido, 47 y 81 correctos, el último coincide con build). Reintento npm a npm.cmd. Cinco invocaciones Playwright, pasos 83, 85 dos veces, 86 y 88. Fallaron 83 y una del 85. Tres comandos con salida no cero, ningún error de transporte de herramienta. Fallos corregidos. Resultado de agenda 33, identidad 23 y catálogo 6, total 62. Diff limpio. No hay tiempos individuales de cada suite.

### 7.2 F · Dos niveles de ajustes y reducción de textos

Punto de partida local con E sin commit. OC recibió instrucciones de búsqueda por símbolos, lectura por tramos y consulta de pruebas relevantes. Retiró el selector de ámbito, separó ajustes generales e individuales, plegó editores e incorporó permisos individuales. Redujo texto redundante en vistas administrativas y operativas. La evaluación del propietario fue positiva.

- 100,381 s hasta la primera edición y 1.027,155 s restantes, el 91,1 % del reloj. El segundo tramo abarca todo lo posterior, sin tiempos fiables por fase.
- Entrada más caché de 5.898 a 70.194 antes de editar, aumento de 64.296. Desde edición hasta el último paso, aumento neto de 93.438, un 57,1 % de la última muestra. Pico en el último paso, sin marcadores de compactación. En el paso 51 se observó +9.459. No conocemos la operación responsable.
- 29 herramientas antes de editar, 104 restantes. Build correcto. Agenda 31/31, identidad 23/23, catálogo 6/6, galería 17/17. Total 77/77. Diff sin errores con advertencia de finales de línea. No constan las invocaciones fallidas previas ni la duración separada de los comandos.
- **Comparabilidad.** En las mismas tres suites E tuvo 62 y F tuvo 60. Los 17 casos de galería explican el incremento del total. No usar 77 frente a 62 como indicador de crecimiento de cobertura.
- En E→F la primera edición llegó 85,265 s antes, el tramo posterior creció 304,625 s y el total aumentó 219,360 s. La cuenta al editar bajó 52.248 tokens observados (42,7 %) y el pico solo 6.131 (3,6 %). E compactó y F no. Comparar los últimos puntos sin ese dato distorsiona el resultado. No se controlaron tamaño del cambio, número de suites, caché ni carga del proveedor.

## 8. Revisión independiente del resultado E/F

El repositorio confirmó un commit por encima de D en `codex/admin-agenda-simplified`. La comparación [97cf851…1e39612](https://github.com/marioromero/logsalud/compare/97cf85123a8a36bf8f0b891c3106c9a27ebf6cbd...1e396120b3cce0248cd01a92b098ef24ffbf1148) contiene 15 archivos. Revisión estática de código y pruebas. No se recompiló ni ejecutó el producto en esta revisión.

| Comprobación | Evidencia verificable | Dictamen |
|---|---|---|
| Orden lateral | [adapters.ts, líneas 166–176](https://github.com/marioromero/logsalud/blob/1e396120b3cce0248cd01a92b098ef24ffbf1148/resources/js/Features/Identity/adapters.ts#L166-L176) | Incluido aunque faltaba en la lista incremental de F. Resumen, Agenda, restantes, Administrador |
| Restaurar y después editar | [WeeklyHoursEditor.vue, 171–201](https://github.com/marioromero/logsalud/blob/1e396120b3cce0248cd01a92b098ef24ffbf1148/resources/js/Features/Agenda/WeeklyHoursEditor.vue#L171-L201) y [agenda.spec.ts, 607–630](https://github.com/marioromero/logsalud/blob/1e396120b3cce0248cd01a92b098ef24ffbf1148/tests/ui/agenda.spec.ts#L607-L630) | Cubre edición manual después de restaurar y reapertura del valor personalizado |
| Cambiar de editor con borrador | [agenda.spec.ts, 632–654](https://github.com/marioromero/logsalud/blob/1e396120b3cce0248cd01a92b098ef24ffbf1148/tests/ui/agenda.spec.ts#L632-L654) | Cubre quedarse y descartar al cambiar de editor interno. No generalizar a toda navegación |
| Política general Nadie y excepción Permitir | [agenda.spec.ts, 837–883](https://github.com/marioromero/logsalud/blob/1e396120b3cce0248cd01a92b098ef24ffbf1148/tests/ui/agenda.spec.ts#L837-L883) | Se comprueba desde el perfil profesional y se prueba restaurar |
| Bloqueo consecutivo ordinario | [agenda.spec.ts, 798–812](https://github.com/marioromero/logsalud/blob/1e396120b3cce0248cd01a92b098ef24ffbf1148/tests/ui/agenda.spec.ts#L798-L812) | Sigue comprobando dos mañanas y ausencia de horas espurias |
| Semana previa cancelada o guardada | [Pruebas originales, 483–524](https://github.com/marioromero/logsalud/blob/97cf85123a8a36bf8f0b891c3106c9a27ebf6cbd/tests/ui/agenda.spec.ts#L483-L524) | En el archivo nuevo falta el antecedente de semana completa y la secuencia de arrastre inverso en la semana siguiente. Volver a cubrir ambos |
| Anticipación y fin de mes | [Antes, 526–578](https://github.com/marioromero/logsalud/blob/97cf85123a8a36bf8f0b891c3106c9a27ebf6cbd/tests/ui/agenda.spec.ts#L526-L578) y [ahora, 502–551](https://github.com/marioromero/logsalud/blob/1e396120b3cce0248cd01a92b098ef24ffbf1148/tests/ui/agenda.spec.ts#L502-L551) | Sigue el límite inclusivo. Ya no se ven las mismas aserciones de cero inválido, 29 de febrero y creación efectiva del bloqueo fuera del plazo de reserva |

**Posible defecto nuevo que OC debe reproducir.** Con un horario ya personalizado, abrir su editor, modificar una hora y pulsar «Restaurar herencia» dentro del editor. El [botón interno, líneas 229–235](https://github.com/marioromero/logsalud/blob/1e396120b3cce0248cd01a92b098ef24ffbf1148/resources/js/Features/Agenda/WeeklyHoursEditor.vue#L229-L235) llama directamente a [restoreHours, 132–138](https://github.com/marioromero/logsalud/blob/1e396120b3cce0248cd01a92b098ef24ffbf1148/resources/js/Features/Agenda/WeeklyHoursEditor.vue#L132-L138), que reemplaza el borrador. En cambio el [control exterior, 197–208](https://github.com/marioromero/logsalud/blob/1e396120b3cce0248cd01a92b098ef24ffbf1148/resources/js/Features/Agenda/AdminAgendaPanel.vue#L197-L208) pasa por guard. La operación inversa ya probada, restaurar y luego editar, no comprueba esta secuencia. Riesgo de perder cambios sin guardar, no de borrar una cita persistida. Verificar también repetir Restaurar tras modificar el borrador restaurado.

El panel administrativo tiene 694 líneas nuevas y el editor semanal 395. Son candidatos para búsquedas dirigidas. El tamaño por sí solo no indica mala arquitectura ni demuestra que OC leyera cada archivo entero en F. No dividir componentes para reducir una métrica sin comprobar un beneficio.

## 9. Decisiones y próximos experimentos

1. **Conservar el modelo gratuito como referencia.** Un modelo de pago no se ha comparado. No imputar la compactación a la calidad del modelo. El límite nominal es distinto del umbral efectivo. Solo C y E ofrecen eventos automáticos correlacionados con picos cercanos a 169 mil.
2. **Proteger la cobertura antes de optimizar la verificación.** Recuperar en OC las secuencias perdidas y probar el riesgo de borradores. Comprobar aserciones y estados tras guardar, no solo número de tests o presencia de texto. No aumentar suites por rutina.
3. **Medir lo posterior a la primera edición de F.** Usar la sesión original identificada por las cifras de §10. Reutilizar registros, sin repetir build, navegador o modelo para simular la sesión. Dividir por primera edición, primera validación, última edición y corte. Emitir tiempos relativos, unión de intervalos de herramientas, mayores saltos y reintentos. No descargar a contexto el historial completo ni razonamiento interno.
4. **Ensayo de lectura controlado.** Comparar la misma tarea y base en directorios limpios. A con instrucciones actuales y B con referencias a símbolos y pruebas concretas. Mismo modelo y versión, herramientas, entorno, condiciones de aceptación y caché documentada. Alternar AB y BA, idealmente tres pares o más si el coste se justifica. Conservar fallos. Registrar mediana y rango, y verificar equivalencia del comportamiento. No atribuir efecto causal a E→F.
5. **Separar medición del flujo completo.** Los pilotos no ejercitaron toda la cadena claim, coordinación, PR, revisión, CI, integración y aceptación. Medirla por separado con tiempos de cola y ejecución de CI, intervención manual y revisión por identidad distinta cuando corresponda. No relajar permisos para obtener una cifra mejor.
6. **Prioridad de diseño.** Mantener instrucciones cortas y orientar por dependencia real. La guía actual ya pide lecturas acotadas. Verificar primero si se aplica. Evitar añadir otro manual, un auditor obligatorio o límites rígidos de pasos.
7. **Criterio de éxito propuesto.** Igual cobertura funcional y permisos, sin pérdidas silenciosas de borrador. Para un cambio transversal comparable, estudiar un pico de 80–120 mil y una primera edición en menos de 150 s como referencias, no como condiciones de aprobación. La prioridad es reducir tiempo total y relecturas sin degradar comportamiento.

### Preguntas para quien audite este trabajo

- ¿Qué conclusión cambia al excluir el trabajo del arquitecto y las pruebas añadidas de galería?
- ¿Qué pruebas faltan respecto del candidato anterior y qué aserciones sustitutas se inspeccionaron?
- ¿Cuánto de la espera fue una herramienta activa, cuánto espera externa medida y cuánto queda sin explicación?
- ¿Se reportaron también fracasos, operaciones denegadas, reinicios y pausas? ¿Se mantuvo constante el proveedor?
- ¿Se está comparando una tarea local con un candidato acumulado de varios archivos y publicación completa?
- ¿Qué decisión concreta cambiaría al pedir otra auditoría? Si ninguna cambia, conservar la evidencia existente.

## 10. Datos reutilizables y trazabilidad

CSV con punto decimal y sin separador de miles. Los valores de B son reconstruidos, los de C–F se transcriben de cortes OC. La última columna cuenta las pruebas comunicadas de la ejecución final, sin sumar reintentos.

```csv
trial,elapsed_s,first_successful_edit_tool_start_s,edit_step,edit_input_plus_cache_read,root_tools_before_edit,root_steps,measured_steps,first,peak,last,largest_rise,rise_at_step,sessions,tools,compaction_markers,missing_timestamps,passed
B,476.5,237.288,34,52388,45,54,,6099,72110,72110,9251,28,1,66,0,,4
C,2081.725,357.045,26,108684,49,118,118,6077,168360,124944,17428,22,1,163,1,0,18
D,668.186,131.56,11,43831,14,46,46,4866,83714,83714,8248,12,1,50,0,0,31
E,908.176,185.646,24,122442,27,90,90,5732,169763,134729,17350,13,1,114,1,0,62
F,1127.536,100.381,18,70194,29,81,81,5898,163632,163632,9459,51,1,133,0,0,77
```

Cálculos para replicar con filas de la tabla

- Tiempo restante = elapsed_s − first_successful_edit_tool_start_s.
- Aumento previo = edit_input_plus_cache_read − first.
- Ocupación relativa = peak / 200000. No aplicar a otro límite sin verificarlo.
- Diferencia relativa al pasar de E a F = (F − E) / E. Un valor negativo indica disminución.
- En sesiones sin compactación, last − edit_input_plus_cache_read mide variación neta posterior. Si hay compactación, separar los tramos. No usar el resultado como facturación.

### Índice de evidencia

| Elemento | Localizador |
|---|---|
| Plantilla, cambios y límites | [PR 2](https://github.com/marioromero/harness-h-brido-1/pull/2) · [RELEASE.md](https://github.com/marioromero/harness-h-brido-1/blob/53b5e3a004ddc52fba2cafc4cecbcca98c8d0b9e/RELEASE.md) · [microprueba](https://github.com/marioromero/harness-h-brido-1/blob/53b5e3a004ddc52fba2cafc4cecbcca98c8d0b9e/tests/harness/benchmark.py) |
| Orientación y política de texto | [82905b3](https://github.com/marioromero/harness-h-brido-1/commit/82905b381c617d1bf599921a8d0df29d692dbf49) · [53b5e3a](https://github.com/marioromero/harness-h-brido-1/commit/53b5e3a004ddc52fba2cafc4cecbcca98c8d0b9e) |
| Migración y pilotos | [PR 9](https://github.com/marioromero/logsalud/pull/9) · [PR 10](https://github.com/marioromero/logsalud/pull/10) · [PR 11](https://github.com/marioromero/logsalud/pull/11) |
| Decisiones D-060 a D-064 | [Directorio de decisiones en la base C](https://github.com/marioromero/logsalud/tree/5362c2f95402d4e7cc1ddcc785c4d62ce0738ce9/.harness/decisions) |
| Algoritmo del snapshot de LogSalud | [audit.py, líneas 512–550](https://github.com/marioromero/logsalud/blob/5362c2f95402d4e7cc1ddcc785c4d62ce0738ce9/harness/audit.py#L512-L550) |
| Implementación C y correcciones posteriores | [b018f13](https://github.com/marioromero/logsalud/commit/b018f13910f10d909b89d18d7fb680487d9ec4f3) · [402f062](https://github.com/marioromero/logsalud/commit/402f062c337d92655dfc2ba8818b5f7d12a669ba) · [4bac8a8](https://github.com/marioromero/logsalud/commit/4bac8a8546d07f8ebddb2f98cce11106dc9a6c96) |
| Implementación D | [97cf851](https://github.com/marioromero/logsalud/commit/97cf85123a8a36bf8f0b891c3106c9a27ebf6cbd) |
| Implementación conjunta E/F | [1e39612](https://github.com/marioromero/logsalud/commit/1e396120b3cce0248cd01a92b098ef24ffbf1148) |

Los enlaces de código señalan revisiones concretas salvo los PR, que son registros vivos. Los informes de sesión provienen de la conversación del propietario. Las credenciales, los exportes brutos y los datos internos del modelo quedan fuera de este documento.

## 11. Adenda experimental tras la revisión · tamaño de entrada para una corrección acotada

**Pregunta.** Para investigar si «Restaurar herencia» puede descartar un borrador, ¿cuánto texto contiene una selección explícita de las rutas de control, en comparación con tres archivos enteros?

**Método.** Lectura del commit 1e39612 del repositorio LogSalud. Se contaron bytes UTF-8 incluyendo los saltos de línea que devolvió GitHub. Rangos inclusivos, numerados desde 1. Se usó la implementación ya localizada para seleccionar tramos. No se modificó ni se ejecutó el producto.

| Archivo | Líneas del archivo | Rangos evaluados | Líneas elegidas | Bytes completos | Bytes elegidos |
|---|---:|---|---:|---:|---:|
| AdminAgendaPanel.vue | 694 | 94–101, 134–169, 197–209, 509–543 | 92 | 24.089 | 2.539 |
| WeeklyHoursEditor.vue | 395 | 67–88, 119–139, 171–237 | 110 | 12.425 | 3.385 |
| tests/ui/agenda.spec.ts | 900 | 12–21, 582–654 | 83 | 48.683 | 4.557 |
| **Total** | **1.989** | | **285** | **85.197** | **10.481** |

**Resultado y límites.** La selección contiene un 87,7 % menos bytes y un 85,7 % menos líneas. Es una comparación retrospectiva de contenido de una sola tarea. Para determinar esos rangos el revisor ya disponía de los archivos. No se midió el coste de descubrirlos, llamadas adicionales, tokenización, latencia, helpers que falten ni la implementación. No convertir el 87,7 % en una promesa de ahorro de tokens o tiempo. Estos rangos solo son válidos en esta revisión. Dirigir a OC por función y caso de prueba si el código cambia.

**Prueba siguiente propuesta.** Partir de ese commit, confirmar primero el caso de edición seguida de restauración y proteger ambos caminos si se reproduce. Restituir las comprobaciones perdidas de §8 en una intervención identificable. En la medición conservar apertura, primera edición, primera prueba, última edición, cierre y veredicto por caso. Si falta algún instante, reportarlo como no disponible.


## 12. F-003-G · Registro abierto el 14 de diciembre de 2026

**Objetivo.** Verificar si la restauración interna descarta el borrador, corregir únicamente si corresponde y recuperar los escenarios de regresión identificados en §8. Medir una intervención dirigida por símbolos sobre la base 1e396120b3cce0248cd01a92b098ef24ffbf1148. No hay cambios del producto publicados sobre esa rama en la comprobación de este corte.

**Incidencia.** El propietario comunicó agotamiento del modelo gratuito durante la intervención. Solicitó continuar con un modelo de pago de mayor contexto. La decisión D-047 prevé el relevo manual en la misma sesión al agotar cuota. La autorización para continuar sustituye la restricción inicial de usar solo el modelo gratuito en esta prueba. Aún no consta que se ejecutara un paso de pago. No se ha observado el punto exacto del corte local ni se ha medido su duración. Agotar cuota no demuestra saturación de contexto, fallo de la aplicación ni compactación.

**Protocolo.** Conservar la sesión, archivos locales y evidencia útil. Reanudar la primera operación pendiente tras comprobar si la interrumpida dejó cambios. Sin medición intermedia adicional. Al cierre, conservar un único snapshot y, si el registro lo permite, identificar el primer paso de pago, los modelos efectivos, la última operación gratuita y el intervalo entre ambos. Etiquetar como mixta solo si se confirma el uso de ambos. Mantener el tiempo bruto y distinguir las pausas medidas. Sin datos segmentados, no atribuir rendimiento, coste o uso de ventana al modelo de pago. No calcular la ocupación de ambos con el mismo denominador.

**Estado pendiente.** Resultado funcional, regresiones, tiempos, coste y snapshot aún no informados. El próximo registro se añadirá en esta rama de auditoría, fuera del generador y del flujo de producto.

## 13. F-003-G · Resultado comunicado el 14 de diciembre de 2026

Actualiza la incidencia de §12. **Sesión mixta, verificación local favorable y revisión del diff pendiente.** Según el propietario, el modelo gratuito agotó su cuota. OC confirmó que continuó con DeepSeek V4.1 Flash 1214 (`deepseek/deepseek-flash`) durante la inspección de anticipación y AdminAgendaPanel, antes de editar. Se verificaron HEAD y limpieza al reanudar. Hay una sola sesión en el corte. No hay desglose por modelo, coste observado, tiempo exacto del relevo ni prueba de que el límite de contexto causara la interrupción. La punta consultada de codex/admin-agenda-simplified seguía en 1e396120b3cce0248cd01a92b098ef24ffbf1148. Los cambios de G no estaban publicados.

### Reproducción y cambios declarados por OC

- La aserción previa en tests/ui/agenda.spec.ts:706 falló al modificar un horario personalizado y activar la restauración interna. Faltó admin-unsaved-confirm y se perdió el borrador. Se confirmó la hipótesis de §8 en el ámbito administrativo.
- La acción interna weekly-restore delega al control del panel mediante guard-restore y request-restore cuando hay cambios. Permite seguir editando o descartar. El borrador limpio restaura directamente. Según OC no se cambió el flujo profesional. Falta comprobar si ese flujo requiere la misma protección y si se cubre restaurar, editar y restaurar por segunda vez.
- OC informó recuperar semana cancelada antes de arrastrar, semana guardada seguida de arrastre inverso en la siguiente, cero inválido, 31 de enero más un mes en 2036 igual a 29 de febrero, bloqueo fuera del plazo reservable y protección del borrador. Son seis comportamientos, no seis nuevas pruebas independientes.
- Solo tres archivos autorizados modificados según OC, sin commit. El servidor del puerto 8126 no se intervino. No consta una nueva comprobación visual ni CI del candidato. No se ejecutaron cambios de producto desde el arquitecto.

### Tiempos y resultados

| Medida | Valor | Interpretación |
|---|---:|---|
| Ventana bruta | 2.221,966 s | 37 min 01,966 s, incluye interrupción |
| Hasta primera edición | 1.985,168 s | 33 min 05,168 s, mezcla exploración y pausa no cuantificada |
| Desde primera edición al corte | 236,798 s | 3 min 56,798 s por diferencia. Incluye validación, no mide todo el trabajo de pago |
| Build | 42,60 s | Código 0. Vite 15,95 s dentro de esta ventana |
| Pruebas enfocadas | 7/7 | 23,2 s comunicados por el ejecutor, 26,07 s de pared |
| Suite agenda | 33/33 | 1,4 min redondeados por el ejecutor, 87,86 s de pared |
| git diff --check | Limpio | Duración no disponible |

Suma de las tres duraciones de pared de validación informadas, 156,530 s. Si fueron sucesivas y posteriores a la primera edición, representarían el 66,1 % de ese tramo y quedarían 80,268 s sin atribuir. No hay intervalos nativos para confirmar la unión. El fallo inicial reproducido puede añadir tiempo aparte. No sumar Vite al build ni contar 7 + 33 como 40 casos únicos.

### Corte LOCAL_PROVISIONAL

```json
{
  "status": "LOCAL_PROVISIONAL",
  "elapsed_s": 2221.966,
  "first_successful_edit_tool_start_s": 1985.168,
  "edit_step": 24,
  "edit_input_plus_cache_read": 61961,
  "root_tools_before_edit": 48,
  "root_steps": 34,
  "measured_steps": 33,
  "root_input_plus_cache_read": {
    "first": 5600,
    "peak": 84566,
    "last": 84566,
    "largest_rise": 10433,
    "rise_at_step": 25
  },
  "sessions": 1,
  "tools": 69,
  "compaction_markers": 0,
  "missing_timestamps": 0
}
```

Crecimiento neto previo de 56.361 y posterior de 22.605. El máximo observado superó la referencia de 80.000 en 4.566. Primera edición por encima de la referencia de 20.000–35.000. El mayor salto siguió al paso de primera edición, sin atribución causal. 48 de 69 herramientas comenzaron antes de editar (69,6 %). Un paso sin medición de tokens pese a cero timestamps ausentes. No se sabe cuál ni por qué. Ningún marcador de compactación registrado. Los objetivos temporales de arranque y total no se pueden evaluar como tiempos activos sin medir la pausa.

**Decisión.** Mantener G como caso de continuidad y control de regresión. No usarlo para declarar superioridad del modelo de pago ni para calcular ahorro causal de las lecturas por símbolos. Siguiente verificación de solo lectura sobre el diff publicado y, si hay evidencia nativa accesible, separación por modelo y pausa. Para una comparación de rendimiento usar tarea, base y controles iguales sin interrupción.

## 14. F-003-G · Revisión independiente tras publicar · 14 de diciembre de 2026

[Commit b0c2e21](https://github.com/marioromero/logsalud/commit/b0c2e21c714a18641116e3bfacb673139801c989). La comparación con 1e39612 confirma un commit y los tres archivos autorizados. AdminAgendaPanel conecta guard-restore y request-restore. WeeklyHoursEditor delega la solicitud al padre si la opción está activa. La suite recupera las secuencias de semana anterior cancelada y guardada, anticipación cero, fin de febrero bisiesto y bloqueo fuera del plazo. Incluye también el primer intento de restauración con cambios. Los 33/33 corresponden a la ejecución de OC.

**Verificación independiente.** En una copia temporal del frontend compilé Vite (2,69 s). Usé Chromium y Playwright con página Inertia simulada, hora fija 21 de enero de 2036 y estado nuevo por perfil. Sin cambios al repositorio de LogSalud, sin Laravel, sin repetir toda la suite. Preparé un horario personalizado cerrando el miércoles y usé el viernes para cambiar 08:00 a 06:00. El resultado se inspeccionó en el borrador antes de guardar.

| Secuencia | Confirmación | Valor observado | Dictamen |
|---|---|---|---|
| Administrador, personalizar, editar a 06:00, restaurar dentro del editor, descartar | Sí | 08:00, restauración pendiente | Correcto |
| Administrador, restaurar limpio, editar a 06:00, volver a restaurar sin cerrar y descartar | Sí | 06:00, sigue personalizado | Fallo repetido en dos ejecuciones. Se esperaba 08:00 |
| Profesional, horario personalizado, editar a 06:00 y restaurar | No | 08:00, el borrador de las 06:00 se pierde | Reproducido. El alcance de G preservaba el comportamiento profesional. Se propone extender la protección |

La causa probable del segundo caso es que [restorePersonHours](https://github.com/marioromero/logsalud/blob/b0c2e21c714a18641116e3bfacb673139801c989/resources/js/Features/Agenda/AdminAgendaPanel.vue#L197-L208) vuelve a asignar true a personRestore cuando ya valía true. La clave del editor queda igual y no se recarga el borrador. El editor del profesional [no recibe la opción de delegación](https://github.com/marioromero/logsalud/blob/b0c2e21c714a18641116e3bfacb673139801c989/resources/js/Features/Agenda/AgendaPanel.vue#L215-L225). No se demostró pérdida de datos ya guardados. Pedir a OC cobertura de repetición, seguir editando, descartar y guardar/reabrir.

## 15. Generador · Consulta opcional por archivo y texto literal

[Commit f3cfcba en PR 2](https://github.com/marioromero/harness-h-brido-1/commit/f3cfcba6ba499ea2a5e827ee5f0aa6a2e5a78f08). Árbol 69837d9faa610581126e3f67b45d26886965c9d5. Se añadió context --excerpt PATH LITERAL repetible en una sola petición. Lee archivos de trabajo rastreados en el alcance del paquete activo. Une ventanas, indica líneas y coincidencias, acota la salida y aplica los filtros de ruta y redacción. Es búsqueda literal, no resolución semántica de dependencias. Sin pasos obligatorios, subagentes, plugins ni cambios de permisos. No se ha instalado en la rama del piloto de LogSalud.

**Pruebas del generador.** Validate y diff --check correctos. Cuatro casos iniciales en 0,253 s. Suite final local 89/89 en 12,953 s incluidas seis pruebas de la consulta. Se verificaron agrupación, solapamiento, ausencia de coincidencias, archivos locales con cambios, rutas bloqueadas, límites, redacción, falta de paquete activo y enlaces simbólicos.

**Microprueba en repositorio desechable.** Se copiaron las fuentes de G como app/AdminAgendaPanel.vue, app/WeeklyHoursEditor.vue y tests/agenda.spec.ts en el fixture Adaptive con nivel 2. Se midió main() de la CLI en proceso con reloj monotónico, incluyendo Git local y serialización JSON. Dos series, diez mediciones de cada variante después de consultar los resultados una vez. Siempre primero agrupada y después separada. Las nueve búsquedas fueron function restorePersonHours, :key="person.id, function guard( en el panel, function requestRestore, function restoreHours, weekly-restore, props.startInRestore en el editor, y restoring inheritance inside, admin-unsaved-discard en el spec.

| Modo | Bytes de salida | Mediana en ms, serie 1 (mín.–máx.) | Mediana en ms, serie 2 (mín.–máx.) |
|---|---:|---:|---:|
| Una invocación con nueve entradas | 6.363 | 6,015 (5,813–7,058) | 6,459 (5,772–7,352) |
| Nueve invocaciones por separado | 7.344 | 45,823 (44,349–53,545) | 46,822 (44,696–52,862) |

Los archivos completos sumaban 91.532 bytes. La reducción relevante frente a las nueve consultas separadas fue de 981 bytes (13,4 %). La diferencia frente a archivos íntegros (93,0 %) corresponde a una selección conocida de antemano, no al ahorro incremental de agrupar. Se encontraron los nueve términos, sin líneas omitidas por el presupuesto. No se midió descubrimiento, tokens del proveedor, proceso de arranque, latencia de OC ni tiempo hasta editar en un proyecto real. No atribuir un ahorro de minutos al resultado local. Para probarlo en uso real se requiere un paquete activo y una rama que contenga la herramienta.

[CI del generador](https://github.com/marioromero/harness-h-brido-1/actions/runs/49397928351) correcta en contratos, Ubuntu y Windows para f3cfcba. No se hizo merge.

## 16. F-003-H · Inicio bloqueado y despacho local de ARCH · 14 de diciembre de 2026

OC confirmó el worktree correcto, base b0c2e21 limpia y modelo deepseek/deepseek-flash. READY, active_packet nulo, next_actor ARCH y F-003 como próximo grupo. La consulta de entrega respondió NO_PENDING_HANDOFF. La sincronización del flujo normal rechazó la rama experimental con SYNC_BLOCKED. No hubo escrituras de producto. Sin medidas de tokens, ventana, tiempos o coste. No se comunicaron compactaciones.

La primera instrucción no distinguió suficientemente el ensayo local del flujo normal de entrega. ARCH registró [el paquete de ensayo F-003-H](https://github.com/marioromero/logsalud/blob/c34c9ac1b778234090b7978fa910065eac6fbd41/.harness/packets/F-003-H.json), único cambio contra la base. Cuatro rutas permitidas, autorización de pago individual, dos regresiones a reproducir, sin entrega, publicación de producto ni cambios de estado. La actualización local y la ejecución quedan pendientes de OC. Si se continúa la sesión, conservar el tiempo bruto y distinguir la espera por intervención de ARCH. No comparar ese reloj como trabajo activo. La optimización del generador f3cfcba no está instalada en este ensayo.

Para el generador, evaluar distinguir un ensayo local aprobado y anclado a una base de un OK normal antes de sincronizar. No inferir autorización solo por la existencia de un archivo o rama.

## 17. F-003-H · Resultado local comunicado el 14 de diciembre de 2026

Fuente primaria de esta entrada — informe de OpenCode, modelo deepseek/deepseek-flash. Estado EDITED_ONLY. En GitHub, codex/agenda-regression-guards sigue en c34c9ac1b778234090b7978fa910065eac6fbd41, con el despacho. Queda pendiente revisar el diff local. Sin entrega, crédito de avance, HH1 ni modificación de main.

### Qué se probó

La revisión previa de G detectó que al restaurar por segunda vez y descartar se podía conservar un horario editado, y que el profesional perdía su borrador sin aviso. OC informa que AdminAgendaPanel.vue cambia la clave del editor en cada restauración aceptada. AgendaPanel.vue pide confirmación al profesional con cambios pendientes. Seguir editando conserva el borrador y descartar vuelve al horario general. En tests/ui/agenda.spec.ts se añadieron secuencias de restauración repetida, conservación, descarte, guardado y reapertura para administración y restauración limpia o con cambios para profesionales. Tres archivos declarados. No se aportó salida de pruebas fallidas previas a la corrección en H.

| Medición | Resultado informado |
|---|---|
| Build npm.cmd run build | Correcto, duración no informada |
| Casos focalizados | 2 aprobados en 8,3 s |
| Suite de agenda | 35 aprobados en 1,5 min según el informe. No sumar los 2 focalizados |
| git diff --check | Limpio, avisos LF/CRLF |
| Preview 8126 | Sin intervención |
| Inicio hasta primera edición exitosa | 397,617 s brutos, paso 16, 32 herramientas previas |
| Primera edición hasta snapshot | 148,858 s por diferencia, incluye verificaciones |
| Ventana total | 546,475 s. Espera por despacho sin medir |

### Evidencia y límites

Entrada más lectura de caché aumentó en 57.478 hasta la primera edición y en 15.199 desde allí al pico. Al editar ya alcanzaba el 80,4 % del pico observado. Se usaron 32 de 48 herramientas antes de editar. El mayor salto ocurrió en el paso 12, sin atribución verificable. Sin compactaciones registradas. Ventana efectiva, totales desglosados y coste desconocidos.

En G transcurrieron 236,798 s desde la primera edición al snapshot frente a 148,858 s en H (−37,1 %). El pico bajó de 84.566 a 77.624 (−8,2 %), pero al editar se pasó de 61.961 a 62.425 (+464). Tareas distintas y arranques interrumpidos. G cambió de modelo antes de editar. No se puede atribuir la diferencia al pago, a la ventana del modelo ni a f3cfcba, ausente en H.

Próxima comprobación — revisar el diff contra c34c9ac y verificar que se restauran los valores y la herencia tras reabrir. Para evaluar la lectura selectiva, comparar la misma tarea en sesiones nuevas con autorización resuelta desde el inicio, mismo modelo y base, variando solo el método de lectura. Medir contexto hasta la primera edición, herramientas, tiempo y cobertura conservada.

### Snapshot comunicado por OC

```json
{
  "status": "LOCAL_PROVISIONAL",
  "elapsed_s": 546.475,
  "first_successful_edit_tool_start_s": 397.617,
  "edit_step": 16,
  "edit_input_plus_cache_read": 62425,
  "root_tools_before_edit": 32,
  "root_steps": 23,
  "measured_steps": 23,
  "root_input_plus_cache_read": {
    "first": 4947,
    "peak": 77624,
    "last": 77624,
    "largest_rise": 13925,
    "rise_at_step": 12
  },
  "sessions": 1,
  "tools": 48,
  "compaction_markers": 0,
  "missing_timestamps": 0
}
```

## 18. F-003-H · Contraprueba independiente · 14 de diciembre de 2026

GitHub confirmó codex/agenda-restore-h en d462a3270e85671c5448b8a515bdb2b05368646e, padre c34c9ac1b778234090b7978fa910065eac6fbd41. Tres archivos autorizados, +171/−6, sin cambios de backend, permisos ni estado. git diff --check limpio. La clave del editor cambia al aceptar la restauración, incluso si ya estaba en modo de restauración. Conservar el borrador no incrementa el contador. El profesional tiene su propia confirmación antes de restaurar un borrador modificado.

Prueba controlada con los mismos dos casos de agenda.spec.ts de H contra dos compilaciones aisladas. Chromium 138, Playwright, un trabajador por versión, HTML local mínimo con la página Inertia Identity/Preview y qa=tools. Sin Laravel ni acceso al puerto del operador. El lanzador inicial de Chromium carecía de binario y la primera plantilla local no suministraba el JSON de Inertia en script. Se corrigió el entorno temporal antes de medir, sin editar fuentes de producto.

| Caso | Padre c34c9ac | H d462a32 |
|---|---|---|
| Administración, restauración reiterada | Falla en línea 760, sigue indicando Personalizado tras descartar | Pasa en 1,3 s. Conserva 06:00, descarta a 08:00–18:00, repite y comprueba herencia tras guardar y reabrir |
| Profesional, cambios pendientes | Falla en línea 889, falta weekly-unsaved-confirm | Pasa en 1,1 s. Restauración limpia directa, cancelar conserva lo guardado, conservar y descartar funcionan, guardar devuelve Heredado |

Build de H con vue-tsc y Vite correcto. Fase Vite 3,42 s en H y 3,53 s en el padre. H 2/2 en 3,1 s totales. Las 35 pruebas completas siguen siendo evidencia de OC. Conformidad técnica acotada a ambas regresiones. Sin promoción ni merge.

## 19. Lectura selectiva · Ensayo de compatibilidad y volumen · 14 de diciembre de 2026

Copia desechable de c34c9ac. Se simuló estado activo únicamente en la copia de laboratorio para examinar la ruta de validación. No hay despacho ni cambio real de estado. El generador genérico (árbol 69837d9faa610581126e3f67b45d26886965c9d5) falla al validar un recibo histórico sin base (KeyError). El núcleo de LogSalud mantiene la excepción acotada D-061 por digest. Al combinar en memoria la consulta nueva con los validadores de LogSalud, estos rechazan correctamente tratar trial_only como trabajo formal. El comando de extracción no se ejecutó con éxito. No trasplantar el núcleo completo ni desactivar estas protecciones.

Simulación independiente del volumen de salida, sin ejecutar OC. En orden AdminAgendaPanel.vue, WeeklyHoursEditor.vue, AgendaPanel.vue y agenda.spec.ts, los cuatro archivos completos suman 104.500 bytes. Se reprodujo únicamente el recorte de ventanas del generador en dos búsquedas (hasta tres coincidencias, cinco líneas previas y siete posteriores, 4.000 caracteres por archivo, JSON compacto ASCII).

- personRestore, requestRestore, WeeklyHoursEditor, weekly-restore dieron 6.657 bytes. La primera búsqueda de personRestore encontró 8 coincidencias y las tres primeras no incluían la clave de línea 530.
- :key="person.id, guardRestore, function openHours, restoring inheritance inside dieron 2.957 bytes adicionales, incluyendo la clave.
- Total 9.614 bytes, 90,8 % menos frente a leer los cuatro archivos completos. Estimación retrospectiva con conocimiento del defecto y anclas escogidas a posteriori. No equivale a ahorro real de tokens, tiempo o dinero. No demuestra suficiencia para programar.

Decisión de diseño propuesta — mostrar de forma compacta las posiciones adicionales omitidas y admitir consultas de solo lectura para pilotos con autorización y base explícitas, separadas del despacho de producto. Conservar validación de alcance e históricos del proyecto. Comparar después en sesiones equivalentes con y sin consulta selectiva.

## 20. Generador · Prueba real del lector sobre el despacho F-003-H · 14 de diciembre de 2026

PR #2 de marioromero/harness-h-brido-1, commit 34d7e9b2c0edd0e67c007ad38dd7154ed441b899. El árbol publicado coincide con el ensayado. Se añadió la ubicación de coincidencias 4 a 15 y la última para listas mayores. Se conservan las tres ventanas originales. Una consulta de piloto recibe ID y SHA explícitos. Comprueba rama, commit único del paquete sobre su base, autoridad declarada, estado, grupo, fase y archivos exactos. Lee blobs del despacho. La dirección de ARCH debe existir fuera del comando. No acredita identidad, concede permisos de edición ni convierte un piloto en entrega.

Se usó un clon aislado limpio en codex/agenda-regression-guards, HEAD c34c9ac1b778234090b7978fa910065eac6fbd41, estado real READY sin paquete activo. Python 3.12.16 con -P y PYTHONPATH dirigido al generador solo en el proceso del lector. Se conservó el núcleo instalado del proyecto. No hubo sync, claim, cambios de estado ni modificaciones del producto. Se confirmó git status limpio. El generador genérico sigue sin ser un sustituto directo de la validación de recibos históricos de LogSalud.

### Medición de salida y tiempo

Se repitieron las dos listas de anclas del registro 19 con python -P -m harness context --trial F-003-H seguido del SHA completo y cuatro pares --excerpt. Cinco repeticiones por lista con procesos nuevos, sin OC. Salidas idénticas en cada repetición, incluido el salto de línea. Tiempo de pared en ms, incluyendo arranque y Git.

| Lista | Bytes | Muestras en ms | Mediana en ms |
|---|---:|---|---:|
| Inicial | 6.693 | 84,6 / 96,4 / 72,1 / 92,5 / 72,3 | 84,6 |
| Ampliación | 2.958 | 73,3 / 69,0 / 99,4 / 91,0 / 82,1 | 82,1 |

La primera consulta reportó las ocho posiciones de personRestore (45, 122, 200, 205, 218, 522, 530 y 538). La segunda devolvió la ventana de la clave en 530. Total 9.651 bytes frente a 104.500 de cuatro fuentes completas, reducción de salida del 90,76 %. Es una comparación de volumen en este caso retrospectivo. No se midieron tokens del modelo, velocidad de programación ni coste. Consultas elegidas con conocimiento previo del defecto.

Validación local de contratos y diff limpia. 10 pruebas del lector y 93 de la suite incluyendo las 10, suite final en 13,516 s. GitHub Actions 49404050315 al registrar la medición — Validate project contracts success, Harness regression (ubuntu-latest) success, Harness regression (windows-latest) in_progress.

### Próxima comparación con OC

Dos sesiones vacías, misma versión del modelo, misma revisión y pregunta de diagnóstico de solo lectura. A con búsqueda habitual dirigida, B con extractos y ampliación si es necesaria. Invertir el orden en otra pareja solo si aporta información. Comparar acierto de ambas causas, líneas pertinentes, herramientas, contexto máximo, compactación, duración y coste si se expone. Separar preparación y espera. No confundir acceso a la causa conocida con una tarea de descubrimiento a ciegas. No repetir compilación ni suites para este diagnóstico.

Pregunta prevista sobre la revisión c34c9ac — determinar cuándo se conserva un horario personalizado después de restaurar, qué ocurre al editar tras reconocer un conflicto y qué pruebas cubren ambas decisiones. Limitar la inspección a WeeklyHoursEditor.vue y tests/ui/agenda.spec.ts. Usar los mismos símbolos iniciales en ambas sesiones. En A, búsquedas nativas. En B, lector externo anclado a 34d7e9b y ampliación selectiva. Esta comparación aún no se ha ejecutado con un modelo.

## 21. A/B de lectura · Resultado A y preparación de B · 14 de diciembre de 2026

La CI del generador 34d7e9b terminó en verde en contratos, Ubuntu y Windows (run 49404050315). No se integró en main.

A — sesión informada por el operador con DeepSeek V4.1 Flash 1214 (deepseek/deepseek-flash), estrategia nativa, revisión solicitada c34c9ac. El informe de OC no incluye comprobación independiente de su HEAD ni lista de llamadas. Una sesión de lectura, 20,297 s hasta el snapshot, 5 pasos medidos, 11 herramientas, contexto inicial 5.189, pico y último 27.400, diferencia 22.211, mayor incremento 9.113 al paso 3. Cero marcadores de compactación. No hay datos de coste ni desglose de tokens. Los null de edición son esperables. La diferencia pico menos inicio es un indicador de crecimiento observado, no consumo facturable.

### Comprobación independiente de calidad

Inspección estática en c34c9ac. WeeklyHoursEditor.vue 74–80, 134–140, 181–211 y 382. Restaurar sin modificar permite eliminar la personalización. Una modificación que se aparte del original y dispare el observador cancela la restauración. Volver después a los valores generales puede dejar una personalización idéntica que no heredará cambios futuros. Es una decisión funcional pendiente, no necesariamente un defecto. Cambiar el borrador revoca el reconocimiento. Si quedan citas afectadas hay que confirmar otra vez. Si desaparecen los conflictos, aún deben cumplirse las validaciones normales.

agenda.spec.ts 627–650 prueba la edición posterior a la restauración desde administración. No acredita por sí misma el flujo del profesional. Las cuatro confirmaciones en 443, 824, 840 y 920 pasan al guardado sin editar de nuevo. OC identificó esa laguna, la vuelta manual a valores idénticos y la combinación con restauración. No se ejecutaron pruebas de interfaz en este diagnóstico.

### Snapshot original A

```json
{
  "status": "LOCAL_PROVISIONAL",
  "elapsed_s": 20.297,
  "first_successful_edit_tool_start_s": null,
  "edit_step": null,
  "edit_input_plus_cache_read": null,
  "root_tools_before_edit": null,
  "root_steps": 5,
  "measured_steps": 5,
  "root_input_plus_cache_read": {
    "first": 5189,
    "peak": 27400,
    "last": 27400,
    "largest_rise": 9113,
    "rise_at_step": 3
  },
  "sessions": 1,
  "tools": 11,
  "compaction_markers": 0,
  "missing_timestamps": 0
}
```

B pendiente. En un clon de laboratorio con el despacho real, la consulta de restoreIsExact, agreed y weekly-restore mediante el lector aislado devolvió 5.567 bytes en Linux. Resultado idéntico al de la invocación externa y git status limpio. Esa medida del lector no es el contexto del modelo. El comando de auditoría del proyecto se mantiene separado. Comparar calidad y luego pico, diferencia desde el inicio, tiempo y herramientas. Una pareja A/B con orden fijo solo permite inferencias exploratorias.

## 22. A/B · Diagnóstico B y fallo de captura · 14 de diciembre de 2026

Informe del operador, deepseek/deepseek-flash (DeepSeek V4.1 Flash 1214). Resultado cualitativo consistente con A para las dos preguntas. Identificó la personalización posterior a restaurar y editar, la pérdida del reconocimiento al modificar el borrador, los dos casos según persistan o desaparezcan conflictos y la vuelta manual a valores heredados. La cobertura de agenda.spec.ts 627–650 se ejecuta como administrador. El informe B no demuestra por sí solo el uso efectivo del lector ni cubre explícitamente el cuarto reconocimiento de línea 920. Sin ejecución de build ni Playwright según OC.

El comando de auditoría usó el ID como argumento posicional y terminó con código 1, sin JSON. En c34c9ac, harness/__main__.py 113–117 asigna el posicional a packet y reserva --session para la sesión. harness/audit.py 463–469 rechaza packet en snapshot antes de consultar el export. El prompt pedía el ID sin dar la sintaxis exacta. Mejora propuesta para futuros despachos — incluir el comando literal con --session y un mensaje de uso accionable.

Recuperación pendiente por CLI desde el directorio original, sin nuevo turno del modelo. La captura tardía usa el reloj de recuperación, una ventana de 24 horas y puede incluir el intento fallido y la respuesta final. Separarla del corte original de A. No atribuir ventajas en tiempo, pasos ni contexto hasta alinear los cortes y comprobar la ejecución del lector. No se conoce el coste.

## 23. A/B · Captura recuperada de B · 14 de diciembre de 2026

El operador recuperó el snapshot de la sesión B con --session en el clon del experimento. El comando se ejecutó fuera del modelo. Una sesión por condición, orden A y después B, mismo modelo declarado. No hay telemetría de coste.

| Indicador | A nativa | B con lector solicitado | B menos A |
|---|---:|---:|---:|
| Entrada + caché inicial | 5.189 | 5.346 | +157 |
| Pico observado | 27.400 | 24.257 | −3.143 (−11,47 %) |
| Pico menos inicio | 22.211 | 18.911 | −3.300 (−14,86 %) |
| Mayor salto entre pasos | 9.113 en 3 | 8.430 en 4 | −683 (−7,49 %) |
| Pasos medidos | 5/5 | 8/8 | +3 |
| Herramientas | 11 | 12 | +1 |
| Compactaciones | 0 | 0 | 0 |
| Segundos hasta la captura | 20,297 | 334,507 | Cortes distintos |

La sesión B empezó con una entrada algo mayor y aun así registró menor pico. Ambos informes resolvieron las dos preguntas y encontraron el vacío de reconfirmación. No hay prueba de ahorro monetario ni de tiempo. El reloj de B incluye la espera hasta la recuperación. Su muestra puede incluir el fallo y la respuesta de cierre, por lo que tampoco se atribuye la diferencia de pasos al lector. El volumen de texto del registro 20 corresponde a otro conjunto de cuatro archivos y otras consultas. No es un pronóstico del ahorro de contexto del modelo en esta prueba de dos archivos.

Decisión provisional — mantener el lector opcional. Antes de recomendarlo por defecto, confirmar en los eventos nativos que se ejecutó con éxito, identificar el corte previo al intento de snapshot y comparar más tareas con el orden alternado si el resultado justifica el coste. Ninguna nueva ejecución de pago para recuperar los datos actuales.

### Snapshot recuperado B

```json
{
  "status": "LOCAL_PROVISIONAL",
  "elapsed_s": 334.507,
  "first_successful_edit_tool_start_s": null,
  "edit_step": null,
  "edit_input_plus_cache_read": null,
  "root_tools_before_edit": null,
  "root_steps": 8,
  "measured_steps": 8,
  "root_input_plus_cache_read": {
    "first": 5346,
    "peak": 24257,
    "last": 24257,
    "largest_rise": 8430,
    "rise_at_step": 4
  },
  "sessions": 1,
  "tools": 12,
  "compaction_markers": 0,
  "missing_timestamps": 0
}
```

## 24. B · Reconstrucción por pasos y comprobación del alcance de la primera consulta · 14 de diciembre de 2026

Fuente — metadatos de sesión extraídos por el operador. Cada segundo indica el final del paso desde el primer mensaje. El script etiquetó comandos por coincidencia de texto. completed es el estado de la herramienta, no garantiza el código de salida del proceso. La propia auditoría fallida lo ilustra.

| Paso | s acumulados | Entrada + caché | Cambio | Herramientas de ese paso |
|---|---:|---:|---:|---|
| 1 | 3,31 | 5.346 | — | lector optimizado |
| 2 | 5,81 | 7.329 | +1.983 | 2 grep |
| 3 | 7,36 | 10.473 | +3.144 | 3 read |
| 4 | 11,96 | 18.903 | +8.430 | grep y read |
| 5 | 13,25 | 22.125 | +3.222 | 2 read |
| 6 | 16,37 | 23.735 | +1.610 | shell |
| 7 | 18,58 | 24.122 | +387 | intento de auditoría |
| 8 | 27,72 | 24.257 | +135 | respuesta final |

La sesión B invocó el lector primero. Hasta finalizar el paso 6, antes del paso de auditoría, hubo 11 herramientas, 6 pasos y un incremento de 18.389. A registró 11 herramientas, 5 pasos y un incremento de 22.211. En ese corte aproximado el pico de B es 13,38 % inferior y el incremento 17,21 % menor. El inicio exacto de la invocación de auditoría no está en este extracto. El reloj del snapshot A (20,297 s) no equivale al de la respuesta final B (27,72 s). El tiempo entre esa respuesta y la captura manual fue de unos 306,79 s. Sin afirmación de velocidad ni ahorro económico. Los saltos siguen a las herramientas del paso anterior. No se conoce el coste individual, los rangos de read ni la finalidad de shell. No inferir duplicación solo por el número de herramientas.

### Reproducción de consultas en laboratorio

Despacho c34c9ac, lector 34d7e9b, sin llamadas al modelo. Repetir las tres anclas prescritas en B produjo los mismos 5.567 bytes del registro 21. El editor mostraba el observador y la decisión de guardado, y enumeraba 184, 355, 375 y 382 sin mostrar su código. El fragmento de agenda.spec.ts se limitaba a la zona 686–722 con una discontinuidad. No contenía la prueba 627–650 ni las cuatro confirmaciones de 443, 824, 840 y 920.

Una consulta retrospectiva añadió hoursPending y weekly-keep-bookings al editor, y manual edits after y weekly-keep-bookings al spec. Resultado 10.970 bytes. Incluyó los cuatro puntos faltantes del editor, el comienzo del caso 627 y tres de cuatro confirmaciones. Señaló 920 en more_lines. Todavía faltaban el final del caso 627–650 y el cuerpo de la cuarta coincidencia. omitted_lines=0 mide truncamiento dentro de las ventanas elegidas, no cobertura de todas las coincidencias. Git limpio.

Decisión — conservar la consulta opcional. Priorizar una segunda lectura por rangos exactos elegidos a partir de coincidencias e indicar qué posiciones solo se enumeran. Evitar ampliar automáticamente todos los fragmentos o imponer topes de herramientas. Los resultados actuales no exigen repetir la sesión pagada.

## 25. Lectura por rangos · Ensayo retrospectivo y preparación de C · 14 de diciembre de 2026

Generador PR #2, 0e1d8e59a75eae0158e4c9be12ecbbd7b8847aa8, árbol comprobado 939a6c4653a8c0dc791e07c919c0c8ae75c72445. Se añadió context --lines con intervalos inclusivos, múltiples archivos, fusión de solapamientos y rechazo de coordenadas inválidas o fuera del archivo. La búsqueda literal indica location_only para posiciones enumeradas sin contenido de la fila y clipped_lines para filas recortadas. Ambas rutas comparten límites, autorización, alcance, exclusiones y redacción. El lector sigue siendo opcional. No se instaló en el producto. Se conserva el comando audit de LogSalud para las mediciones.

Validación local — 14 pruebas específicas incluidas en 97 aprobadas en 13,803 s. Contratos y git diff --check correctos. GitHub Actions 49410249389 aprobó contratos y regresiones en Ubuntu y Windows.
### Reproducción sin modelo

Misma base c34c9ac y los mismos dos archivos que A/B. Se eligieron 19 referencias conocidas para medir recuperación de líneas, sin evaluar aún la capacidad de descubrimiento. WeeklyHoursEditor.vue 74,134,184,192,198,206,355,375,382 y agenda.spec.ts 443,627,641,650,691,705,715,824,840,920.

1. Anclas del editor restoreIsExact y agreed. Anclas de pruebas weekly-restore, weekly-keep-bookings y manual edits after. Resultado 8.888 bytes. De 19 referencias aparecieron 12 con contenido. Se identificaron por posición adicional 184,355,375,382 del editor y 920 del spec.
2. Intervalos del editor 117-119,181-186,354-356,374-376,381-384 y del spec 635-650,914-922. Resultado 3.015 bytes. Se recuperaron las 7 referencias restantes y contexto contiguo. Cero filas repetidas entre consultas y ninguna fila omitida por el presupuesto.

Total 11.903 bytes frente a 67.363 de los dos archivos completos (82,33 % menos). El denominador es una lectura completa hipotética. No es el consumo medido de A o B. No confundir recuperación de 19 líneas escogidas con cobertura funcional íntegra.

| Invocación | Consulta | Muestras ms | Mediana ms |
|---|---|---|---:|
| Módulo externo | Literales | 75,9 / 77,7 / 70,2 / 72,1 / 87,7 | 75,9 |
| Módulo externo | Rangos | 73,3 / 69,1 / 71,9 / 79,7 / 75,0 | 73,3 |
| Lanzador temporal leer.py | Literales | 133,6 / 83,4 / 78,7 / 66,3 / 90,5 | 83,4 |
| Lanzador temporal leer.py | Rangos | 66,6 / 80,7 / 83,9 / 68,0 / 111,2 | 80,7 |
| Lanzador final con ID y SHA fijos | Literales | 92,7 / 88,3 / 67,1 / 70,8 / 63,6 | 70,8 |
| Lanzador final con ID y SHA fijos | Rangos | 75,1 / 92,8 / 96,6 / 80,2 / 74,8 | 80,2 |

Cinco procesos por medición en Linux. Salida estable para cada invocación. Lanzador ensayado desde .harness/.run/ab-c con el árbol publicado. Clon sin cambios rastreados.

### Diseño de la prueba C

Sesión nueva, mismo modelo y mismo caso, sin dar rangos ni soluciones. Conservar los tres puntos iniciales de A/B para que OC decida las ampliaciones. Dar el formato del comando de rangos y la sintaxis --session explícita. Primero evaluar calidad sobre los dos flujos, evidencia y vacíos. Después comparar pico menos inicio, duración hasta la captura y herramientas. No imponer un máximo de lecturas ni obligar a usar un segundo comando si el diagnóstico necesita otra vía. Registrar limitaciones de orden, variación del modelo y tamaño del prompt. Esta prueba está pendiente y no es un resultado de pago.

## 26. C · Ensayo inválido por diferencias locales · 14 de diciembre de 2026

DeepSeek V4.1 Flash 1214, deepseek/deepseek-flash, coste no disponible. OC informó de cambios rastreados y rechazo del lector por falta de limpieza. Continuó con grep, read y git diff. El operador informó que OC no escribió durante esta revisión. Se desconoce el origen de las modificaciones. El bloque de preparación anterior comprobaba HEAD y mostraba git status, pero no detenía el lanzamiento ante un estado modificado. Además el prompt permitía otras vías de lectura sin distinguir un fallo de precondición de un fragmento insuficiente.

Contraste directo contra c34c9ac1b778234090b7978fa910065eac6fbd41. WeeklyHoursEditor.vue (blob 2bbd196edc16cc1e9f17d8cdf19b7e7752ec22e5) tiene watch(draft) en 205 y no contiene weekly-restore-confirm ni restorePrompt. En el informe aparecen la línea 221 y esos identificadores. tests/ui/agenda.spec.ts (blob 28d94d98033c8d3deed48193ca8b42ce5797a191) inicia en 652 la prueba de cambio de editores administrativos, no la de restauración profesional indicada por C. Las referencias no corresponden a la base de A/B. No aceptar las supuestas nuevas coberturas ni concluir que un modelo o lector es peor. El diagnóstico general de invalidación del reconocimiento coincide con la revisión previa.

Se excluye de la comparación de rendimiento. Se conservan 160,041 s hasta el snapshot, 18 herramientas, 7 de 8 pasos medidos, crecimiento observado de 23.110 y mayor salto de 11.551 en paso 7. No consta cuánto tiempo correspondió a la incidencia ni si el paso sin contador tuvo mayor contexto.

### Snapshot original C

```json
{
  "status": "LOCAL_PROVISIONAL",
  "elapsed_s": 160.041,
  "first_successful_edit_tool_start_s": null,
  "edit_step": null,
  "edit_input_plus_cache_read": null,
  "root_tools_before_edit": null,
  "root_steps": 8,
  "measured_steps": 7,
  "root_input_plus_cache_read": {
    "first": 5431,
    "peak": 28541,
    "last": 28541,
    "largest_rise": 11551,
    "rise_at_step": 7
  },
  "sessions": 1,
  "tools": 18,
  "compaction_markers": 0,
  "missing_timestamps": 0
}
```

### Control de recuperación

Se reprodujo el rechazo en un clon desechable con una diferencia de modo de archivo preparada en el índice. Un segundo clon local sin enlaces duros desde ese origen conservó la revisión de despacho, quedó limpio y el lector devolvió correctamente las líneas 205 y 652. El estado del origen quedó intacto. Este ensayo prueba el aislamiento, no explica el origen de las modificaciones del operador.

C2 pendiente. Usar un clon nuevo del mismo commit con el lector temporal. Verificar SHA, limpieza y ejecución real del lector antes de abrir sesión de pago. Si la consulta falla, detener el diagnóstico. No descartar, guardar temporalmente ni publicar cambios locales para ejecutar una medición.

## 27. C2 · Verificación previa del operador en Windows · 14 de diciembre de 2026

El operador creó logsalud-c2 mediante clonación local sin enlaces duros, sobre codex/agenda-regression-guards. Superó la comprobación de HEAD c34c9ac1b778234090b7978fa910065eac6fbd41 y git status --porcelain vacío. Tras copiar el lector temporal, git status -sb mostró solo la rama y su seguimiento. El origen es el clon local. No se requiere publicación.

La consulta conjunta --lines devolvió sin omisiones el inicio de la prueba de cambio de editores administrativos en tests/ui/agenda.spec.ts 652 y el observador del borrador en WeeklyHoursEditor.vue 205. Las dos referencias coinciden con la base. Se probó el funcionamiento del lector copiado, sin verificar por separado el digest del ejecutable. No se han recibido aún métricas de C2. Preparación fuera de la sesión del modelo. Si el lector falla, interrumpir la medición y distinguirla de un diagnóstico válido.

## 28. C2 · Ensayo interrumpido por rango fuera del archivo · 14 de diciembre de 2026

OC comunicó que la segunda consulta devolvió BLOCK: line range outside source or reversed. El modelo se detuvo siguiendo la instrucción de ARCH. No se entregó un diagnóstico evaluable. El mensaje anterior combinaba extremos invertidos y fuera de archivo. No se recibieron los intervalos exactos, por lo que se conserva la interpretación de OC sin atribuirle un intervalo concreto. Modelo informado deepseek/deepseek-flash (DeepSeek V4.1 Flash 1214). Coste desconocido.

Tiempo hasta la captura 13,28 s. Dos herramientas y dos pasos medidos. Entrada más caché 5.489 a 7.877, aumento 2.388. Sin marcadores de compactación. Excluir de comparaciones de eficiencia y calidad con A/B. La tarea no terminó y el informe no permite atribuir la subida a una operación concreta.

### Snapshot original C2

```json
{
  "status": "LOCAL_PROVISIONAL",
  "elapsed_s": 13.28,
  "first_successful_edit_tool_start_s": null,
  "edit_step": null,
  "edit_input_plus_cache_read": null,
  "root_tools_before_edit": null,
  "root_steps": 2,
  "measured_steps": 2,
  "root_input_plus_cache_read": {
    "first": 5489,
    "peak": 7877,
    "last": 7877,
    "largest_rise": 2388,
    "rise_at_step": 2
  },
  "sessions": 1,
  "tools": 2,
  "compaction_markers": 0,
  "missing_timestamps": 0
}
```

## 29. Generador · Límites de lectura por archivo · 14 de diciembre de 2026

PR #2, commit 9c3a435bd034c7d3a3aeed3b64e6c6ed686c8030, árbol de GitHub igual al local de prueba de26d2980ecd948790ca429000be817dec3aac9f. El lector informa line_count en ambos modos. El límite de 300 líneas por intervalo se comprueba antes de recortar. Si el extremo final rebasa el archivo, devuelve las filas existentes y señala trimmed_at_eof. Si el inicio ya lo supera, informa past_eof y conserva las demás selecciones. Se mantienen los rechazos de intervalos invertidos o mal formados y las validaciones de permisos, archivos y revisión.

Ensayo independiente sobre c34c9ac con intervalos elegidos en laboratorio. Antes, 380–430 del editor y 627–650 de pruebas devolvían código 1 sin resultados. Después, devuelve 380–405 y 627–650 (26 y 24 filas). Una segunda combinación, 406–420 y 995–1010, dio cero y seis filas. Los extremos exactos 405 y 1000 devolvieron una fila por archivo. Se contrastaron los textos y números contra las fuentes. Se verificó también el lanzador previsto para C3 con 405–430 y 1000–1002. Sin cambios rastreados en LogSalud.

Regresión local — contratos y git diff --check correctos. 18 pruebas del lector incluidas en 101 aprobadas en 13,947 s. Repetición retrospectiva del registro 25 con el nuevo lector y las mismas 19 referencias. Sin omisiones ni duplicación entre las dos consultas. Literales 8.923 bytes, tiempos 66,2 / 75,9 / 98,9 / 89,4 / 88,8 ms. Rangos 3.050 bytes, tiempos 95,9 / 71,7 / 72,3 / 64,3 / 62,0 ms. El total aumenta 70 bytes por los recuentos de líneas. No representa consumo de tokens ni pruebas de un agente.

Para C3, verificar el lector nuevo antes de abrir OC, permitir corregir errores de sintaxis o límites de intervalos y detenerse ante una discrepancia de base, estado o alcance. No sustituir el lector si no arranca. C3 pendiente.

### Corrección de la prueba de portabilidad

En GitHub Actions 49413793812 pasaron contratos y Ubuntu. En Windows la prueba test_empty_source_and_outside_only_never_invent_lines esperaba dos líneas y recibió cuatro. El fixture escribía CRLF explícito en modo texto y Windows volvía a traducir el salto. El commit 80d2143179986a9cf98eeab216ef6ba2c0186562 limita el cambio a tests/harness/test_excerpts.py. Usa bytes exactos para archivo vacío, LF y CRLF y conserva las aserciones. No se cambió la lógica de lectura. Repetición local de 101 pruebas en 13,555 s, contratos y diff correctos.

GitHub Actions 49414544235 sobre 80d2143 completó contratos, regresión Ubuntu y regresión Windows con éxito. Sin merge ni cambios de producto.

### Ampliación de C2 · Sin nueva muestra

El informe ampliado coincide campo por campo con el snapshot del registro 28. Precisa dos invocaciones, la primera con cinco --excerpt y la segunda con dos --lines. La primera permitió observar restoreIsExact, restoreHours, clearWeek/writeWeek y el observador de WeeklyHoursEditor.vue (73–80, 134–140, 192–200 y 205–211), además del flujo weekly-restore en agenda.spec.ts 686–722. Quedó pendiente examinar las pruebas de conflictos y la edición posterior al reconocimiento. No hay rangos exactos ni identificador de sesión para demostrar una ejecución distinta.

Verificación en GitHub de harness/context.py. El mensaje literal «line range outside source or reversed» aparece en 0e1d8e5 (blob 5b34dad70a471c4ba45c45f84043def346318e97) y está ausente en 80d2143 (blob 7431873f2ef13f69d69092a55a8d18a81cf162df). La segunda versión distingue rangos invertidos y recortes al final. No atribuir el bloqueo a C3 sin evidencia de la versión efectivamente invocada. Se mantiene una sola observación de C2.

## 30. C3 · Lanzador ausente en la ruta invocada · 14 de diciembre de 2026

OC informó un intento fallido, sin resultado de lectura. Python devolvió Errno 2 al intentar abrir .harness/.run/ab-c3/leer.py en logsalud-c2. No se ejecutó el lector. No consta si se completó la instalación en ese directorio. El instalador propuesto dependía de copiar leer.py de la carpeta anterior y un directorio de destino parcial podía impedir repetir git clone. Son hipótesis, no causas demostradas.

El primer valor (5.489), el salto de 2.388 en paso 2 y la duración acumulada son compatibles con continuación de C2. Sin ID verificable no se puede asegurar. El único intento de esta intervención no se equipara a las cuatro herramientas de la sesión. Se excluye de comparaciones de calidad, tiempos, coste y eficiencia. Coste no expuesto, modelo informado deepseek/deepseek-flash.

### Snapshot recibido

```json
{
  "status": "LOCAL_PROVISIONAL",
  "elapsed_s": 1317.838,
  "first_successful_edit_tool_start_s": null,
  "edit_step": null,
  "edit_input_plus_cache_read": null,
  "root_tools_before_edit": null,
  "root_steps": 5,
  "measured_steps": 5,
  "root_input_plus_cache_read": {
    "first": 5489,
    "peak": 11266,
    "last": 11266,
    "largest_rise": 2388,
    "rise_at_step": 2
  },
  "sessions": 1,
  "tools": 4,
  "compaction_markers": 0,
  "missing_timestamps": 0
}
```

En laboratorio se comprobó que el blob de context.py es 7431873f2ef13f69d69092a55a8d18a81cf162df y que el lanzador generado directamente devuelve 405 y 1000 con recorte explícito de ambos intervalos. Esto no verifica la instalación de Windows. Para recuperar, preparar un directorio nuevo sin reutilizar el lanzador previo, exigir la prueba funcional antes de abrir sesión y separar los datos de arranque de la medición del agente.
