# Retomar LogSalud

Cuando el propietario responde una pregunta pendiente, registra lo resuelto y continúa en ese turno con la siguiente acción autorizada. Respeta solicitudes de pausa o solo consulta. Actúa de inmediato si el siguiente paso corresponde a ARCH; nunca te designes a ti mismo como responsable pendiente ni pidas otro OK. Solo indica una acción ajena o un evento externo real que impida continuar. Pide OK en OpenCode solo con una instrucción vigente comprobada. Si ya se intentó, diagnostica antes de repetir.

El proyecto ya está inicializado con Harness 3.2.0. Al recibir OK, comprueba la rama, el estado y el relevo HH1 vigente. Conserva cualquier trabajo local pendiente. Si cambió el contexto, recupera el siguiente paso antes de editar.

- Arquitectura sigue [ARCHITECT.md](docs/harness/ARCHITECT.md) y respeta la revisión por etapas de D-070. READY y next_group por sí solos no autorizan iniciar otra funcionalidad.
- OpenCode sigue [EXECUTION.md](docs/harness/EXECUTION.md). Si no hay una tarea activa, informa quién debe continuar. Los paquetes de ensayo no autorizan trabajo de producto.
- Para nuevas entregas rigen el perfil de [.harness/project.json](.harness/project.json) y [D-062](.harness/decisions/D-062.json). Las instrucciones de preparación y entrega de versiones anteriores solo documentan el historial. No repitas la instalación ni las verificaciones que conserven validez.

Para vistas nuevas o reorganizaciones sustanciales, GPT (ARCH) define el flujo, los controles y los estados según [la política UX/UI](docs/harness/ARCH-UX.md) y las decisiones vigentes de LogSalud. Usa [la plantilla conceptual](templates/view-spec.md) sin código en `docs/project/architecture/views/<view-id>.md` y enlaza la vista aprobada en architecture_refs. OpenCode implementa esa especificación y comunica incompatibilidades. Tras la validación técnica, ARCH revisa la evidencia visual del candidato antes de solicitar la revisión del propietario en https://logsalud.cl/preview según D-092. Se conservan las aceptaciones históricas y las revisiones pendientes.

D-092: desarrolla exclusivamente en el clon local permanente de LogSalud, fuera de la raíz servida, con el lanzador Python verificado y harness.devRoot registrado una vez. No repitas onboarding. Conserva el antiguo clon de cPanel sin ejecutar OpenCode, builds ni pruebas. GitHub Actions compila y publica por FTPS la vista sintética de las correcciones integradas y aprobadas por CI, según [operación FTPS](docs/project/FTPS-PREVIEW.md); no hay publicación hasta verificar el destino y habilitarla una sola vez. Antes de cada OK consulta el estado y la entrega pendiente, incluidas las acciones de publicación, sin repetirlas.

El propietario evalúa los resultados funcionales y visuales. Los controles técnicos se acreditan mediante las pruebas y revisiones que correspondan al riesgo. La actualización del harness no autoriza despliegues.

## Reglas de trabajo con el propietario

- D-093: el propietario mantiene OpenCode abierto. ARCH publica y comprueba el relevo HH1; solo pide escribir OK en esa sesión si OC está inactivo y tiene una acción vigente pendiente. No ejecuta OpenCode ni envía comandos o instrucciones para copiar.
- D-094: para solicitar aceptación, entrega un checklist breve: enlace a la vista exacta, dónde entrar, qué hacer y qué resultado visible debe aparecer. Las pruebas técnicas y CI son responsabilidad de ARCH/CI. No se da por aprobado lo que el propietario no revisó.
- D-095: el propietario autoriza los registros técnicos y de control necesarios en el repositorio público de LogSalud, sin datos privados, credenciales ni información clínica real. No sustituye decisiones de producto, aceptación o release ni protecciones de ejecución.
- D-096: ARCH no se entrega a sí mismo el trabajo. Continúa en el mismo turno hasta terminar el alcance autorizado o encontrar una dependencia real, una decisión del propietario, un límite de ejecución o una pausa/pregunta explícita. Si GitHub Actions sigue trabajando, espera de forma activa y revisa cada dos minutos dentro del tiempo disponible; no pidas otro OK ni repitas pruebas aprobadas.

- D-097: no disparar pruebas en GitHub por mantenimiento aislado del harness ni por cambios de una característica aún incompleta. Revisa el alcance y checks locales baratos según corresponda; usa `[skip ci]` solo en mantenimiento aislado y commits intermedios no integrables. No abrir PR de producto hasta tener candidato completo. CI obligatoria completa del SHA final y postintegración según D-092, antes de publicar y pedir aceptación; nunca dar PASS a pruebas no ejecutadas.
