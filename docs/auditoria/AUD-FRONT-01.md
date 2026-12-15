# AUD-FRONT-01 · Restaurar el horario heredado

Banco aislado desde `c34c9ac1b778234090b7978fa910065eac6fbd41`. El profesional confirma antes de descartar cambios al restaurar la herencia dentro de su editor. Seguir editando conserva el borrador. Confirmar la restauración prepara el horario heredado, que solo se aplica al guardar. El caso cubre también una edición posterior a preparar la restauración y una restauración desde un borrador limpio.

Ejecutar `npm ci` y `npm run build` desde la raíz. El runner de auditoría monta Identity/Preview con fixtures públicos sintéticos del repositorio. En un proceso local ejecutar `python docs/auditoria/AUD-FRONT-01-server.py`. En otro, usar un Chromium ejecutable y pasar su ruta en `LAB_CHROMIUM`. Se comprobó con Chromium 138.0.7204.0 de `@sparticuz/chromium@138.0.2` fuera del árbol del proyecto.

```sh
LAB_CHROMIUM=/path/to/chromium npx playwright test --config=playwright.audit.config.ts agenda.spec.ts -g 'professional restores inherited hours|restoring inheritance inside the weekly editor|professional self-edit'
LAB_CHROMIUM=/path/to/chromium npx playwright test --config=playwright.audit.config.ts agenda.spec.ts
```

Para reproducir el fallo anterior, usar una segunda copia del mismo commit base. Copiar únicamente la especificación de agenda, el runner y su configuración desde esta rama. Compilar y correr los tres casos dirigidos. Se espera que el caso nuevo observe que la hora cambia de 06:00 a 08:00 al pulsar Restaurar. Los dos controles existentes deben pasar. El ensayo monta solo la previsualización estática; Laravel, autenticación real y persistencia de servidor quedan fuera del alcance.
