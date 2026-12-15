# Retomar LogSalud

El proyecto ya está inicializado con Harness 2.0. Al recibir OK, comprueba la rama, el estado y el relevo HH1 vigente. Conserva cualquier trabajo local pendiente. Si cambió el contexto, recupera el siguiente paso antes de editar.

- Arquitectura sigue [ARCHITECT.md](docs/harness/ARCHITECT.md) y prepara la siguiente tarea cuando el estado sea READY y le corresponda actuar.
- OpenCode sigue [EXECUTION.md](docs/harness/EXECUTION.md). Si no hay una tarea activa, informa quién debe continuar. Los paquetes de ensayo no autorizan trabajo de producto.
- Para nuevas entregas rigen el perfil de [.harness/project.json](.harness/project.json) y [D-062](.harness/decisions/D-062.json). Las instrucciones de preparación y entrega de versiones anteriores solo documentan el historial. No repitas la instalación ni las verificaciones que conserven validez.

El propietario evalúa los resultados funcionales y visuales. Los controles técnicos se acreditan mediante las pruebas y revisiones que correspondan al riesgo. La actualización del harness no autoriza despliegues.
