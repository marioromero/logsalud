# Auditoría de productividad del Harness Híbrido

## Dictamen de cierre para piloto

Se cierra esta evaluación de productividad con el candidato 2.0 apto para un piloto controlado hasta candidato local. Las cuatro tareas con resultados de calidad equivalentes muestran menos herramientas y salida en 2.0. El cambio trivial tarda prácticamente lo mismo. Las tareas pequeña y transversal muestran una reducción fuerte del trabajo posterior a editar. La recuperación local es más rápida con el mismo diff preservado, aunque su entrada y su pico de contexto aumentan.

La evidencia corresponde a tareas y modelos observados. El recorrido de entrega completa con CI y revisión independiente queda diferido y fuera del alcance aprobado para el piloto. Se conserva el maestro probado en el PR #2. Las herramientas de medición y el runner del banco siguen siendo optativos.

- Base de LogSalud `c34c9ac1b778234090b7978fa910065eac6fbd41`.
- Harness 1.2 `c21bf4fd068e59a7279625e604988eabc91a6985` y Harness 2.0 `1d15c7677fb177340d8a213f6f7ebe00d21bf8c1`.
- OpenCode 2.5.1, DeepSeek Flash, sesiones nuevas y copias aisladas. El orden se alternó entre tareas. Cada comparación aceptada tiene un solo par y los costes de caché del proveedor no estuvieron controlados.
- Los tiempos siguientes miden la ventana del agente hasta candidato local. Separan preparación y verificación del coordinador, que pueden solaparse. No incluyen publicación productiva, CI o revisión real. En P3 se recuperó el fin nativo de 1.2 tras terminar antes el proceso coordinador.

## Tiempo de ejecución

Todas las flechas muestran 1.2 → 2.0. La última columna compara únicamente el tiempo de pared de ese par.

| Tarea | Agente | Hasta primera edición, s | Después de primera edición, s | Cambio del tiempo del agente |
| --- | ---: | ---: | ---: | ---: |
| P1 · Texto | 107,2 → 107,9 s | 57,0 → 31,3 | 50,1 → 76,7 | 0,7 % |
| P3 · Función pequeña | 150,2 → 100,8 s | 65,9 → 61,1 | 84,3 → 39,7 | -32,9 % |
| P4 · Cambio transversal | 260,2 → 113,1 s | 141,6 → 69,9 | 118,5 → 43,2 | -56,5 % |
| P5 · Recuperación local | 152,2 → 106,1 s | — → — | — → — | -30,3 % |

P5 parte de una edición ya hecha. Ambos brazos verificaron el mismo diff y preservaron su HEAD. Los 2/2 casos pasaron sin reescribir el trabajo. P1 aprobado con su caso de aceptación; P3 con 2/2 y P4 con 4/4. Los brazos P1 y P3 no representan el flujo de publicación de un PR.

## Uso del modelo

| Tarea | Entrada acumulada | Salida acumulada | Caché leída acumulada | Pico de entrada + caché leída, por paso raíz |
| --- | ---: | ---: | ---: | ---: |
| P1 · Texto | 78.323 → 19.787 | 5.127 → 3.043 | 693.760 → 365.568 | 75.681 → 24.109 |
| P3 · Función pequeña | 67.771 → 52.260 | 5.694 → 3.064 | 637.568 → 519.808 | 65.486 → 58.504 |
| P4 · Cambio transversal | 232.911 → 54.686 | 16.870 → 5.187 | 2.818.176 → 639.872 | 127.001 → 66.362 |
| P5 · Recuperación local | 63.804 → 71.362 | 5.379 → 3.180 | 767.872 → 680.960 | 75.829 → 80.033 |

Los acumulados incluyen sesiones hijas y la escritura de caché observada fue cero en estos pares. El pico no suma sesiones ni equivale a ventana restante. El proveedor informó razonamiento por separado. No se atribuye precio a estos contadores. No hubo marcadores de compactación ni reintentos del proveedor en las comparaciones emparejadas. La prueba de compactación separada no mostró una ventaja suficiente para compactar al final de cada tarea.

## Trabajo del agente

