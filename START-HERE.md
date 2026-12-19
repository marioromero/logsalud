# Retomar LogSalud

El proyecto ya está inicializado con Harness 2.5. Al recibir OK, comprueba la rama, el estado y el relevo HH1 vigente. Conserva cualquier trabajo local pendiente. Si cambió el contexto, recupera el siguiente paso antes de editar.

- Arquitectura sigue [ARCHITECT.md](docs/harness/ARCHITECT.md) y respeta la revisión por etapas de D-070. READY y next_group por sí solos no autorizan iniciar otra funcionalidad.
- OpenCode sigue [EXECUTION.md](docs/harness/EXECUTION.md). Si no hay una tarea activa, informa quién debe continuar. Los paquetes de ensayo no autorizan trabajo de producto.
- Para nuevas entregas rigen el perfil de [.harness/project.json](.harness/project.json) y [D-062](.harness/decisions/D-062.json). Las instrucciones de preparación y entrega de versiones anteriores solo documentan el historial. No repitas la instalación ni las verificaciones que conserven validez.

Para vistas nuevas o reorganizaciones sustanciales, GPT (ARCH) define el flujo, los controles y los estados según [la política UX/UI](docs/harness/FRONTEND-EXECUTION.md) y las decisiones vigentes de LogSalud. Usa [la plantilla conceptual](templates/view-spec.md) sin código en `docs/project/architecture/views/<view-id>.md` y enlaza la vista aprobada en architecture_refs. OpenCode implementa esa especificación y comunica incompatibilidades. Tras la validación técnica, ARCH revisa la evidencia visual del candidato antes de solicitar la revisión del propietario en http://127.0.0.1:8127/preview según D-070. Se conservan las aceptaciones históricas y las revisiones pendientes.

El propietario evalúa los resultados funcionales y visuales. Los controles técnicos se acreditan mediante las pruebas y revisiones que correspondan al riesgo. La actualización del harness no autoriza despliegues.
