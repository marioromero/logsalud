# Manual operativo del servidor — LogSalud

> **Archivo histórico — D-092:** cPanel se conserva como hosting de la vista sintética. No ejecutar los comandos antiguos de OpenCode, compilación, dependencias, navegador o recuperación en el servidor. La raíz local del PC y publicación FTPS se rigen por [FTPS-PREVIEW.md](docs/project/FTPS-PREVIEW.md). Los checkouts remotos se conservan, sin borrar ni mover trabajo.

Registro de continuidad para el propietario, mantenedores y asistentes de IA.
Última revisión: 2026-12-25 (Chile).

**Este archivo documenta el entorno del proyecto, no modifica el Harness ni sus reglas.**
La fuente de verdad del desarrollo es GitHub. Las rutas y versiones de este registro son las observadas en cPanel; verificar el estado vivo antes de intervenir. No utilizar este documento como autorización para desplegar, borrar, migrar datos o cambiar el alcance de una tarea.

## 1. Propósito y organización

LogSalud se desarrolla remotamente por SSH en un alojamiento compartido cPanel, desde Windows o Termux. GPT dirige y verifica; OpenCode implementa en un checkout separado; GitHub conserva ramas, PR, CI y relevos. El propietario valida la UX en el navegador. No hay que repetir instrucciones o copiar diffs en el funcionamiento ordinario: el propietario alterna `OK` cuando el actor correspondiente lo indica.

