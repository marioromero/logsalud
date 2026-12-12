export type SectionIcon =
  | "grid"
  | "palette"
  | "type"
  | "layout"
  | "pointer"
  | "form"
  | "select"
  | "toggle"
  | "date"
  | "steps"
  | "upload"
  | "color"
  | "dashboard"
  | "portal"
  | "table"
  | "card"
  | "status"
  | "tabs"
  | "overlay"
  | "feedback"
  | "calendar"
  | "plans"
  | "media"
  | "timeline"
  | "link";

export type MenuTone = "primary" | "secondary" | "blend";

export interface CatalogSection {
  id: string;
  name: string;
  icon: SectionIcon;
  description: string;
  control?: string;
  terms: string;
}

export interface CatalogGroup {
  name: string;
  tone: MenuTone;
  sections: CatalogSection[];
}

export const overview: CatalogSection = {
  id: "overview",
  name: "Vista general",
  icon: "grid",
  description: "Portada de la biblioteca y catálogo visual de componentes.",
  terms: "inicio portada resumen catalogo biblioteca",
};

export const groups: CatalogGroup[] = [
  {
    name: "Fundamentos",
    tone: "primary",
    sections: [
      {
        id: "brand",
        control: "brand",
        name: "Identidad y color",
        icon: "palette",
        description: "Paleta semántica, marca institucional y proporciones del logo.",
        terms: "logo logotipo marca color paleta proporciones contraste configuracion wordmark cabin",
      },
      {
        id: "typography",
        name: "Tipografía",
        icon: "type",
        description: "Escala tipográfica, pesos y ritmo de espaciado.",
        terms: "texto tipografia escala fuente inter peso espaciado ritmo",
      },
      {
        id: "layout",
        control: "layout",
        name: "Layout y navegación",
        icon: "layout",
        description: "Estructuras adaptables, encabezado y navegación móvil.",
        terms: "layout estructura navegacion menu sidebar responsive movil tablet",
      },
    ],
  },
  {
    name: "Componentes",
    tone: "secondary",
    sections: [
      {
        id: "button",
        control: "button",
        name: "Botones y acciones",
        icon: "pointer",
        description: "Jerarquías de acción, estados y carga.",
        terms: "boton botones accion primario secundario discreto destructivo loading",
      },
      {
        id: "field",
        control: "field",
        name: "Campos y formularios",
        icon: "form",
        description: "Entradas, ayuda, error, solo lectura y deshabilitado.",
        terms: "campo input texto correo telefono clave password textarea error validacion",
      },
      {
        id: "select",
        control: "select",
        name: "Selección",
        icon: "select",
        description: "Lista nativa con estados vacío, carga, error y deshabilitado.",
        terms: "select seleccion lista opciones combobox desplegable",
      },
      {
        id: "choice",
        control: "choice",
        name: "Controles de selección",
        icon: "toggle",
        description: "Checkbox, interruptores y botones de opción independientes.",
        terms: "checkbox radio switch interruptor consentimiento recordatorios contacto",
      },
      {
        id: "date_time",
        control: "date_time",
        name: "Fecha y hora",
        icon: "date",
        description: "Fecha, hora, rango y estados de error.",
        terms: "fecha hora rango date time calendario",
      },
      {
        id: "form_structure",
        control: "form_structure",
        name: "Estructura de formularios",
        icon: "steps",
        description: "Agrupación por pasos y resumen de validación.",
        terms: "formulario pasos wizard validacion resumen grupo",
      },
      {
        id: "upload",
        control: "upload",
        name: "Carga de archivos",
        icon: "upload",
        description: "Validación local de imagen, vista previa y descarte.",
        terms: "subir upload archivo imagen logo png jpeg webp preview",
      },
      {
        id: "color_picker",
        control: "color_picker",
        name: "Color institucional",
        icon: "color",
        description: "HEX validado y contraste derivado en ambos temas.",
        terms: "color institucional hex paleta contraste tema marca",
      },
      {
        id: "autocomplete_multi",
        control: "autocomplete_multi",
        name: "Autocompletado múltiple",
        icon: "select",
        description: "Búsqueda predictiva con selecciones acumulables y chips removibles.",
        terms: "autocomplete autocompletado buscador seleccion multiple chips teclado",
      },
      {
        id: "collapsible_section",
        control: "collapsible_section",
        name: "Sección plegable",
        icon: "steps",
        description: "Subsección expandible con estado preservado y control accesible.",
        terms: "plegable colapsable disclosure seccion expandir contraer",
      },
      {
        id: "money_field",
        control: "money_field",
        name: "Campo de dinero",
        icon: "form",
        description: "Monto CLP entero con formato $, cero y validación.",
        terms: "dinero monto clp precio formato miles cero money",
      },
    ],
  },
  {
    name: "Patrones",
    tone: "blend",
    sections: [
      {
        id: "dashboard",
        name: "Tablero de indicadores",
        icon: "dashboard",
        description: "Composición representativa con métricas y progreso.",
        terms: "dashboard tablero indicadores metricas resumen panel",
      },
      {
        id: "portal",
        name: "Portal del paciente",
        icon: "portal",
        description: "Composición de resumen de planes y sesiones.",
        terms: "portal paciente plan planes sesion resumen",
      },
      {
        id: "table",
        control: "table",
        name: "Datos e indicadores",
        icon: "table",
        description: "Tabla con búsqueda, filtro, orden, paginación y estados.",
        terms: "tabla table datos filtro orden paginacion indicadores",
      },
      {
        id: "card",
        control: "card",
        name: "Tarjetas",
        icon: "card",
        description: "Métricas, acentos, selección y estados vacíos.",
        terms: "tarjeta card metrica resumen panel",
      },
      {
        id: "status",
        control: "status",
        name: "Estados semánticos",
        icon: "status",
        description: "Etiquetas de estado con significado fijo, ajenas a la marca.",
        terms: "estado estados badge confirmada completada activo pendiente cancelada",
      },
      {
        id: "tabs",
        control: "tabs",
        name: "Pestañas",
        icon: "tabs",
        description: "Navegación por teclado con relaciones ARIA.",
        terms: "tabs pestanas navegacion teclado aria",
      },
      {
        id: "overlay",
        control: "overlay",
        name: "Navegación y diálogos",
        icon: "overlay",
        description: "Diálogo modal con foco atrapado y retorno.",
        terms: "modal dialogo overlay ventana confirmacion foco",
      },
      {
        id: "feedback",
        control: "feedback",
        name: "Estados y feedback",
        icon: "feedback",
        description: "Alertas, esqueleto, aviso y reintento.",
        terms: "alerta feedback mensaje aviso error exito carga esqueleto",
      },
      {
        id: "calendar",
        control: "calendar",
        name: "Calendario y agenda",
        icon: "calendar",
        description: "Vista diaria por hora, semanal y mensual expandible.",
        terms: "agenda calendario fecha disponibilidad dia semana mes horario",
      },
      {
        id: "plan_cards",
        control: "plan_cards",
        name: "Planes y sesiones",
        icon: "plans",
        description: "Tarjetas de plan y tablero de sesiones arrastrables.",
        terms: "plan planes sesion sesiones arrastrar drag tablero agrupado",
      },
      {
        id: "media",
        control: "media",
        name: "Archivos y adjuntos",
        icon: "media",
        description: "Miniaturas, documentos y estados de carga.",
        terms: "archivo adjunto media imagen documento galeria",
      },
      {
        id: "timeline",
        control: "timeline",
        name: "Actividad",
        icon: "timeline",
        description: "Línea de tiempo de registros sintéticos.",
        terms: "actividad timeline historial eventos",
      },
      {
        id: "link_code",
        control: "link_code",
        name: "Enlace y código",
        icon: "link",
        description: "Copiar enlace y estados de verificación.",
        terms: "enlace link copiar codigo verificacion reenvio",
      },
    ],
  },
];

export const allSections: CatalogSection[] = [overview, ...groups.flatMap((group) => group.sections)];

export const controlSections: CatalogSection[] = allSections.filter((section) => section.control);

export function menuTone(id: string): MenuTone {
  return groups.find((group) => group.sections.some((section) => section.id === id))?.tone ?? "primary";
}
