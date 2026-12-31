# D-100 — Ayuda contextual de configuración
Status: APPROVED
OWNER receipt: https://github.com/marioromero/logsalud/issues/14#issuecomment-8265275751

## Regla LogSalud
Cada configuración editable tiene un icono discreto (i) junto al nombre del ajuste. El texto en español cotidiano explica para qué sirve y qué cambia al usarlo; ejemplo corto cuando aporta claridad. Nunca limitarse a repetir el título ni usar jerga informática. Agrupar opciones inseparables (cantidad/unidad, radio de una misma decisión, horario semanal) en una sola ayuda; no repetir por opción, día o tramo. No añadir a acciones comunes como Guardar, Cancelar o Editar. Las advertencias necesarias, restricciones y mensajes de validación siguen visibles, no se esconden en la ayuda.

Un único componente reutilizable del kit, `AppInfoHelp.vue`, sin nuevas dependencias ni dominio. Icono circular i reconocible junto a la etiqueta, button type=button con nombre accesible «Información: [ajuste]», foco visible y área táctil cómoda. Nunca anidar dentro de una etiqueta interactiva ni disparar su input. Escritorio: hover y foco de teclado; el puntero puede pasar al popup sin cerrarlo. Móvil: toque abre/cierra (también click), toque fuera cierra. Escape cierra primero la ayuda sin cerrar el modal padre; foco accesible y sin atraparlo. Una ayuda abierta a la vez, no desplazar layout, texto legible en claro/oscuro, ancho/posición adaptados al viewport y modal con scroll sin recorte. No atributo title como única ayuda, no navegación ni persistencia. Ver ARCH-UX.

## Primera aplicación C47: Administrador > Agenda
No modificar otras vistas ya aceptadas ni rediseñar esta. Incluir los cuatro ajustes generales, selector profesional y tres ajustes personalizados, y cada ajuste significativo de sus modales existentes (incluidos los condicionales). En el editor semanal, una ayuda para el conjunto de días/tramos, no para cada repetición; en anticipación, una para cantidad/unidad y otra para activar plazo propio si corresponde. No cambiar el formulario, lógica, tipos, precios, permisos, modalidad, fixture, contrato, cálculo ni simulación; preservar la interfaz multiprofesional existente, sin QA manual adicional de ella. En siguientes intervenciones de configuración aplicar el mismo componente y regla, sin retrofitting indiscriminado de escenarios aceptados.

## Copia aprobada por ARCH
Usar estas explicaciones de referencia, ajustar solo nombres exactos y longitud sin cambiar el significado. Mostrar ayuda de cada fila y dentro de su modal cuando el usuario necesite interpretar un control.

| Ajuste | Explicación |
|---|---|
| Horario semanal general | Define los días y las horas de atención de la consulta. Es el horario que se usa si una profesional no tiene uno propio. |
| Editor de horario semanal | Indica cuándo se atiende cada día. Puedes añadir tramos si hay una pausa y cerrar un día si no atiendes. |
| Anticipación de reservas | Define hasta qué fecha futura se pueden pedir horas. Por ejemplo, 60 días permite reservar hasta 60 días hacia adelante. |
| Reservas en línea | Define cómo se ofrecen las horas y qué información ve el paciente al reservar. |
| Permisos de bloqueo generales | Define quién puede apartar períodos de la agenda para que no estén disponibles para nuevas reservas. |
| Profesionales habilitados | Elige quiénes podrán bloquear períodos de su agenda cuando solo algunos tienen permiso. |
| Profesional | Elige de quién quieres consultar o cambiar los ajustes personalizados. |
| Horario propio / General | Permite definir un horario distinto para esta profesional. Si usa General, sigue el horario de la consulta. |
| Plazo propio / General | Activa un plazo diferente al general para esta profesional. Si no lo activas, se usa el de la consulta. |
| Permisos propios / General | Elige si esta profesional puede bloquear horas o si debe seguir la regla general. |
| Forma de reserva | Con una sola profesional, Fecha y hora permite elegir directamente una hora disponible. Por tratamiento, el paciente elige el tratamiento antes de ver los horarios. |
| Duración predeterminada | Tiempo reservado para cada consulta inicial. Si eliges 60 minutos, se ocupa una hora de agenda. |
| Modalidades | Indica si atiendes en la consulta, a domicilio del paciente o en ambos lugares. |
| Recargo a domicilio | Monto adicional por la atención a domicilio, aparte del precio de la consulta. |
| Precio de la consulta | Monto base de una consulta inicial. Dejarlo vacío significa que no has definido un precio base, no que la atención sea gratis. |
| Mostrar precios en reservas públicas | Permite que el paciente vea los precios configurados al reservar. Si lo desactivas, no verá el precio base; el recargo a domicilio se informa cuando corresponda. |
| Antelación mínima para cancelar o reprogramar | Define cuántas horas antes de una cita puede el paciente cambiarla o cancelarla. Con 3 horas, una cita a las 15:00 puede cambiarse hasta las 12:00. |
| Intervalo entre horas de inicio | Separación entre las horas ofrecidas para empezar. Con 15 minutos podrían ofrecerse 09:00, 09:15 y 09:30. No cambia cuánto dura la atención. |

Mantener visibles las actuales condiciones y el aviso de recargo a domicilio; no duplicar texto persistente innecesario. No poner información que sea imprescindible para decidir solo dentro del popup.

## Prueba y aceptación
Gallery añade una muestra del control con interacción real. Prueba reproducible acotada del componente: hover y foco, mover puntero al texto, Escape sin cerrar padre, tap/cierre fuera en viewport táctil, y no activar control vecino. En Agenda, comprobar ayuda al menos en resumen y modal real, un ajuste condicional y que abrirla no altere el valor ni guarde. No repetir toda la matriz por cada texto, ni cambios en tests ajenos. CI obligatoria completa exacta de candidato y merge; OC no prueba navegador local, no CI intermedia. ARCH revisa textos y flujo renderizado completo afectado (claro/oscuro y responsive), luego OWNER D-094/D-099: checklist visual/práctico de Sonia, pasar puntero y tocar, leer una muestra y ver restantes iconos, sin guardar ni demostrar backend. No cambios de infraestructura, producción o datos.
