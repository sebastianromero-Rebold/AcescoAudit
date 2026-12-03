// Metodología del Rebold Audit (indicadores, criterios y rúbrica) para ver el cuadro de mando antes de conectar el backend.
// No tiene datos de Acesco: esos llegan del Google Sheet a través de Apps Script.
window.AUDIT_DATA = {
 "cliente": "Acesco",
 "agencia": "Agencia",
 "inicio_plan": "2026-12-01",
 "corte": "",
 "mes_base": "",
 "fecha_base": "2026-12-01",
 "indicadores": [
  {
   "id": "AES",
   "nombre": "Activation Efficiency Score",
   "corto": "Activación",
   "mide": "Tracking, estructura de campañas, eficiencia de inversión y cadencia de optimización.",
   "hub": "Activation Hub"
  },
  {
   "id": "CES",
   "nombre": "Creative Effectiveness Score",
   "corto": "Creatividad",
   "mide": "Insight, match mensaje-audiencia, performance creativo y fatiga creativa.",
   "hub": "Creative Lab"
  },
  {
   "id": "UXCS",
   "nombre": "User Experience Conversion Score",
   "corto": "Experiencia",
   "mide": "Velocidad, propuesta de valor, funnel, fricciones y experiencia mobile.",
   "hub": "Diseño web y app / UX (ecommerce)"
  },
  {
   "id": "AIS",
   "nombre": "Audience Intelligence Score",
   "corto": "Audiencias",
   "mide": "Segmentación real, uso de 1P/CRM, escalabilidad y aprendizaje continuo.",
   "hub": "Insight Factory / Audience Nexus"
  }
 ],
 "criterios": [
  {
   "id": "AES-1",
   "ind": "AES",
   "nombre": "Tracking y medición",
   "evalua": "Cobertura y calidad del tracking (píxeles, Conversions API, deduplicación, eventos clave).",
   "peso": 0.2
  },
  {
   "id": "AES-2",
   "ind": "AES",
   "nombre": "Estructura de campañas",
   "evalua": "Organización de cuentas/campañas, segmentación, exclusiones, jerarquía de objetivos.",
   "peso": 0.15
  },
  {
   "id": "AES-3",
   "ind": "AES",
   "nombre": "Eficiencia de inversión",
   "evalua": "CPA / CPL / ROAS vs. benchmark de categoría y vs. periodo anterior.",
   "peso": 0.25
  },
  {
   "id": "AES-4",
   "ind": "AES",
   "nombre": "Cadencia de optimización",
   "evalua": "Frecuencia y disciplina de revisión y ajuste de la pauta (semanal, quincenal, ad hoc).",
   "peso": 0.15
  },
  {
   "id": "AES-5",
   "ind": "AES",
   "nombre": "Atribución multicanal",
   "evalua": "Claridad de atribución entre canales (MMP, UTMs, deduplicación web/app).",
   "peso": 0.1
  },
  {
   "id": "AES-6",
   "ind": "AES",
   "nombre": "Gobernanza y Reporting",
   "evalua": "Claridad de reportes y KPIs de decisiones",
   "peso": 0.15
  },
  {
   "id": "CES-1",
   "ind": "CES",
   "nombre": "Insight y territorio de marca",
   "evalua": "Solidez del insight detrás de la pieza y conexión con un territorio de marca definido.",
   "peso": 0.2
  },
  {
   "id": "CES-2",
   "ind": "CES",
   "nombre": "Match mensaje-audiencia",
   "evalua": "Pertinencia del mensaje creativo frente al segmento de audiencia al que se dirige.",
   "peso": 0.2
  },
  {
   "id": "CES-3",
   "ind": "CES",
   "nombre": "Performance creativo",
   "evalua": "CTR, engagement rate y demás métricas de desempeño de la pieza vs. benchmark.",
   "peso": 0.25
  },
  {
   "id": "CES-4",
   "ind": "CES",
   "nombre": "Fatiga creativa",
   "evalua": "Frecuencia de exposición y caída de CTR/engagement por sobreexposición de la misma pieza.",
   "peso": 0.15
  },
  {
   "id": "CES-5",
   "ind": "CES",
   "nombre": "Velocidad de producción",
   "evalua": "Tiempo y capacidad de adaptar/producir piezas a múltiples formatos y audiencias.",
   "peso": 0.2
  },
  {
   "id": "UXCS-1",
   "ind": "UXCS",
   "nombre": "Velocidad de carga",
   "evalua": "Core Web Vitals y tiempos de carga en web y app.",
   "peso": 0.2
  },
  {
   "id": "UXCS-2",
   "ind": "UXCS",
   "nombre": "Propuesta de valor",
   "evalua": "Claridad de la oferta y jerarquía de información desde el aterrizaje.",
   "peso": 0.2
  },
  {
   "id": "UXCS-3",
   "ind": "UXCS",
   "nombre": "Funnel de compra y fricciones",
   "evalua": "Fricciones a lo largo del funnel de checkout (carrito, pago, confirmación).",
   "peso": 0.25
  },
  {
   "id": "UXCS-4",
   "ind": "UXCS",
   "nombre": "Experiencia mobile / responsive",
   "evalua": "Calidad de la experiencia en dispositivos móviles y consistencia con desktop.",
   "peso": 0.15
  },
  {
   "id": "UXCS-5",
   "ind": "UXCS",
   "nombre": "Errores técnicos",
   "evalua": "Fallas puntuales (add to cart, formularios, checkout) y alertas de plataformas (Google, etc.).",
   "peso": 0.2
  },
  {
   "id": "AIS-1",
   "ind": "AIS",
   "nombre": "Segmentación real",
   "evalua": "Profundidad de segmentación más allá de intereses básicos de plataforma.",
   "peso": 0.2
  },
  {
   "id": "AIS-2",
   "ind": "AIS",
   "nombre": "Uso de 1P data / CRM",
   "evalua": "Grado de uso de data propia (CRM, transaccional) para pauta y activación.",
   "peso": 0.2
  },
  {
   "id": "AIS-3",
   "ind": "AIS",
   "nombre": "Escalabilidad de audiencias",
   "evalua": "Tamaño y calidad de audiencias lookalike/similares, capacidad de escalar sin perder eficiencia.",
   "peso": 0.25
  },
  {
   "id": "AIS-4",
   "ind": "AIS",
   "nombre": "Frescura de bases",
   "evalua": "Periodicidad de actualización/refresh de audiencias y bases de negocio.",
   "peso": 0.15
  },
  {
   "id": "AIS-5",
   "ind": "AIS",
   "nombre": "Aprendizaje continuo",
   "evalua": "Existencia de tests activos y de un ciclo donde los insights se traducen en acción.",
   "peso": 0.2
  }
 ],
 "rubrica": {
  "AES-1": [
   "Sin píxeles instalados o tracking roto; eventos clave no se disparan; sin capa server-side.",
   "Píxeles instalados pero sin Conversions API ni deduplicación; eventos parciales, matching pobre.",
   "Tracking básico con Conversions API en al menos un canal; eventos clave capturados con brechas de matching.",
   "Conversions API activa en los canales principales, deduplicación validada, eventos de valor capturados en todo el funnel.",
   "Tracking server-side robusto en todos los canales, deduplicación auditada periódicamente, cobertura completa del funnel."
  ],
  "AES-2": [
   "Cuentas desorganizadas, sin naming convention, objetivos mezclados, sin exclusiones.",
   "Estructura parcial, duplicación de audiencias entre campañas, exclusiones inconsistentes.",
   "Naming convention aplicada, jerarquía de objetivos clara, sin revisión regular de solapamiento de audiencias.",
   "Estructura limpia, exclusiones activas y mantenidas, testing A/B de campañas ordenado.",
   "Estructura modular y escalable, sin canibalización entre campañas, gobernanza documentada."
  ],
  "AES-3": [
   "CPA/CPL/ROAS muy por fuera del benchmark de categoría, sin mejora en el tiempo.",
   "Resultados por debajo del benchmark, con mejoras esporádicas no sostenidas.",
   "En línea con el benchmark de categoría, con variabilidad relevante mes a mes.",
   "Por encima del benchmark, con tendencia de mejora sostenida.",
   "Consistentemente top-tier vs. benchmark, con casos de eficiencia documentados y replicables."
  ],
  "AES-4": [
   "Sin revisión regular; ajustes solo reactivos ante caídas graves.",
   "Revisión esporádica, sin calendario ni responsable definido.",
   "Revisión mensual básica.",
   "Revisión quincenal o semanal con bitácora de cambios y resultados.",
   "Ciclo de optimización continuo (semanal o más), con hipótesis, test y documentación de aprendizajes."
  ],
  "AES-5": [
   "Sin MMP ni forma de diferenciar canal de origen en app; ningún canal con tracking validado.",
   "MMP ausente, atribución basada en supuestos; un solo canal (ej. Google) con tracking confiable.",
   "Al menos dos canales con tracking validado, el resto en proceso de validación.",
   "MMP implementado o en piloto avanzado, mayoría de canales conectados y validados.",
   "MMP maduro conectado a todos los canales relevantes, atribución cruzada web/app validada y auditada."
  ],
  "AES-6": [
   "No hay reportes estandarizados; los KPIs cambian según quién los presenta; las decisiones de pauta no quedan documentadas en ningún lado.",
   "Existen reportes, pero son inconsistentes entre periodos, sin KPIs fijos ni justificación de las decisiones que se tomaron a partir de ellos..",
   "Reporte periódico con KPIs definidos, pero sin trazabilidad clara de qué decisión se tomó a partir de qué dato.",
   "Reporte estandarizado con KPIs fijos y consistentes; las decisiones quedan documentadas y son trazables al dato que las originó..",
   "Reporting maduro y automatizado, con KPIs alineados a negocio, historial de decisiones auditable, e insumo directo para el ciclo de optimización (AES-4)."
  ],
  "CES-1": [
   "Piezas sin insight identificable, sin conexión a un territorio de marca.",
   "Insight genérico, territorio de marca inconsistente entre piezas.",
   "Territorio de marca definido pero aplicado de forma irregular.",
   "Insight claro y territorio de marca aplicado consistentemente en la mayoría de piezas.",
   "Insight diferenciador, territorio coherente y reconocible en todas las piezas, validado con resultados."
  ],
  "CES-2": [
   "Mensaje genérico, mismo copy/creative para todas las audiencias.",
   "Segmentación de mensaje mínima, poca personalización real.",
   "Mensajes diferenciados para 2–3 segmentos principales.",
   "Mensajes personalizados por segmento, con testing de variantes.",
   "Personalización granular validada con datos, con mejoras medibles en engagement por segmento."
  ],
  "CES-3": [
   "CTR / engagement muy por debajo del benchmark.",
   "Por debajo del benchmark de forma sostenida.",
   "En línea con el benchmark de la industria.",
   "Por encima del benchmark, con piezas ganadoras identificadas.",
   "Consistentemente top-tier, con casos documentados (ej. CTR 2x benchmark)."
  ],
  "CES-4": [
   "Piezas repetidas por meses sin rotación, frecuencia muy alta sin control.",
   "Rotación esporádica, sin monitoreo de frecuencia.",
   "Monitoreo de frecuencia básico, rotación reactiva cuando cae el CTR.",
   "Calendario de rotación definido, frecuencia monitoreada proactivamente.",
   "Sistema de rotación predictivo, frecuencia óptima mantenida por canal/segmento."
  ],
  "CES-5": [
   "Producción toma semanas, cuello de botella evidente para el negocio.",
   "Producción lenta, sin proceso estandarizado.",
   "Proceso definido, tiempos de días para piezas estándar.",
   "Producción ágil (horas a 1–2 días), con uso de IA/herramientas de aceleración.",
   "Producción casi en tiempo real, alta capacidad de adaptar formatos sin sacrificar calidad."
  ],
  "UXCS-1": [
   "Core Web Vitals en rojo, tiempos de carga mayores a 5 segundos.",
   "Vitals mixtos, problemas de performance visibles en páginas clave.",
   "Vitals aceptables pero no óptimos, sin monitoreo continuo.",
   "Vitals en verde en la mayoría de páginas clave.",
   "Vitals óptimos en todas las páginas críticas, con monitoreo continuo y alertas automáticas."
  ],
  "UXCS-2": [
   "Oferta poco clara, jerarquía visual confusa desde el aterrizaje.",
   "Propuesta de valor presente pero débil o poco visible.",
   "Propuesta de valor clara en home, inconsistente en el resto del sitio.",
   "Propuesta de valor clara y consistente en los puntos clave del journey.",
   "Propuesta de valor optimizada con testing, adaptada por segmento o canal de entrada."
  ],
  "UXCS-3": [
   "Fricciones graves conocidas sin resolver (ej. fallas en add to cart), con caída de conversión evidente.",
   "Fricciones identificadas pero sin plan ni fecha de resolución.",
   "Fricciones menores, funnel funcional pero sin optimización activa.",
   "Funnel optimizado, fricciones principales resueltas, con monitoreo activo.",
   "Funnel best-in-class, testing continuo de cada paso, fricciones mínimas."
  ],
  "UXCS-4": [
   "Experiencia mobile rota o muy inferior a desktop.",
   "Funcional pero con problemas visibles de usabilidad en mobile.",
   "Experiencia mobile aceptable, con paridad parcial frente a desktop.",
   "Experiencia mobile sólida, con paridad funcional frente a desktop.",
   "Experiencia mobile-first, optimizada específicamente para el comportamiento del usuario móvil."
  ],
  "UXCS-5": [
   "Errores activos y conocidos sin resolver (ej. alertas de Google), con impacto directo en conversión.",
   "Errores identificados, en cola de resolución sin fecha definida.",
   "Errores menores, con monitoreo reactivo.",
   "QA regular, errores resueltos con rapidez cuando aparecen.",
   "QA proactivo y automatizado, errores detectados y corregidos antes de impactar la conversión."
  ],
  "AIS-1": [
   "Segmentación solo por intereses o demográficos básicos de plataforma.",
   "Segmentación algo más granular, pero sin variables propias de negocio.",
   "Segmentación incorpora algunas variables de comportamiento o de negocio.",
   "Segmentación robusta que combina comportamiento, negocio y plataforma.",
   "Segmentación avanzada y dinámica, validada con resultados de negocio."
  ],
  "AIS-2": [
   "La 1P data o el CRM no se usa en pauta.",
   "Uso mínimo y esporádico de 1P data.",
   "1P data usada para públicos de retención básicos.",
   "1P data integrada de forma regular en la estrategia de audiencias.",
   "1P data como eje central de la estrategia de audiencias, con integración técnica madura (CDP/CRM conectado)."
  ],
  "AIS-3": [
   "Audiencias pequeñas o sin capacidad real de generar lookalikes.",
   "Lookalikes básicos, de tamaño limitado.",
   "Lookalikes funcionales con tamaño moderado.",
   "Lookalikes escalados manteniendo eficiencia de performance.",
   "Escalabilidad probada: audiencias grandes sin pérdida de performance."
  ],
  "AIS-4": [
   "Bases sin actualizar hace más de 6 meses, o nunca refrescadas.",
   "Actualización esporádica, sin calendario definido.",
   "Refresh cada 2–3 meses.",
   "Refresh mensual.",
   "Refresh continuo o automatizado."
  ],
  "AIS-5": [
   "Sin tests activos; los insights no se traducen en acción.",
   "Tests esporádicos, aprendizajes no documentados.",
   "Tests regulares, aprendizajes documentados pero de aplicación lenta.",
   "Ciclo de test → aprendizaje → acción activo y regular.",
   "Cultura de experimentación madura: aprendizajes aplicados rápido y compartidos entre cuentas."
  ]
 },
 "base": {},
 "evidencia": {},
 "recomendaciones": [],
 "log": []
};
