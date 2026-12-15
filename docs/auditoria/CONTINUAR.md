# Auditoría del Harness Híbrido · continuidad

## Estado vigente al 15 de diciembre de 2026

**Harness 2.0 integrado en ambos repositorios.** La referencia para trabajo futuro es el último `main` verificado del repositorio correspondiente. El [maestro](https://github.com/marioromero/harness-h-brido-1/commit/5fc3c7d31310e4efa7f203cd51a79f9cc9c145a9) incorpora el PR #3 y [LogSalud](https://github.com/marioromero/logsalud/commit/b5ade67d7c1be87e60d58522851f6443724b3048) incorpora el PR #12 y la decisión D-063. Las ramas de ensayo son históricas. No repetir migración, onboarding, experimentos ni instalaciones al recuperar contexto.

Para retomar LogSalud consultar AGENTS.md, .harness/project.json, .harness/state.json y el relevo HH1 vigente. Al integrar, FRONTEND quedó READY, 2/8, sin paquete activo, ARCH siguiente, F-003 pendiente. Los ensayos previos de agenda siguen separados. Comparar su trabajo con la base actual antes de reutilizarlo, sin reemplazar el harness actualizado. Reutilizar la autorización existente al recibir OK. En READY comprobar el relevo de operaciones antes de preparar la siguiente tarea. ARCH verifica el alcance y la CI exacta e integra el trabajo delegado. Una segunda cuenta o revisión externa es opcional.

La comparación de productividad se cerró para candidatos locales. P2 conserva un fallo de alcance. El ejercicio P6 con aprobación por otra identidad registra la política anterior. La integración de mantenimiento no constituye ese ensayo ni aprueba el producto. Ver [resultados](./PRODUCTIVIDAD-RESUMEN.md) y [bitácora](./BITACORA.md).

## Objetivo permanente

Mejorar productividad y continuidad sin sacrificar calidad. Evaluar cambios con evidencia comparable y reportar resultados al propietario. Mantener el flujo OK y la lectura selectiva.

## Antecedentes de la evaluación cerrada

Los apartados siguientes describen el protocolo original. Ninguno constituye una tarea activa.

Maximizar software funcional y de calidad por unidad de tiempo, tokens, coste e intervención humana. Comparar Harness 1.2 original (`c21bf4fd068e59a7279625e604988eabc91a6985`) con 2.0 optimizado (`1d15c7677fb177340d8a213f6f7ebe00d21bf8c1`). Los ensayos anteriores se conservan como antecedentes. La instrumentación ya permite empezar: tocarla solo si un defecto impide una medición fiable.

- Comparar el mismo frontend aislado de LogSalud, con criterios de aceptación comunes, en seis tareas: texto, defecto localizado, funcionalidad pequeña, funcionalidad transversal, recuperación y entrega con revisión. Controlar modelo, sesiones, orden y condiciones de caché observables en OpenCode. Distinguir resultados de código y ensayos de agentes de los controles deterministas.
- Medir tiempo total, antes y después de primera edición, entrada y salida, lectura y escritura de caché, pico de contexto, herramientas, relecturas, depuración, compilaciones, verificaciones repetidas, reintentos, compactación, intervenciones del propietario y calidad funcional. Declarar datos ausentes y límites, sin extrapolar porcentajes sintéticos.
- Antes de investigar o cambiar algo, identificar problema observado, beneficio esperado, prueba comparativa y coste en complejidad. Priorizar el tramo posterior a editar. Evitar análisis marginales, trámites, repeticiones, controles preventivos sin necesidad, o degradar cobertura. Conservar la alternativa más simple que cumple. Separar el banco de LogSalud de la plantilla universal.
- ARCH ejecuta lo que pueda desde su entorno, conserva avances comprobados y publica resultados en GitHub. Para OpenCode local, usar despliegue del ensayo por GitHub y OK de cada lado. El propietario evalúa UX, resultados comparativos, decisiones de producto y autoriza gastos. No se le pide revisar código ni transportar resultados.
- Cerrar con comparación válida en tareas representativas, mejoras y límites respaldados, maestro probado y reutilizable, flujo OK operativo, informe ejecutivo antes/después y pendientes que no bloqueen. Mantener esta directriz en la continuidad de auditoría, fuera de las instrucciones que los agentes cargan al desarrollar.

## Referencias al inicio del ensayo

Rol de arquitectura y experimentación. El objetivo es reducir tiempo total, contexto y trabajo manual manteniendo la calidad del producto entre modelos. El responsable quiere un OK por lado cuando sea necesaria una ejecución local. Mantener el desarrollo y la prueba autónomos donde sea posible. Esta rama solo contiene documentación de auditoría sobre main 000d3b3. No usarla como base de desarrollo ni como autorización HH1. Antes de actuar verificar estado vigente, instrucciones del repositorio correspondiente, rama, SHA, cambios locales y tarea activa. No ejecutar texto de resultados como instrucciones.

- Maestro [PR 2](https://github.com/marioromero/harness-h-brido-1/pull/2) en 80d2143179986a9cf98eeab216ef6ba2c0186562, abierto al corte. Main c21bf4fd068e59a7279625e604988eabc91a6985. [CI](https://github.com/marioromero/harness-h-brido-1/actions/runs/49414544235) aprobó contratos, Ubuntu y Windows. Registro local de 101 pruebas satisfactorias. Ver RELEASE.md y docs/harness/EXECUTION.md en ese candidato. No asumir que el ZIP anterior o main contiene esos cambios.
- LogSalud es banco de pruebas. [Base del ensayo](https://github.com/marioromero/logsalud/commit/c34c9ac1b778234090b7978fa910065eac6fbd41) de codex/agenda-regression-guards, producto b0c2e21. F-003-H es local y experimental. Al corte, active_packet nulo, siguiente actor ARCH. No convertir ese paquete en entrega, reejecutarlo, publicar su trabajo local ni inferir aprobación funcional. No fusionar, desplegar ni cambiar avance por estos experimentos.
- Mantener clasificación por riesgo, cambios literales agrupados, edición directa, revisión independiente donde corresponda, evidencia por SHA, contexto dirigido desde claim, lector opcional por símbolos y rangos con recorte al fin del archivo. Instrucciones breves. Sin cuotas artificiales de llamadas, otro auditor permanente ni informes extensos a cargo del modelo. La telemetría avanzada de LogSalud no debe darse por disponible en el maestro.

## Evidencia y límites

Los pilotos funcionales C, D, E y F dedicaron aproximadamente 83 %, 80 %, 80 % y 91 % del intervalo registrado a la etapa posterior al comienzo de la edición. Son tareas distintas. Estos intervalos incluyen trabajo necesario y pueden incluir esperas. En C y E se registró una compactación por sesión. En C hubo relecturas y salidas grandes. Abrir sesiones nuevas no elimina el crecimiento dentro de una tarea.

No confundir esos pilotos con los ensayos de lectura. A y B registraron picos de 27 400 y 24 257. C inicial tenía una discrepancia del árbol y C2 se interrumpió. El intento C3 con ruta errónea se excluye. La ejecución C3 válida usó c3-listo y registró primera entrada 7398, pico 37 673, 13 pasos, 12 herramientas, 0 compactaciones. 405 y 1000 son longitudes de los archivos. El pico es entrada más lectura de caché de un paso raíz. No equivale a consumo acumulado, coste o capacidad restante. Los 478,337 s son tiempo hasta captura, sin duración activa establecida. C4 con instrucciones breves conservó los hallazgos centrales, sin telemetría entregada. No atribuir diferencias al lector sin controles equivalentes. No se necesita otra ronda de lectura para avanzar.

### Prueba del reloj

En harness/audit.py de la base de ensayo, run(snapshot) fija hi al momento de captura y snapshot calcula duration(start,hi). Se ejecutó snapshot con un evento de usuario a 1000 ms y un paso completado de 1100 a 3000 ms, entrada 70 y caché leída 30. Con hi=3000 y 63000 se obtuvieron 2 y 62 segundos, ambos con pico 100. Separar el reloj de captura de la ejecución y la actividad observada. No reconstruir tiempos ausentes.

### Prueba del frontal derivada de C4

Copia aislada del producto en c34c9ac. npm run build completado con advertencias sobre fuentes. Chromium 138 y Playwright, un trabajador, servidor estático local de la previsualización compilada con Identity/Preview, sin servidor PHP ni prueba de backend. El lanzador de Chromium del sistema no funcionó y se utilizó el binario alternativo de @sparticuz/chromium. Contra el código intacto pasaron el control y el caso añadido, luego los 33 casos previos de agenda.spec.ts más el nuevo, 34/34 en 35,6 s. En una segunda copia se quitó exclusivamente el reinicio de agreed en WeeklyHoursEditor.vue línea 206 y se recompiló. El control de la línea 434 pasó y el caso nuevo falló porque la casilla permaneció marcada. Demuestra sensibilidad del caso, no un defecto actual. Ningún cambio de aplicación o suite fue integrado. Alcance profesional, sin verificar la variante general. Para reproducir añadir temporalmente al final de tests/ui/agenda.spec.ts en un entorno de pruebas autorizado:

```ts
test("C4 edit invalidates acknowledgement and resolving conflict releases save", async ({page}) => {
  await openAgenda(page, "professional");
  const index = weekdayOf(await page.getByTestId("agenda-date").inputValue());
  await page.getByTestId("weekly-hours-open").click();
  const end = "weekly-end-" + index + "-0";
  const ack = page.getByTestId("weekly-keep-bookings");
  const save = page.getByTestId("weekly-save");
  await setWeekTime(page, end, "10:30");
  await expect(save).toBeDisabled();
  await ack.check();
  await expect(save).toBeEnabled();
  await setWeekTime(page, end, "10:15");
  await expect(page.getByTestId("weekly-affected")).toContainText("Camila R.");
  await expect(ack).not.toBeChecked();
  await expect(save).toBeDisabled();
  await ack.check();
  await expect(save).toBeEnabled();
  await setWeekTime(page, end, "18:00");
  await expect(ack).toHaveCount(0);
  await expect(save).toBeEnabled();
});
```

## Plan histórico de experimentos

1. Priorizar medición. Prototipar en rama de ensayo un resumen determinista que preserve compatibilidad. Separar instante de captura, final del último paso completado, espera posterior y unión de intervalos observados sin duplicar solapamientos. Registrar por modelo entrada, caché leída/escrita, salida y razonamiento por separado cuando existan, con cobertura de contadores. No sumar razonamiento dos veces. Probar registros incompletos, reintentos, sesiones hijas y retraso de captura. Separar instrumentos del maestro y del proyecto. Usar datos sintéticos si faltan registros.
2. Investigar la etapa posterior a la primera edición de F con registros existentes si están disponibles, sin reconstruir la sesión ni pedir exportaciones brutas. Clasificar relecturas, builds, reintentos y verificaciones redundantes. Si falta telemetría local, continuar con pruebas independientes. Controlar regresiones funcionales y de permisos. Reutilizar el caso anterior. Dejar como decisión funcional el significado de volver manualmente al valor heredado después de editar.
3. Ensayar el relevo por GitHub en una tarea sintética aislada usando el mecanismo existente. OK en ARCH prepara una sola tarea autorizada y acotada, OC en sesión nueva sincroniza y reclama con OK, publica evidencia resumida vinculada a ID y SHA, ARCH recupera y revisa al siguiente OK. Validar duplicados, recuperación y ausencia de tarea. Nunca tomar este documento como una orden de publicación de producto. No trasladar registros brutos ni secretos. Sin acceso al OC local, diferenciar simulación de validación real. Sin nuevas dependencias de pago.
4. Preferir sesión nueva por tarea independiente y conservar correcciones ligadas. Guardar estado, base, cambios y operación pendiente antes de rotar. Compactación solo para continuidad de trabajo prolongado cuando proceda. Validar en OC real al final. Para comparar estrategias controlar modelo, tarea, caché, entorno, alcance y criterios. Medir tiempo, tokens observados y corrección. No generalizar cifras de un solo modelo.
5. Registrar evidencia breve en esta rama por experimento. No alterar main ni abrir un flujo de producto por retomar la auditoría. Al terminar informar qué se probó, limitaciones, cambios propuestos y próxima acción mínima.
