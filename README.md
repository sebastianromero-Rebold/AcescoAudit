# Acesco · Rebold Audit — Cuadro de mando

Cuadro de control del **Rebold Audit de Acesco**. El equipo de Acesco y la agencia reportan cada ajuste que pide la auditoría, Rebold lo valida, y solo entonces se mueve el **ORI** (Optimization Readiness Index).

Es la misma herramienta de la auditoría de D1 (backend 2.6.0), adaptada para Acesco y con lo aprendido allí: IDs desde S100, columna de criterio en Alertas, estado *Aplazado*, reabrir aprobados, comentarios editables de Rebold y resumen semanal por correo.

Publicado en https://sebastianromero-rebold.github.io/AcescoAudit/

## Piezas

| Pieza | Dónde | Qué hace |
|---|---|---|
| Google Sheet `Acesco_Rebold_Audit_Seguimiento` | Drive | Donde operaciones carga mediciones y hallazgos. Plantilla con la metodología completa y sin datos. |
| `apps-script/Code.gs` | Apps Script del Sheet | Backend: códigos de acceso, IDs, seguimiento, log y respaldo, Slack, resumen de los lunes. |
| `index.html` | GitHub Pages | El cuadro de mando. Sin `CONFIG.BACKEND_URL` muestra solo la metodología (`data.js`); con la URL `/exec` trabaja en vivo. |

## Qué muestra

| Pestaña | Contenido |
|---|---|
| 1 · ORI | ORI validado, banda de lectura, línea base, potencial si se aprueba lo pendiente y la ruta semana a semana. |
| 2 · Indicadores y criterios | AES, CES, UXCS y AIS abiertos en sus criterios, con la evidencia de `Mediciones_Mensuales`. |
| 3 · Seguimiento | Los hallazgos de `Alertas_QuickWins_Acciones`, filtrables por equipo, tipo, prioridad, responsable, indicador, criterio, horizonte, estado, validación y fechas. |
| 4 · Eficiencia | Tiempos de resolución y validación, cumplimiento de fecha límite y vencidas. Exporta CSV. |
| 5 · Bitácora | Cada alta, cambio de estado y validación con fecha, hora y usuario. Exporta CSV. |
| 6 · Rúbrica | La rúbrica 0–10 por criterio, con la banda actual de Acesco resaltada. |

## Regla del ORI

```
score criterio = línea base (último mes de Mediciones_Mensuales) + Σ delta de los hallazgos APROBADOS por Rebold
indicador     = promedio simple de sus criterios × 10, redondeado a 1 decimal   ← igual que la hoja Resumen_ORI
ORI           = promedio de AES, CES, UXCS y AIS (25% c/u)
```

- `delta` por defecto: Alta 1,0 · Media 0,5 · Baja 0,3 puntos sobre el criterio; 0 si está descartado o es "PENDIENTE POR AUDITAR". Se puede cambiar en la hoja `Seguimiento`.
- Un hallazgo sin criterio (columna M de Alertas vacía) no suma al ORI aunque se apruebe.
- Lo *Realizado* queda en **Pendiente validación** y no mueve el ORI hasta que Rebold lo aprueba.

## Quién reporta qué

La columna **Responsable** de `Alertas_QuickWins_Acciones` define quién reporta cada ajuste:

| Responsable | Lo reporta |
|---|---|
| Dice "Acesco" (p. ej. `Acesco (Web)`, `Acesco · TI`) | el equipo de Acesco (`CLIENTE_CODE`) |
| Nombra a la agencia o no nombra a Acesco | la agencia (`AGENCIA_CODE`) |
| Nombra a los dos (`Acesco + Agencia X`) | cualquiera de los dos |

Rebold (`REBOLD_CODE`) valida, devuelve, comenta, aplaza, reabre y sube hallazgos. `LECTURA_CODE` es opcional, solo para consultar.

## Puesta en marcha

1. Abrir el Google Sheet `Acesco_Rebold_Audit_Seguimiento` → *Extensiones → Apps Script*. Con la cuenta dueña del Sheet.
2. Borrar el contenido de `Código.gs`, pegar el de [apps-script/Code.gs](https://raw.githubusercontent.com/sebastianromero-Rebold/AcescoAudit/main/apps-script/Code.gs) y guardar.
3. *Configuración del proyecto (⚙) → Propiedades del script* → agregar:

   | Propiedad | Valor |
   |---|---|
   | `CLIENTE_CODE` | código para el equipo de Acesco |
   | `AGENCIA_CODE` | código para la agencia |
   | `AGENCIA_NOMBRE` | nombre de la agencia, tal como se escribirá en *Responsable* |
   | `REBOLD_CODE` | código para Rebold |
   | `LECTURA_CODE` | opcional |
   | `DASHBOARD_URL` | `https://sebastianromero-rebold.github.io/AcescoAudit/` |
   | `SLACK_BOT_TOKEN` y `SLACK_REBOLD_ID` | el mismo bot de D1 y el canal de Rebold para Acesco |
   | `RESUMEN_DESTINATARIOS` | correos del resumen de los lunes, separados por coma |
   | `RESUMEN_RESPONDER_A` | opcional |

   Cada código debe ser distinto. Los códigos nunca van en este repositorio (es público).
4. Ejecutar `setup()` una vez y autorizar. Crea `Seguimiento`, `Log_Cambios` y el Sheet de respaldo `Acesco_Rebold_Audit_Log_Respaldo`, y al final muestra `revisarConfiguracion()` en el registro.
5. *Implementar → Nueva implementación → Aplicación web*: ejecutar como **yo**, acceso **cualquier persona**. Copiar la URL `/exec` en `CONFIG.BACKEND_URL` de `index.html`.
6. Opcional: `probarSlack()`, `probarResumen()` y, cuando todo esté bien, `instalarResumenSemanal()` (lunes 10:00, hora de Bogotá). El disparador queda a nombre de quien lo instala.

Para cambios de código: pegar el nuevo `Code.gs` y publicar en *Gestionar implementaciones → ✏️ → Nueva versión*, para que la URL no cambie.

## Cómo carga operaciones

1. **Mediciones_Mensuales**: una fila por criterio con mes (AAAA-MM), indicador, criterio, score 0–10, evidencia y fecha de carga. El último mes cargado es la línea base del ORI.
2. **Alertas_QuickWins_Acciones**: un hallazgo por fila con tipo, prioridad, descripción, impacto, **responsable**, fecha de detección, fecha límite y **ID_Criterio (columna M)**. No llenar la columna L: el script pone el ID.
3. **Resumen_ORI**: agregar el mes (AAAA-MM) en la columna A; el resto se calcula.

## Diagnóstico

- `revisarConfiguracion()`: lista cada propiedad (sin mostrar códigos ni tokens), avisa si una está mal escrita o si dos códigos son iguales.
- `revisarDisparadores()`: muestra la cuenta actual y sus disparadores.
- `limpiarDuplicadosSeguimiento()`: borra filas repetidas sin movimiento en `Seguimiento`.

## Archivos

- `index.html`: el dashboard completo (HTML/CSS/JS sin dependencias).
- `data.js`: metodología (indicadores, criterios, rúbrica) para ver el dashboard antes de conectarlo. No tiene datos de Acesco.
- `apps-script/Code.gs`: backend en Google Apps Script.