| Elemento | Ubicación / regla |
|---|---|
| Repositorio | [marioromero/logsalud](https://github.com/marioromero/logsalud) |
| Hosting | cPanel, servidor cp012; cuenta de sistema grupoint |
| Home | `/home/grupoint` (equivalente a `~` en SSH) |
| Checkout servido | `~/projects/logsalud`; no programar allí. |
| Checkout de desarrollo habitual | `~/projects/logsalud-dev`; no confundir con raíz servida. |
| Checkout de recuperación temporal | `~/projects/logsalud-dev-c12`, solo para conservar el rescate histórico. |
| Preview web | [https://logsalud.cl/preview](https://logsalud.cl/preview) |
| Herramientas QA explícitas | `/preview?qa=tools`; no confundir con interfaz pública. |
| Lanzador | `~/.local/bin/logsalud-opencode`, invocado mediante el alias `logsalud`. |

El dominio no debe exponer el repositorio completo: Laravel debe servir únicamente `public/` o el mapeo equivalente autorizado por cPanel. No exponer `.git`, `.env`, archivos de trabajo, tokens ni fuentes privadas. El mapeo exacto del document root se comprueba en cPanel y mediante el procedimiento de preview existente; no cambiarlo por suposición. La copia servida y la de desarrollo no deben mezclarse. Aunque el sitio responda, no significa que la última rama esté desplegada.

## 2. Acceso y entorno

Conectar por SSH usando clave previamente autorizada por cPanel. Ejemplo histórico:

```bash
ssh -p 2200 grupoint@cp012.servidoresph.com
```

En Windows se ha usado también un lanzador local de reconexión SSH; en Termux se usa el mismo acceso. Las claves privadas deben permanecer en sus equipos. No guardar contraseñas FTP, credenciales de cPanel, API tokens, credenciales GitHub, SSH ni MariaDB en este repositorio, comentarios de issues o prompts. No copiar archivos de configuración con secretos a otras ramas o al preview público.

En el servidor, para comandos de desarrollo:

```bash
export PATH="/opt/alt/python311/bin:/opt/alt/alt-nodejs22/root/usr/bin:$HOME/.local/bin:$PATH"
python3 --version
node -v
npm -v
php -v
composer --version
git --version
gh --version
opencode --version
```

Versiones observadas durante la preparación (no son pin nuevos del proyecto): Python 3.11.18, Node 22.24.0, npm 10.9.9, PHP 8.3.38, Composer 2.8.10, Git 2.56.0, gh 2.108.0, OpenCode 2.6.3. Node 20 también estaba disponible. Se constató que Node 24 (referencia de CI) no estaba instalado en el hosting; respetar la matriz CI y comprobar compatibilidad, no cambiarla por conveniencia.

Python debe resolverse por PATH, no únicamente por un alias interactivo: inicialmente `python3` era alias de 3.11 pero un subproceso resolvía `/usr/bin/python3` y el diagnóstico fallaba. La ruta de arriba corrige la resolución heredada. GitHub CLI se instaló en `~/.local/bin/gh` y se autorizó mediante flujo de dispositivo en navegador; comprobar `gh auth status` sin mostrar credenciales. Mantener el mecanismo de autenticación vigente, sin generar ni publicar PATs en el chat.

Instalación inicial en checkout de desarrollo, cuando proceda:

```bash
composer install --no-interaction --prefer-dist
npm ci
npm run build
python3 -m harness doctor
```

Composer y npm funcionan con los archivos de lock. No usar `npm audit fix --force` a ciegas; un aviso histórico sobre Vite se registró en el primer npm ci, comprobar auditoría actual y tratar actualizaciones por separado. No publicar el servidor de desarrollo de Vite a Internet. La construcción de frontend produce `public/build`. Para nuevos worktrees, comprobar dependencias locales; no copiar `.env` de producción para ejecutar pruebas ni utilizar bases de datos reales en pruebas.

## 3. Lanzador de OpenCode: entrada única

Comando normal desde SSH:

```bash
logsalud
```

El alias apunta a `/home/grupoint/.local/bin/logsalud-opencode`. El lanzador cambia de directorio, ajusta PATH, realiza la limpieza acotada existente, establece límites de concurrencia, inicia OpenCode en modo independiente y restaura la terminal si termina. Se ejecuta fuera del repositorio y no forma parte del Harness.

Inspección segura de ubicación y configuración:

```bash
type logsalud
type opencode
grep -nE 'logsalud-dev|^cd |^export |^exec |--standalone|trap' ~/.local/bin/logsalud-opencode
```

Parámetros activos observados:

```bash
export LOGSALUD_OPENCODE=1
export GOMAXPROCS=1
export UV_THREADPOOL_SIZE=1
export RAYON_NUM_THREADS=1
export TOKIO_WORKER_THREADS=1
export NODE_OPTIONS=--v8-pool-size=1
"$HOME/.opencode/bin/opencode" --standalone
```

Estos ajustes intentan reducir concurrencia en los runtimes que los respetan; no son un límite universal de hilos ni prueba de que Bun los respete. Evitar arrancar `opencode` directamente, puesto que podría usar el servidor compartido y omitir estas protecciones. D-083 restablece el destino habitual. Verificar la migración antes de iniciar OC.

La limpieza existente identifica procesos de OpenCode por la marca de entorno o por nombre y directorio de proyecto; recorre descendientes, excluye antecesores y utiliza TERM y, si persisten, KILL con comprobación de identidad de proceso. No ejecutarla mientras una sesión legítima marcada esté trabajando. Los MCP hijos de una sesión pueden finalizar con ella; **no se ha demostrado que una marca heredada distinga un MCP compartido de uno exclusivo de sesión**. No ampliar ese criterio ni usar killall/pkill global. Un MCP compartido debe permanecer independiente y verificarse antes de tocar un árbol de procesos.

El lanzador fue modificado para ejecutar el binario como hijo en vez de reemplazarse con `exec`, instalar `trap restore_terminal EXIT`, guardar el código de salida y recuperar modos de terminal. Se creó un respaldo local `logsalud-opencode.bak-*`. La rutina desactiva captura de mouse, foco, pegado y pantalla alternativa y aplica `stty sane`. Funciona ante salida normal o fallo del proceso hijo si el shell sigue vivo; no garantiza recuperación ante SIGKILL del lanzador o pérdida de SSH.

## 4. Diagnóstico de incidentes reales

### 4.1. OpenTUI / Bun y directorio temporal

Primera instalación: `Failed to initialize OpenTUI render library` y `failed to map segment from shared object` bajo `/tmp/.bun-...so`. El síntoma es compatible con un directorio temporal no ejecutable u otra restricción de mapeo. Se consiguió iniciar OpenCode posteriormente; no se ha revalidado el ajuste exacto de TMPDIR en el lanzador actual. Si reaparece, inspeccionar TMPDIR efectivo y restricciones del hosting, y solicitar/aplicar solo un directorio temporal privado permitido por el proveedor. No cambiar permisos ni configuración global de /tmp.

### 4.2. EAGAIN y cierre de OpenCode

Se observó `Aborted (core dumped)` y luego un error explícito:

`Failed to start HTTP Client thread: EAGAIN`

En el incidente del 22 de diciembre se observaron 57 hilos de la cuenta, de los cuales 47 pertenecían a dos procesos de OpenCode (14 y 33). El valor shell `ulimit -u` era 761017, por lo que no demostraba el límite efectivo de cPanel/CloudLinux. Los procesos residuales estaban en el home, uno con PPID 1, sin la marca LOGSALUD_OPENCODE. El propietario confirmó que no existía otra sesión OpenCode activa; se cerraron exclusivamente esos dos PID con TERM, y el lanzador volvió a abrir. Es evidencia compatible con saturación de procesos/hilos del hosting, **no una medición del límite real** ni prueba de que el umbral sea 60. No reutilizar los PID históricos.

Diagnóstico, sin detener nada:

```bash
ulimit -u
ps -u "$USER" -o pid,ppid,nlwp,etime,comm --sort=-nlwp | head -20
ps -u "$USER" -o nlwp= | awk '{s+=$1} END {print "Total de hilos:",s}'
```

Para cada PID actual que parezca residual, consultar `readlink /proc/PID/cwd`, relación padre/hijo, tiempo, nombre y marca; no imprimir todo /proc/PID/environ porque puede contener secretos. Mostrar solo la marca si es necesario:

```bash
# Sustituir PID por un PID real verificado.
tr '\0' '\n' < /proc/PID/environ | grep '^LOGSALUD_OPENCODE='
```

Confirmar que no atiende otra sesión/proyecto y comprobar identidad de nuevo inmediatamente antes de enviar TERM. No matar `php`, `lsphp`, `mariadb`, servidores MCP compartidos ni otros procesos. Si reaparece con pocos hilos visibles, consultar Resource Usage de cPanel (NPROC/EP, memoria y límites LVE si están disponibles) y soporte; no aumentar límites sin autorización del hosting.

Pendiente, no desplegado al redactar: incorporar al lanzador bloqueo de una sola sesión de LogSalud (sin bloquear otros proyectos), comprobación previa de recursos y aviso de procesos no marcados en vez de matarlos automáticamente. Validar primero límites efectivos. No presentar estas protecciones como activas.

### 4.3. Caracteres extraños al mover mouse

Tras abortar la TUI, la terminal puede quedar con reporte de movimientos del mouse activo. No son errores del código de LogSalud. Recuperar de forma manual si hace falta: Ctrl+C y

```bash
printf '\033[?1000l\033[?1002l\033[?1003l\033[?1006l\033[?1015l\033[?1016l'
stty sane
reset
```

Si la entrada está inutilizable, abrir una nueva conexión SSH. El trap del lanzador reduce este efecto; EAGAIN exige diagnóstico separado.

## 5. MariaDB y MCP

La aplicación Laravel fue configurada con URL HTTPS del dominio y APP_DEBUG desactivado; se indicó utilizar MariaDB. No reproducir `.env` ni credenciales en documentación. El MCP de MariaDB, cuando esté disponible, es una integración de desarrollo; su disponibilidad y configuración exactas deben comprobarse en el entorno autorizadamente. No se ha hecho una prueba independiente de su continuidad después de todos los cierres descritos. No reiniciar servicios de base de datos ni ejecutar migraciones destructivas para solucionar errores de OpenCode. Verificar el entorno/sandbox de pruebas y emplear datos sintéticos. El hosting corresponde a una cuenta compartida con otros sitios.

## 6. Procedimiento de continuidad y recuperación de C12

Registro histórico, no instrucciones para repetir una recuperación ya realizada.

- El PR #53 (C11) tenía candidato publicado y un ajuste local pendiente. Tras tres fallos de CI, OpenCode quedó esperando reconciliación sin publicar formalmente el BLOCK. Se publicó el relevo 018 en [issue #14](https://github.com/marioromero/logsalud/issues/14#issuecomment-7972055595) desde el motor real y se conservó la evidencia de los tres fallos.
- El defecto del relevo se corrigió en [Harness general PR #13](https://github.com/marioromero/harness-h-brido-1/pull/13) y [LogSalud PR #54](https://github.com/marioromero/logsalud/pull/54), ambos integrados. ARCH reconcilió la época y despachó [C12, relevo 019](https://github.com/marioromero/logsalud/issues/14#issuecomment-7972156074) con base `ce56c56a0a826d14d4f6ad72a01202b6f8bfe1ad`.
- Se creó el worktree temporal C12 a partir de esa base, se reclamó la tarea limpia y se trasladó el diff exacto con `git apply --check` seguido de `git apply`. Se preservaron el worktree original y el PR #53. No se hizo reset ni force push.
- OpenCode publicó [relevo 020](https://github.com/marioromero/logsalud/issues/14#issuecomment-7973292327), [PR #55](https://github.com/marioromero/logsalud/pull/55), con CI exacto de candidato y main exitoso; integrado como `1451827a579aeb4b9612ab95895d81af9e0699f7`. Estado visual pendiente, sin aceptación OWNER. D-081 elimina la reconstrucción de capturas y prioriza el relevo vivo. Comprobar estado vivo; no inferir aprobación visual de CI.
- Antes de normalizar rutas, comprobar que el candidato esté integrado o preservado, que no haya trabajo local perdido, y que el checkout que recibirá el alias tenga la base vigente. No borrar worktrees ni parches de respaldo por rutina.

Regla general: no hacer pull/reset sobre un worktree con cambios pendientes. Inspeccionar `pwd`, `git status --short`, `git rev-parse HEAD`, `git worktree list`; cualquier traslado requiere conservar el original y verificar el alcance. La fase, tarea y autorización efectivas están en los registros vigentes del proyecto, no en este manual histórico. Consultar [START-HERE.md](START-HERE.md) y [operación](docs/project/OPERATIONS.md). No modificar archivos del Harness por leer este manual.

## 7. Publicación y preview

Conservar GitHub como fuente canónica. Revisar PR y CI del SHA exacto antes de integrar. Refrescar el checkout servido solo mediante el procedimiento autorizado del proyecto. En validaciones anteriores se comprobó HTTPS 200 para /preview, /preview?qa=tools y los assets, además de igualdad SHA-256 de los assets HTTPS con el build local. No utilizar FTP para volcar el proyecto completo ni introducir credenciales en el repositorio. No desplegar a partir de una rama de desarrollo sin aprobación aplicable.

Este registro documenta configuración operativa e incidentes; no incorpora un protocolo alternativo al Harness.

## Recuperacion D-083

Cerrar OpenCode y cualquier editor o tarea Git en ambos directorios. Confirmar que no haya operaciones pendientes. En SSH, desde la cuenta de cPanel, verificar el origen antes de ejecutar código de la rama aprobada. El primer comando de Python solo diagnostica. Usar el segundo únicamente tras la verificación.

```bash
cd ~/projects/logsalud-dev
git remote get-url origin
git fetch --no-tags origin main
git show FETCH_HEAD:tools/restore_dev.py | python3 -
git show FETCH_HEAD:tools/restore_dev.py | python3 - --apply
```

Se exige main vigente y READY/ARCH. El único cambio local admisible corresponde al test de C11 idéntico al integrado en C12. Se respalda en una carpeta privada y en stash, sin reaplicarlo. Se conserva el historial y la carpeta temporal. Si C12 retiene main limpia e integrada, se libera manteniendo el mismo commit. El lanzador conserva el nombre `logsalud`. Ante cualquier error detenerse y revisar el último estado, incluidos los respaldos. Nunca resetear ni forzar. Confirmar con `git status -sb`, `git config --local harness.devRoot` y `type logsalud`. La raíz servida queda fuera del procedimiento.

## Recuperación de entrega con recursos limitados

Si OpenCode pierde la terminal por EAGAIN, cerrar esa sesión y usar SSH sin abrir otra instancia de OpenCode. Mantener los cambios en el directorio de desarrollo. Sustituir ID por el paquete activo verificado.

```bash
cd ~/projects/logsalud-dev
export PATH="/opt/alt/python311/bin:/opt/alt/alt-nodejs22/root/usr/bin:$PATH"
git status -sb
python3 -m harness recover ID
```

Comprobar la instrucción vigente, el diff y las rutas autorizadas. Si la implementación está lista y coincide con la tarea reclamada, usar `git diff --check && python3 -m harness deliver ID` con el resumen requerido cuando corresponda. Para COMMITTED_LOCAL o PUBLISHED retomar la misma entrega. Con respuesta confirmada continuar en ARCH. Si falta autorización o hay cambios ajenos, preservar y reconciliar. Evitar pruebas pesadas duplicadas cuando CI remota cubra el contrato. No modificar el sitio servido.