| Tarea | Herramientas observadas | Relecturas visibles | Compilaciones | Llamadas de comprobación | Comprobaciones repetidas |
| --- | ---: | ---: | ---: | ---: | ---: |
| P1 · Texto | 47 → 30 | 1 → 0 | 0 → 0 | 1 → 3 | 0 → 2 |
| P3 · Función pequeña | 51 → 40 | 2 → 2 | 2 → 1 | 4 → 1 | 2 → 0 |
| P4 · Cambio transversal | 151 → 34 | 28 → 3 | 5 → 1 | 4 → 2 | 2 → 1 |
| P5 · Recuperación local | 65 → 46 | 0 → 0 | 1 → 1 | 1 → 2 | 0 → 1 |

P1 pasó un control independiente con compilación fresca en ambos brazos y el agente ejecutó sus comprobaciones sin compilar. Desde P3, ambos brazos usaron el mismo runner para exigir alcance, compilación actual y pruebas. La instrumentación nativa puede ocultar llamadas bajo una operación de shell y en P5-B hubo lecturas por shell, así que «relecturas visibles» no mide todas las lecturas. En P1 la repetición corresponde al contador del primer protocolo; los posteriores informan repeticiones sobre el mismo contenido cuando está disponible. Los recibos registraron una interacción del propietario por brazo y una del coordinador, sin diferencia entre versiones. En la práctica el propietario activó las tandas mediante OK y entregó el control a ARCH con otro OK. El informe no suma las filas para estimar clics humanos.

## Casos que no permiten comparar tiempos de entrega

- **P2, defecto localizado.** En la primera tanda, 2.0 se detuvo al pasar por un relevo productivo inactivo en el banco, y 1.2 editó código y pruebas fuera del alcance. En la segunda, 1.2 aprobó dentro de alcance y 2.0 aprobó las pruebas funcionales, pero volvió a tocar dos archivos no autorizados. Debe conservarse ese fallo en la evaluación. El runner de laboratorio incorporado desde la tanda siguiente bloquea un diff fuera de alcance y prueba una compilación actual. En el flujo productivo, el candidato 2.0 ya comprueba alcance al preparar la entrega; esta prueba local no ejecutó ese paso del motor.
- **P3 inicial.** Los dos brazos fallaron el caso nuevo y aprobaron la regresión previa. La repetición, con el runner común, dio dos entregas válidas. No se mezclan tiempos de ambos protocolos.
- **P6, entrega real.** Con origin bare, ambos motores publicaron el candidato exacto y toleraron releer el RESULT sin duplicarlo. GitHub, CI y la identidad revisora se simularon. La prueba real quedó bloqueada antes de crear el laboratorio, abrir PR o iniciar workflows. Solo se encontró la cuenta del propietario/publicador. Se requiere una identidad técnica independiente autorizada para revisar el candidato exacto.

## Cambios respaldados

1. Mantener edición directa y pruebas proporcionales en tareas simples y cambios acotados. La ventaja observada aparece al evitar trabajo duplicado después de editar. El cambio trivial mostró menos tokens, con tiempo prácticamente igual.
2. Mantener el diff dentro de alcance, validar compilación vigente y conservar evidencia del mismo candidato. El banco usa un runner concreto; el maestro conserva sus controles genéricos y el riesgo nunca se rebaja para ahorrar.
3. Mantener recuperación dirigida y sesiones nuevas en tareas independientes; reservar compactación para continuidad prolongada cuando aporte. La recuperación local de P5 no representa el claim HH1 real.
4. Mantener el candidato exacto de 2.0 con CI verde en Ubuntu y Windows. La escala entre modelos, estrategia de caché y compatibilidad de compactación quedan como mejoras futuras de evaluación. El bloqueo de identidad mantiene pendiente la certificación integral P6 y cualquier conclusión sobre ahorro en revisión y entrega. No se modifica el producto ni se solicita al propietario revisar código.

[Texto y defecto inicial](./resultados/PRODUCTIVITY-01.json) · [Diagnóstico de alcance y compilación](./resultados/PRODUCTIVITY-02.json) · [Función pequeña](./resultados/PRODUCTIVITY-03.json) · [Transversal y recuperación](./resultados/PRODUCTIVITY-04.json) · [Bloqueo de P6](./resultados/PRODUCTIVITY-05.json) · [CI del maestro](https://github.com/marioromero/harness-h-brido-1/actions/runs/49552908996)
