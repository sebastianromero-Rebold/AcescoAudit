/**
 * Acesco · Rebold Audit — backend del cuadro de mando (Google Apps Script).
 * Basado en el backend de D1 (v2.6.0): mismo flujo, mismas reglas del ORI.
 *
 * Fuente: el Google Sheet al que está vinculado este script ("Acesco_Rebold_Audit_Seguimiento").
 * - Lee Indicadores, Criterios, Rubrica_Scoring y Mediciones_Mensuales (línea base del ORI).
 * - Los hallazgos viven en Alertas_QuickWins_Acciones (los carga operaciones). El script les asigna
 *   un ID en la columna L y guarda el seguimiento (estado que reporta cada equipo, validación de Rebold,
 *   tiempos) en la hoja "Seguimiento". La columna "Estado" de Alertas se mantiene sincronizada.
 *   La columna M (ID_Criterio) dice qué criterio mueve el hallazgo.
 * - Cada cambio queda en "Log_Cambios" y en un Google Sheet de respaldo independiente.
 * - Cada cambio de estado notifica a Rebold por Slack. Los lunes sale un resumen por correo.
 *
 * Propiedades del script (Configuración del proyecto → Propiedades del script):
 *   CLIENTE_CODE       código de acceso del equipo de Acesco (reporta los ajustes cuyo responsable dice "Acesco")
 *   AGENCIA_CODE       código de acceso de la agencia (reporta los demás ajustes)
 *   AGENCIA_NOMBRE     nombre de la agencia como aparece en el dashboard y en "Responsable" (p. ej. "Agencia X")
 *   REBOLD_CODE        código de Rebold (valida, comenta, aplaza, reabre y sube hallazgos)
 *   LECTURA_CODE       opcional, solo lectura
 *   SLACK_BOT_TOKEN    xoxb-… (scope chat:write). Alternativa: SLACK_WEBHOOK_URL
 *   SLACK_REBOLD_ID    usuario (U…) o canal (C…) de Rebold que recibe las notificaciones
 *   DASHBOARD_URL      https://sebastianromero-rebold.github.io/AcescoAudit/
 *   INICIO_PLAN        opcional, AAAA-MM-DD: inicio del plan de ajustes (por defecto, la primera fecha de detección)
 *   SHEET_ID, LOG_BACKUP_ID  los crea setup()
 *   RESUMEN_DESTINATARIOS  correos del resumen semanal, separados por coma
 *   RESUMEN_RESPONDER_A    opcional, correo al que llegan las respuestas del resumen
 */
var VERSION = '1.0.0';
var CLIENTE = 'Acesco';
var SH_ALERTAS = 'Alertas_QuickWins_Acciones';
var SH_SEG = 'Seguimiento';
var SH_LOG = 'Log_Cambios';
var COL_ID = 12;   // columna L de Alertas_QuickWins_Acciones
var COL_CRIT = 13; // columna M de Alertas_QuickWins_Acciones (ID_Criterio)
var SEG_COLS = ['id', 'criterio', 'horizonte', 'delta', 'fecha_alta', 'estado', 'comentario', 'fecha_estado', 'fecha_realizado',
  'validacion', 'validado_por', 'fecha_validacion', 'comentario_validacion', 'horas_resolucion', 'horas_validacion', 'fecha_aplazada'];
var LOG_COLS = ['ts', 'usuario', 'rol', 'accion', 'id', 'antes', 'despues', 'comentario', 'snapshot'];
var CORTOS = { AES: 'Activación', CES: 'Creatividad', UXCS: 'Experiencia', AIS: 'Audiencias' };
var ESTADOS_EQUIPO = ['En curso', 'Realizado', 'Necesita apoyo', 'No se pudo realizar', 'Aplazado'];
var TZ = 'America/Bogota';
var PROPS = ['CLIENTE_CODE', 'AGENCIA_CODE', 'AGENCIA_NOMBRE', 'REBOLD_CODE', 'LECTURA_CODE', 'SLACK_BOT_TOKEN', 'SLACK_REBOLD_ID', 'SLACK_WEBHOOK_URL',
  'DASHBOARD_URL', 'INICIO_PLAN', 'SHEET_ID', 'LOG_BACKUP_ID', 'RESUMEN_DESTINATARIOS', 'RESUMEN_RESPONDER_A'];

function prop_(k) { return String(PropertiesService.getScriptProperties().getProperty(k) || '').trim(); }
function agencia_() { return prop_('AGENCIA_NOMBRE') || 'Agencia'; }
function titulo_() { return CLIENTE + ' · Rebold Audit'; }
function nombreRol_(role) { return { agencia: agencia_(), cliente: CLIENTE, rebold: 'Rebold', lectura: 'Lectura' }[role] || role; }
function reRx_(t) { return new RegExp(String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); }

function ss_() { var id = prop_('SHEET_ID'); return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet(); }

/* IDs de seguimiento: S01…S99 y luego S100, S101… (sin recortar a dos dígitos). */
function idNum_(id) { return parseInt(String(id || '').replace(/^S/i, ''), 10) || 0; }
function fmtId_(n) { return 'S' + (n < 10 ? '0' + n : String(n)); }
/** Número más alto usado en Alertas (columna L) y en Seguimiento (columna A). */
function maxId_() {
  var ss = ss_(), al = ss.getSheetByName(SH_ALERTAS), seg = ss.getSheetByName(SH_SEG), m = 0;
  if (al.getLastRow() > 1) al.getRange(2, COL_ID, al.getLastRow() - 1, 1).getValues().forEach(function (v) { m = Math.max(m, idNum_(v[0])); });
  if (seg.getLastRow() > 1) seg.getRange(2, 1, seg.getLastRow() - 1, 1).getValues().forEach(function (v) { m = Math.max(m, idNum_(v[0])); });
  return m;
}

/* ---------------- Instalación ---------------- */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Ejecuta setup() desde el Apps Script del Google Sheet (Extensiones → Apps Script).');
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', ss.getId());
  ensureSheet_(ss, SH_SEG, SEG_COLS);
  ensureSheet_(ss, SH_LOG, LOG_COLS);
  var al = ss.getSheetByName(SH_ALERTAS);
  if (!al) throw new Error('No existe la hoja ' + SH_ALERTAS + ' en este Google Sheet.');
  if (!al.getRange(1, COL_ID).getValue()) al.getRange(1, COL_ID).setValue('ID_Seguimiento').setFontWeight('bold');
  if (!al.getRange(1, COL_CRIT).getValue()) al.getRange(1, COL_CRIT).setValue('ID_Criterio').setFontWeight('bold');
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('LOG_BACKUP_ID')) {
    var bk = SpreadsheetApp.create(CLIENTE + '_Rebold_Audit_Log_Respaldo');
    ensureSheet_(bk, SH_LOG, LOG_COLS);
    var def = bk.getSheetByName('Hoja 1') || bk.getSheetByName('Sheet1');
    if (def) bk.deleteSheet(def);
    p.setProperty('LOG_BACKUP_ID', bk.getId());
    Logger.log('Respaldo creado: ' + bk.getUrl());
  }
  var n = sync_();
  Logger.log('Listo. Backend v' + VERSION + ' · hallazgos nuevos registrados: ' + n);
  revisarConfiguracion();
}
function ensureSheet_(ss, name, cols) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Asigna ID a las filas nuevas de Alertas y les crea su fila de Seguimiento. Devuelve cuántas registró. */
function sync_() {
  var ss = ss_(), al = ss.getSheetByName(SH_ALERTAS), seg = ss.getSheetByName(SH_SEG);
  var last = al.getLastRow(); if (last < 2) return 0;
  var vals = al.getRange(2, 1, last - 1, COL_CRIT).getValues();
  var nuevos = vals.some(function (r) { return r[0] && !r[COL_ID - 1]; });
  if (!nuevos) return 0;
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    vals = al.getRange(2, 1, last - 1, COL_CRIT).getValues();
    var max = vals.reduce(function (m, r) { return Math.max(m, idNum_(r[COL_ID - 1])); }, 0);
    var n = 0, ts = now_();
    // IDs que ya tienen fila en Seguimiento (p. ej. cargadas a mano con criterio, horizonte y delta).
    var enSeg = {};
    if (seg.getLastRow() > 1) seg.getRange(2, 1, seg.getLastRow() - 1, 1).getValues().forEach(function (v) { if (v[0]) enSeg[String(v[0]).trim()] = true; });
    vals.forEach(function (r, i) {
      if (!r[0] || r[COL_ID - 1]) return;
      var id = fmtId_(++max);
      al.getRange(i + 2, COL_ID).setValue(id);
      if (enSeg[id]) return; // ya registrada: solo se enlaza el ID, sin duplicar ni pisar lo cargado
      var estado = { 'En curso': 'En curso', 'Descartado': 'Descartado', 'Completado': 'Realizado' }[String(r[10])] || 'Pendiente';
      var prio = String(r[4]), desc = String(r[5]);
      var rec = {
        id: id, criterio: String(r[COL_CRIT - 1] || '').trim(), horizonte: horizonte_(String(r[3]), dateOnly_(r[9]), dateOnly_(r[8])),
        delta: deltaDef_(prio, estado, desc),
        fecha_alta: r[8] ? dateOnly_(r[8]) + 'T00:00:00' : ts, estado: estado, comentario: '', fecha_estado: '', fecha_realizado: '',
        validacion: estado === 'Realizado' ? 'Pendiente validación' : 'Sin enviar', validado_por: '', fecha_validacion: '',
        comentario_validacion: '', horas_resolucion: '', horas_validacion: ''
      };
      seg.appendRow(SEG_COLS.map(function (k) { return rec[k]; }));
      log_({ usuario: 'Rebold', role: 'rebold' }, 'Alta de hallazgo', rec, '', estado, String(r[3]) + ' · ' + prio);
      n++;
    });
    return n;
  } finally { lock.releaseLock(); }
}
/** Quick win: hasta 3 semanas desde la detección; mediano plazo: hasta 8 semanas; después, largo plazo. */
function horizonte_(tipo, lim, desde) {
  if (tipo === 'Quick Win') return 'Quick win';
  if (!lim) return 'Mediano plazo';
  var d0 = desde || Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var dias = Math.round((new Date(lim + 'T12:00:00') - new Date(d0 + 'T12:00:00')) / 864e5);
  if (dias <= 21 && tipo !== 'Proceso en curso') return 'Quick win';
  if (dias <= 56) return 'Mediano plazo';
  return 'Largo plazo';
}
function deltaDef_(prio, estado, desc) {
  if (estado === 'Descartado' || /^PENDIENTE POR AUDITAR/i.test(desc)) return 0;
  return { Alta: 1, Media: 0.5, Baja: 0.3 }[prio] || 0.5;
}

/* ---------------- HTTP ---------------- */
function doGet(e) {
  try {
    var who = auth_(e.parameter.code);
    if (e.parameter.action === 'ping') return json_({ ok: true, version: VERSION, role: who.role });
    sync_();
    return json_({ ok: true, role: who.role, data: readAll_() });
  } catch (err) { return json_({ ok: false, error: String(err.message || err) }); }
}
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var b = JSON.parse(e.postData.contents);
    var who = auth_(b.code);
    who.usuario = String(b.usuario || who.role).slice(0, 80);
    if (!lock.tryLock(25000)) throw new Error('El sistema está ocupado, intenta de nuevo.');
    var out;
    asegurarColumnasSeg_();
    if (b.action === 'estado') out = cambiarEstado_(who, b);
    else if (b.action === 'validar') out = validar_(who, b);
    else if (b.action === 'alta') out = alta_(who, b.rec || {});
    else if (b.action === 'editarComentario') out = editarComentario_(who, b);
    else if (b.action === 'comentar') out = comentar_(who, b);
    else if (b.action === 'editarNota') out = editarNota_(who, b);
    else if (b.action === 'reabrir') out = reabrir_(who, b);
    else if (b.action === 'aplazar') out = aplazar_(who, b);
    else throw new Error('Acción desconocida');
    return json_(Object.assign({ ok: true }, out));
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  } finally { try { lock.releaseLock(); } catch (x) { } }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function auth_(code) {
  var p = PropertiesService.getScriptProperties();
  code = String(code || '').trim();
  if (!code) throw new Error('Falta el código de acceso (parámetro code)');
  var map = { agencia: 'AGENCIA_CODE', rebold: 'REBOLD_CODE', cliente: 'CLIENTE_CODE', lectura: 'LECTURA_CODE' }, hay = 0;
  for (var role in map) {
    var c = String(p.getProperty(map[role]) || '').trim();
    if (c) hay++;
    if (c && code === c) return { role: role };
  }
  if (!hay) throw new Error('El script no tiene códigos configurados (REBOLD_CODE, CLIENTE_CODE, AGENCIA_CODE en Propiedades del script)');
  throw new Error('Código de acceso inválido');
}
/** Diagnóstico: muestra qué propiedades existen y su largo, sin revelar los valores. */
function revisarConfiguracion() {
  var p = PropertiesService.getScriptProperties().getProperties();
  Logger.log('Backend v' + VERSION + ' · cliente ' + CLIENTE + ' · agencia "' + agencia_() + '" · cuenta ' + Session.getEffectiveUser().getEmail());
  PROPS.forEach(function (k) {
    var v = p[k];
    var mostrar = /NOMBRE|DASHBOARD_URL|INICIO|SHEET_ID|BACKUP|RESUMEN|SLACK_REBOLD_ID/.test(k);
    Logger.log(k + ': ' + (v ? 'OK (' + (mostrar ? v : v.length + ' caracteres') + (v !== v.trim() ? ', TIENE ESPACIOS AL INICIO O FINAL' : '') + ')' : 'NO EXISTE'));
  });
  Object.keys(p).filter(function (k) { return PROPS.indexOf(k) < 0; })
    .forEach(function (k) { Logger.log('Propiedad con otro nombre (¿mal escrita?): "' + k + '"'); });
  var codes = ['CLIENTE_CODE', 'AGENCIA_CODE', 'REBOLD_CODE', 'LECTURA_CODE'].map(function (k) { return String(p[k] || '').trim(); }).filter(String);
  if (codes.length !== codes.filter(function (c, i) { return codes.indexOf(c) === i; }).length) Logger.log('ATENCIÓN: hay dos códigos iguales; cada rol necesita uno distinto.');
}

/* ---------------- Acciones ---------------- */
/** Quién reporta un ajuste según su responsable: el cliente si lo nombra; la agencia si la nombra o si no nombra al cliente. */
function puedeReportar_(role, responsable) {
  var t = String(responsable || ''), cli = reRx_(CLIENTE).test(t);
  if (role === 'cliente') return cli;
  if (role === 'agencia') return reRx_(agencia_()).test(t) || /agencia/i.test(t) || !cli;
  return false;
}
function cambiarEstado_(who, b) {
  if (who.role !== 'agencia' && who.role !== 'cliente') throw new Error('Solo ' + agencia_() + ' o ' + CLIENTE + ' reportan el estado de un ajuste.');
  var resp0 = alerta_(b.id).responsable;
  if (!puedeReportar_(who.role, resp0)) throw new Error('Este ajuste está a cargo de ' + (resp0 || 'otro equipo') + '; no lo puede reportar ' + nombreRol_(who.role) + '.');
  if (ESTADOS_EQUIPO.indexOf(b.estado) < 0) throw new Error('Estado inválido');
  var com = String(b.comentario || '').trim();
  if (b.estado !== 'En curso' && !com) throw new Error('El comentario es obligatorio para este estado.');
  var nuevaFecha = String(b.fecha || '').slice(0, 10);
  if (b.estado === 'Aplazado') validarFecha_(nuevaFecha);
  var f = findSeg_(b.id), r = f.rec;
  if (r.estado === 'Descartado') throw new Error('Este hallazgo está descartado.');
  if (r.validacion === 'Aprobado' || r.validacion === 'Cierre ratificado') throw new Error('Este ajuste ya fue validado por Rebold.');
  var antes = r.estado, ts = now_();
  r.estado = b.estado; r.comentario = com; r.fecha_estado = ts;
  if (b.estado === 'Realizado') { r.fecha_realizado = ts; r.horas_resolucion = hrs_(r.fecha_alta, ts); }
  r.fecha_aplazada = b.estado === 'Aplazado' ? nuevaFecha : '';
  r.validacion = b.estado === 'En curso' ? 'Sin enviar' : 'Pendiente validación';
  r.validado_por = ''; r.fecha_validacion = ''; r.comentario_validacion = ''; r.horas_validacion = '';
  writeSeg_(f.row, r);
  syncEstadoAlerta_(r);
  log_(who, 'Cambio de estado', r, antes, b.estado, com + (b.estado === 'Aplazado' ? ' · Nueva fecha propuesta: ' + nuevaFecha : ''));
  var a = alerta_(r.id);
  var txt = '*' + titulo_() + '* — ' + who.usuario + ' (' + nombreRol_(who.role) + ') reportó un cambio\n' +
    '*' + r.id + '* · ' + a.tipo + ' · ' + a.indicador + (r.criterio ? ' · ' + r.criterio : '') + '\n' + corta_(a.descripcion) + '\n' +
    'Estado: ' + antes + ' → *' + b.estado + '*' + (b.estado === 'Aplazado' ? ' (nueva fecha propuesta: ' + nuevaFecha + ')' : '') + (com ? '\n> ' + com : '') +
    (r.validacion === 'Pendiente validación' ? '\n:hourglass: Requiere validación de Rebold para mover el ORI.' : '') + link_(r.id);
  var sent = slack_(txt);
  return { rec: r, slack: { sent: sent, text: r.id + ': ' + antes + ' → ' + b.estado } };
}
/**
 * Rebold reabre un ajuste ya aprobado (o un cierre ratificado) porque el problema volvió.
 * Queda Devuelto y En curso: deja de sumar al ORI hasta que se vuelva a aprobar.
 */
function reabrir_(who, b) {
  if (who.role !== 'rebold') throw new Error('Solo Rebold puede reabrir un ajuste.');
  var com = String(b.comentario || '').trim();
  if (!com) throw new Error('Explica por qué se reabre el ajuste.');
  var f = findSeg_(b.id), r = f.rec;
  if (r.validacion !== 'Aprobado' && r.validacion !== 'Cierre ratificado') throw new Error('Solo se reabren ajustes aprobados o con cierre ratificado.');
  var antes = r.validacion, ts = now_();
  r.validacion = 'Devuelto'; r.estado = 'En curso'; r.fecha_estado = ts;
  r.validado_por = who.usuario; r.fecha_validacion = ts; r.comentario_validacion = com; r.horas_validacion = '';
  writeSeg_(f.row, r);
  syncEstadoAlerta_(r);
  log_(who, 'Reabierto', r, antes, 'Devuelto', com);
  slack_(':leftwards_arrow_with_hook: *' + r.id + ' reabierto* por Rebold (' + who.usuario + ')' + (antes === 'Aprobado' ? ': deja de sumar al ORI hasta una nueva aprobación.' : '.') + '\n> ' + corta_(com) + link_(r.id));
  return { rec: r };
}
/** Rebold aplaza directamente un ajuste abierto (decisión estratégica o técnica), con motivo y nueva fecha. */
function aplazar_(who, b) {
  if (who.role !== 'rebold') throw new Error('Solo Rebold puede aplazar directamente.');
  var com = String(b.comentario || '').trim();
  if (!com) throw new Error('Explica el motivo del aplazamiento.');
  var fecha = String(b.fecha || '').slice(0, 10); validarFecha_(fecha);
  var f = findSeg_(b.id), r = f.rec;
  if (r.estado === 'Descartado' || r.validacion === 'Aprobado' || r.validacion === 'Cierre ratificado') throw new Error('Este ajuste ya está cerrado.');
  var antes = r.estado, ts = now_();
  r.estado = 'Aplazado'; r.fecha_estado = ts; r.fecha_aplazada = fecha;
  r.validacion = 'Aplazamiento aceptado'; r.validado_por = who.usuario; r.fecha_validacion = ts; r.comentario_validacion = com;
  var limAntes = cambiarFechaLimite_(r.id, fecha);
  writeSeg_(f.row, r);
  syncEstadoAlerta_(r);
  log_(who, 'Aplazado por Rebold', r, antes, 'Aplazado', com + ' · Fecha límite: ' + limAntes + ' → ' + fecha);
  slack_(':double_vertical_bar: *' + r.id + ' aplazado* por Rebold (' + who.usuario + ') hasta el ' + fecha + '.\n> ' + corta_(com) + link_(r.id));
  return { rec: r };
}
function validarFecha_(f) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) throw new Error('Indica la nueva fecha límite.');
  if (f <= Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd')) throw new Error('La nueva fecha debe ser posterior a hoy.');
}
/** Cambia la fecha límite (columna J de Alertas) y devuelve la anterior. */
function cambiarFechaLimite_(id, fecha) {
  var al = ss_().getSheetByName(SH_ALERTAS), ids = al.getRange(2, COL_ID, al.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === id) {
    var c = al.getRange(i + 2, 10), antes = dateOnly_(c.getValue());
    c.setValue(fecha);
    return antes;
  }
  throw new Error('No existe el hallazgo ' + id + ' en Alertas.');
}
function validar_(who, b) {
  if (who.role !== 'rebold') throw new Error('Solo Rebold valida los ajustes.');
  var map = { aprobar: 'Aprobado', devolver: 'Devuelto', ratificar: 'Cierre ratificado', apoyo: 'Apoyo en gestión', aplazar: 'Aplazamiento aceptado' };
  var nueva = map[b.decision]; if (!nueva) throw new Error('Decisión inválida');
  var com = String(b.comentario || '').trim();
  if (b.decision !== 'aprobar' && b.decision !== 'aplazar' && !com) throw new Error('El comentario es obligatorio.');
  var f = findSeg_(b.id), r = f.rec;
  if (r.validacion !== 'Pendiente validación') throw new Error('Este ajuste no está pendiente de validación.');
  if (b.decision === 'aprobar' && r.estado !== 'Realizado') throw new Error('Solo se aprueba lo que el equipo marcó como Realizado.');
  if (b.decision === 'ratificar' && r.estado !== 'No se pudo realizar') throw new Error('Solo se ratifica un cierre no realizable.');
  if (b.decision === 'aplazar' && r.estado !== 'Aplazado') throw new Error('Solo se acepta un aplazamiento propuesto.');
  if (b.decision === 'aplazar' && b.fecha) { validarFecha_(String(b.fecha).slice(0, 10)); r.fecha_aplazada = String(b.fecha).slice(0, 10); }
  if (b.decision === 'aplazar' && !r.fecha_aplazada) throw new Error('Falta la nueva fecha límite.');
  var antes = r.validacion, ts = now_();
  r.validacion = nueva; r.validado_por = who.usuario; r.fecha_validacion = ts; r.comentario_validacion = com;
  if (b.decision === 'aprobar') r.horas_validacion = hrs_(r.fecha_realizado, ts);
  if (b.decision === 'devolver') { r.estado = 'En curso'; r.fecha_estado = ts; r.fecha_aplazada = ''; }
  var limAntes = b.decision === 'aplazar' ? cambiarFechaLimite_(r.id, r.fecha_aplazada) : '';
  writeSeg_(f.row, r);
  syncEstadoAlerta_(r);
  log_(who, nueva, r, antes, nueva, com + (b.decision === 'aplazar' ? ' · Fecha límite: ' + limAntes + ' → ' + r.fecha_aplazada : ''));
  if (b.decision === 'aprobar') slack_(':white_check_mark: *' + r.id + ' aprobado* por Rebold (' + who.usuario + '). El ORI se recalcula.' + link_(r.id));
  return { rec: r };
}
/** Rebold corrige el texto de una devolución o de una respuesta de apoyo. El texto anterior queda en el log. */
function editarComentario_(who, b) {
  if (who.role !== 'rebold') throw new Error('Solo Rebold puede editar sus comentarios.');
  var com = String(b.comentario || '').trim();
  if (!com) throw new Error('El comentario no puede quedar vacío.');
  var f = findSeg_(b.id), r = f.rec;
  if (['Devuelto', 'Apoyo en gestión', 'Aplazamiento aceptado'].indexOf(String(r.validacion)) < 0) throw new Error('Solo se editan comentarios de ajustes devueltos, con apoyo respondido o aplazados.');
  var antes = String(r.comentario_validacion || '');
  if (antes.trim() === com) throw new Error('El texto es igual al actual.');
  r.comentario_validacion = com;
  writeSeg_(f.row, r);
  log_(who, 'Edición de comentario', r, antes, com, com);
  return { rec: r };
}
/**
 * Comentario de seguimiento de Rebold sobre un ajuste abierto (en curso, pendiente o con apoyo).
 * No cambia estado ni ORI. Vive en Log_Cambios como "Comentario de Rebold"; el último por ajuste
 * (con sus ediciones) se muestra destacado en el dashboard y en el resumen semanal.
 */
function comentar_(who, b) {
  if (who.role !== 'rebold') throw new Error('Solo Rebold puede comentar.');
  var com = String(b.comentario || '').trim();
  if (!com) throw new Error('El comentario no puede quedar vacío.');
  var r = findSeg_(b.id).rec;
  if (r.estado === 'Descartado' || r.validacion === 'Aprobado' || r.validacion === 'Cierre ratificado') throw new Error('Este ajuste ya está cerrado.');
  log_(who, 'Comentario de Rebold', r, r.estado, r.estado, com);
  return { rec: r };
}
/** Corrige el último comentario de seguimiento de Rebold. El texto anterior queda en el log. */
function editarNota_(who, b) {
  if (who.role !== 'rebold') throw new Error('Solo Rebold puede editar sus comentarios.');
  var com = String(b.comentario || '').trim();
  if (!com) throw new Error('El comentario no puede quedar vacío.');
  var r = findSeg_(b.id).rec, nota = notas_()[r.id];
  if (!nota) throw new Error('Este ajuste no tiene comentario de seguimiento para editar.');
  if (nota.texto.trim() === com) throw new Error('El texto es igual al actual.');
  log_(who, 'Edición de comentario de seguimiento', r, nota.texto, com, com);
  return { rec: r };
}
/** Último comentario de seguimiento de Rebold por ajuste, aplicando sus ediciones posteriores. */
function notas_(log) {
  log = log || rows_(ss_().getSheetByName(SH_LOG), LOG_COLS);
  var out = {};
  log.forEach(function (l) {
    var id = String(l.id).trim();
    if (l.accion === 'Comentario de Rebold') out[id] = { texto: String(l.comentario || ''), ts: String(l.ts), usuario: String(l.usuario), editado: '' };
    else if (l.accion === 'Edición de comentario de seguimiento' && out[id]) { out[id].texto = String(l.despues || l.comentario || ''); out[id].editado = String(l.ts); }
  });
  return out;
}
function alta_(who, x) {
  if (who.role !== 'rebold') throw new Error('Solo Rebold sube hallazgos.');
  if (!x.titulo || !x.criterio || !x.fecha_limite) throw new Error('Faltan descripción, criterio o fecha límite.');
  var ss = ss_(), al = ss.getSheetByName(SH_ALERTAS), ts = now_();
  var ind = String(x.criterio).split('-')[0];
  var id = fmtId_(maxId_() + 1); // se calcula antes de agregar la fila nueva
  al.appendRow([Utilities.formatDate(new Date(), TZ, 'yyyy-MM'), CLIENTE, ind, x.tipo || 'Alerta', x.prioridad || 'Media',
    x.titulo, x.impacto || '', x.responsable || agencia_(), ts, x.fecha_limite, 'Pendiente', id, x.criterio]);
  var r = {
    id: id, criterio: x.criterio, horizonte: x.horizonte || horizonte_(x.tipo, x.fecha_limite, ts.slice(0, 10)),
    delta: Math.max(0, Math.min(5, Number(x.delta) || 0)), fecha_alta: ts, estado: 'Pendiente', comentario: '', fecha_estado: '',
    fecha_realizado: '', validacion: 'Sin enviar', validado_por: '', fecha_validacion: '', comentario_validacion: '',
    horas_resolucion: '', horas_validacion: ''
  };
  ss.getSheetByName(SH_SEG).appendRow(SEG_COLS.map(function (k) { return r[k]; }));
  log_(who, 'Alta de hallazgo', r, '', 'Pendiente', x.titulo);
  slack_('*' + titulo_() + '* — nuevo hallazgo *' + id + '* (' + (x.tipo || 'Alerta') + ', límite ' + x.fecha_limite + ')\n' + corta_(x.titulo) + link_(id));
  return { rec: r };
}
/** Mantiene la columna Estado de Alertas_QuickWins_Acciones alineada con el seguimiento. */
function syncEstadoAlerta_(r) {
  var k = r.estado === 'Aplazado' && r.validacion === 'Aplazamiento aceptado' ? 'Aplazado'
    : r.validacion === 'Aprobado' ? 'Completado'
    : r.validacion === 'Cierre ratificado' ? 'Descartado'
      : r.estado === 'Pendiente' ? 'Pendiente' : 'En curso';
  var al = ss_().getSheetByName(SH_ALERTAS); if (al.getLastRow() < 2) return;
  var ids = al.getRange(2, COL_ID, al.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === r.id) { al.getRange(i + 2, 11).setValue(k); return; }
}

/* ---------------- Lectura ---------------- */
function readAll_() {
  var ss = ss_();
  var ind = values_(ss.getSheetByName('Indicadores')).filter(function (r) { return CORTOS[String(r[0]).trim()]; }).map(function (r) {
    var id = String(r[0]).trim();
    return { id: id, nombre: String(r[1]).trim(), corto: CORTOS[id], mide: String(r[2]).trim(), hub: String(r[3]).trim() };
  });
  var crit = values_(ss.getSheetByName('Criterios')).slice(1).filter(function (r) { return r[0]; }).map(function (r) {
    return { id: String(r[0]).trim(), ind: String(r[1]).trim(), nombre: String(r[2]).trim(), evalua: String(r[3]).trim(), peso: Number(r[4]) };
  });
  var rub = {};
  values_(ss.getSheetByName('Rubrica_Scoring')).forEach(function (r) {
    if (/^(AES|CES|UXCS|AIS)-\d/.test(String(r[0]))) rub[String(r[0]).trim()] = r.slice(3, 8).map(function (x) { return String(x || '').trim(); });
  });
  // Línea base: último mes de Mediciones_Mensuales; por criterio, la fila con la fecha de carga más reciente.
  var med = values_(ss.getSheetByName('Mediciones_Mensuales')).slice(1).filter(function (r) { return r[0] && r[3] && r[5] !== '' && r[5] !== null; });
  var mes = med.reduce(function (m, r) { var k = ym_(r[0]); return k > m ? k : m; }, '');
  var base = {}, evid = {}, fechaBase = '';
  med.filter(function (r) { return ym_(r[0]) === mes; })
    .sort(function (a, b) { return iso_(a[9]) < iso_(b[9]) ? -1 : 1; })
    .forEach(function (r) {
      var id = String(r[3]).trim();
      base[id] = Number(String(r[5]).replace(',', '.'));
      evid[id] = { evidencia: String(r[6] || ''), fuente: String(r[7] || ''), responsable: String(r[8] || '') };
      var fc = iso_(r[9]); if (fc > fechaBase) fechaBase = fc;
    });
  // Hallazgos = Alertas (descripción) + Seguimiento (estado)
  var seg = {};
  // Si un ID aparece varias veces, manda la primera fila (la misma que actualizan las acciones);
  // los campos vacíos se completan con las filas repetidas.
  rows_(ss.getSheetByName(SH_SEG), SEG_COLS).forEach(function (r) {
    var id = String(r.id).trim(); r.id = id;
    if (!seg[id]) { seg[id] = r; return; }
    SEG_COLS.forEach(function (k) { if (seg[id][k] === '' || seg[id][k] === null) seg[id][k] = r[k]; });
  });
  var recs = [];
  var al = ss.getSheetByName(SH_ALERTAS);
  var inicio = '';
  if (al.getLastRow() > 1) al.getRange(2, 1, al.getLastRow() - 1, COL_CRIT).getValues().forEach(function (r) {
    var id = String(r[COL_ID - 1]); if (!r[0] || !seg[id]) return;
    var det = dateOnly_(r[8]); if (det && (!inicio || det < inicio)) inicio = det;
    recs.push(Object.assign({}, seg[id], {
      criterio: String(seg[id].criterio || '').trim() || String(r[COL_CRIT - 1] || '').trim(),
      mes: ym_(r[0]), indicador: String(r[2]).trim(), tipo: String(r[3]), prioridad: String(r[4]), titulo: String(r[5]),
      impacto: String(r[6]), responsable: String(r[7]), fecha_limite: dateOnly_(r[9]), delta: Number(seg[id].delta) || 0
    }));
  });
  var log = rows_(ss.getSheetByName(SH_LOG), LOG_COLS).map(function (l) { delete l.snapshot; return l; });
  var notas = notas_(log);
  var inicioPlan = prop_('INICIO_PLAN') || inicio || Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  recs.forEach(function (r) { r.nota_rebold = notas[r.id] || null; });
  return {
    cliente: CLIENTE, agencia: agencia_(), inicio_plan: inicioPlan, corte: now_(), mes_base: mes, version: VERSION,
    fecha_base: fechaBase || (mes ? mes + '-28' : inicioPlan),
    indicadores: ind, criterios: crit, rubrica: rub, base: base, evidencia: evid, recomendaciones: recs, log: log
  };
}
function alerta_(id) {
  var al = ss_().getSheetByName(SH_ALERTAS); if (al.getLastRow() < 2) return { indicador: '', tipo: '', descripcion: '', responsable: '' };
  var v = al.getRange(2, 1, al.getLastRow() - 1, COL_ID).getValues();
  for (var i = 0; i < v.length; i++) if (String(v[i][COL_ID - 1]) === id) return { indicador: v[i][2], tipo: v[i][3], descripcion: String(v[i][5]), responsable: String(v[i][7]) };
  return { indicador: '', tipo: '', descripcion: '', responsable: '' };
}
function values_(sh) { return sh ? sh.getDataRange().getValues() : []; }
function rows_(sh, cols) {
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, cols.length).getValues().filter(function (r) { return r[0] !== ''; }).map(function (r) {
    var o = {}; cols.forEach(function (k, i) { o[k] = r[i] instanceof Date ? iso_(r[i]) : r[i]; }); return o;
  });
}
function findSeg_(id) {
  var sh = ss_().getSheetByName(SH_SEG);
  var vals = sh.getRange(2, 1, Math.max(1, sh.getLastRow() - 1), SEG_COLS.length).getValues();
  for (var i = 0; i < vals.length; i++) if (String(vals[i][0]) === String(id)) {
    var o = {}; SEG_COLS.forEach(function (k, j) { o[k] = vals[i][j] instanceof Date ? iso_(vals[i][j]) : vals[i][j]; });
    return { row: i + 2, rec: o };
  }
  throw new Error('No existe el hallazgo ' + id);
}
function asegurarColumnasSeg_() {
  var sh = ss_().getSheetByName(SH_SEG), c = sh.getRange(1, SEG_COLS.length);
  if (c.getValue() !== SEG_COLS[SEG_COLS.length - 1]) c.setValue(SEG_COLS[SEG_COLS.length - 1]).setFontWeight('bold');
}
function writeSeg_(row, r) {
  ss_().getSheetByName(SH_SEG).getRange(row, 1, 1, SEG_COLS.length).setValues([SEG_COLS.map(function (k) { return r[k]; })]);
}

/* ---------------- Log + respaldo ---------------- */
function log_(who, accion, rec, antes, despues, comentario) {
  var row = [now_(), who.usuario || who.role, nombreRol_(who.role),
    accion, rec.id, antes, despues, comentario || '', JSON.stringify(rec)];
  ss_().getSheetByName(SH_LOG).appendRow(row);
  try {
    var id = PropertiesService.getScriptProperties().getProperty('LOG_BACKUP_ID');
    if (id) SpreadsheetApp.openById(id).getSheetByName(SH_LOG).appendRow(row);
  } catch (e) { console.error('Respaldo del log falló: ' + e); }
}

/* ---------------- Slack ---------------- */
function slack_(text) {
  var p = PropertiesService.getScriptProperties();
  var token = p.getProperty('SLACK_BOT_TOKEN'), hook = p.getProperty('SLACK_WEBHOOK_URL'), to = p.getProperty('SLACK_REBOLD_ID');
  try {
    if (token && to) {
      var res = UrlFetchApp.fetch('https://slack.com/api/chat.postMessage', {
        method: 'post', contentType: 'application/json; charset=utf-8', muteHttpExceptions: true,
        headers: { Authorization: 'Bearer ' + token }, payload: JSON.stringify({ channel: to, text: text, unfurl_links: false })
      });
      return JSON.parse(res.getContentText()).ok === true;
    }
    if (hook) { UrlFetchApp.fetch(hook, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ text: text }), muteHttpExceptions: true }); return true; }
  } catch (e) { console.error('Slack falló: ' + e); }
  return false;
}
function link_(id) {
  var u = PropertiesService.getScriptProperties().getProperty('DASHBOARD_URL');
  return u ? '\n<' + u + '?rec=' + id + '|Abrir en el cuadro de mando>' : '';
}
/**
 * Borra de Seguimiento las filas repetidas de un mismo ID, conservando la primera.
 * Solo borra una repetición si nunca tuvo movimiento (Pendiente, Sin enviar, sin fecha de estado).
 * Si la fila que se conserva tiene criterio, horizonte o delta vacíos, los toma de la repetición antes de borrarla.
 */
function limpiarDuplicadosSeguimiento() {
  var sh = ss_().getSheetByName(SH_SEG), last = sh.getLastRow();
  if (last < 2) return;
  var vals = sh.getRange(2, 1, last - 1, SEG_COLS.length).getValues();
  var ix = {}; SEG_COLS.forEach(function (k, j) { ix[k] = j; });
  var primera = {}, borrar = [], conservadas = [];
  vals.forEach(function (r, i) {
    var id = String(r[0]).trim(); if (!id) return;
    if (primera[id] === undefined) { primera[id] = i; return; }
    var sinMovimiento = String(r[ix.estado]) === 'Pendiente' && String(r[ix.validacion]) === 'Sin enviar' && !r[ix.fecha_estado];
    if (!sinMovimiento) { conservadas.push(id); return; }
    var keep = vals[primera[id]];
    ['criterio', 'horizonte', 'delta'].forEach(function (k) {
      if (keep[ix[k]] === '' || keep[ix[k]] === null) { keep[ix[k]] = r[ix[k]]; sh.getRange(primera[id] + 2, ix[k] + 1).setValue(r[ix[k]]); }
    });
    borrar.push(i + 2);
  });
  borrar.reverse().forEach(function (row) { sh.deleteRow(row); });
  if (borrar.length) log_({ usuario: 'Rebold', role: 'rebold' }, 'Limpieza de duplicados', { id: '—' }, '', borrar.length + ' filas', 'Filas repetidas sin movimiento borradas de Seguimiento');
  Logger.log('Filas repetidas borradas: ' + borrar.length + (conservadas.length ? ' · repetidas CON movimiento, revisar a mano: ' + conservadas.join(', ') : ''));
}
/** Prueba manual: envía un mensaje de prueba a Slack. */
function probarSlack() { Logger.log(slack_('Prueba del cuadro de mando ' + titulo_()) ? 'Slack OK' : 'Slack NO configurado o falló'); }

/* ---------------- Resumen semanal por correo ---------------- */
/**
 * Envía el resumen semanal a RESUMEN_DESTINATARIOS (propiedad del script, correos separados por coma).
 * Lo ejecuta el disparador de los lunes 10:00 (ver instalarResumenSemanal).
 */
function resumenSemanal() { return enviarResumen_(false); }
/** Envía el mismo resumen solo a quien ejecuta la función, para revisarlo antes de activarlo. */
function probarResumen() { return enviarResumen_(true); }
/** Lista los disparadores de ESTA cuenta y quién está ejecutando. Los de otras cuentas no se ven aquí. */
function revisarDisparadores() {
  Logger.log('Cuenta actual: ' + Session.getEffectiveUser().getEmail());
  var t = ScriptApp.getProjectTriggers();
  Logger.log('Disparadores de esta cuenta: ' + t.length);
  t.forEach(function (x) { Logger.log(' - ' + x.getHandlerFunction() + ' · ' + x.getEventType()); });
}
/** Crea (o recrea) el disparador semanal: lunes entre 10:00 y 10:15, hora de Bogotá. */
function instalarResumenSemanal() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'resumenSemanal') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('resumenSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(10).nearMinute(0).inTimezone(TZ).create();
  Logger.log('Disparador creado: resumenSemanal, lunes 10:00 (' + TZ + ').');
}
/** Quita el disparador semanal. */
function desactivarResumenSemanal() {
  var n = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'resumenSemanal') { ScriptApp.deleteTrigger(t); n++; } });
  Logger.log('Disparadores eliminados: ' + n);
}

function enviarResumen_(soloYo) {
  var p = PropertiesService.getScriptProperties();
  var to = soloYo ? Session.getEffectiveUser().getEmail() : String(p.getProperty('RESUMEN_DESTINATARIOS') || '').replace(/\s/g, '');
  if (!to) throw new Error('Falta la propiedad RESUMEN_DESTINATARIOS (correos separados por coma).');
  sync_();
  var d = readAll_(), r = armarResumen_(d);
  var opts = { to: to, subject: r.asunto, htmlBody: r.html, name: 'Rebold · ' + CLIENTE + ' Audit' };
  var reply = p.getProperty('RESUMEN_RESPONDER_A'); if (reply) opts.replyTo = reply;
  var desde = Session.getEffectiveUser().getEmail() || '(cuenta sin correo visible)';
  MailApp.sendEmail(opts);
  if (!soloYo) log_({ usuario: 'Sistema', role: 'rebold' }, 'Resumen semanal enviado', { id: '—' }, 'desde ' + desde, to.split(',').length + ' destinatarios', r.asunto + ' · para: ' + to);
  Logger.log((soloYo ? 'Prueba enviada a ' : 'Resumen enviado a ') + to + ' · desde ' + desde + ' · cupo restante hoy: ' + MailApp.getRemainingDailyQuota());
}

/** Calcula el ORI como el dashboard (promedio simple de criterios, redondeo a 1 decimal). */
function oriResumen_(d, conPendientes) {
  var sc = {}; Object.keys(d.base).forEach(function (k) { sc[k] = Number(d.base[k]); });
  d.recomendaciones.forEach(function (r) {
    if (sc[r.criterio] === undefined || r.estado !== 'Realizado') return;
    var ok = r.validacion === 'Aprobado' && String(r.fecha_validacion) > String(d.fecha_base);
    if (ok || (conPendientes && r.validacion === 'Pendiente validación')) sc[r.criterio] = Math.min(10, sc[r.criterio] + (Number(r.delta) || 0));
  });
  var inds = ['AES', 'CES', 'UXCS', 'AIS'], vals = [];
  inds.forEach(function (i) {
    var v = Object.keys(sc).filter(function (k) { return k.indexOf(i + '-') === 0; }).map(function (k) { return sc[k]; });
    if (v.length) vals.push(Math.round(v.reduce(function (a, b) { return a + b; }, 0) / v.length * 100 + 1e-9) / 10);
  });
  return vals.length ? Math.round(vals.reduce(function (a, b) { return a + b; }, 0) / vals.length * 10 + 1e-9) / 10 : null;
}

function armarResumen_(d) {
  var hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var en7 = Utilities.formatDate(new Date(Date.now() + 7 * 864e5), TZ, 'yyyy-MM-dd');
  var hace7 = Utilities.formatDate(new Date(Date.now() - 7 * 864e5), TZ, "yyyy-MM-dd'T'HH:mm:ss");
  var dias = function (a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(String(a).slice(0, 10) + 'T12:00:00')) / 864e5); };
  var R = d.recomendaciones.filter(function (r) { return r.estado !== 'Descartado' && r.validacion !== 'Cierre ratificado' && r.validacion !== 'Aprobado'; });
  var AG = agencia_();
  var esAg = function (r) { return puedeReportar_('agencia', r.responsable); };
  var esCli = function (r) { return puedeReportar_('cliente', r.responsable); };
  var sinCerrar = function (r) { return ['Realizado', 'No se pudo realizar'].indexOf(r.estado) < 0; };
  var prio = function (a, b) { return (a.prioridad === 'Alta' ? 0 : 1) - (b.prioridad === 'Alta' ? 0 : 1) || String(a.fecha_limite).localeCompare(String(b.fecha_limite)); };

  var agVenc = R.filter(function (r) { return esAg(r) && sinCerrar(r) && r.fecha_limite && r.fecha_limite < hoy; }).sort(prio);
  var agSemana = R.filter(function (r) { return esAg(r) && sinCerrar(r) && r.fecha_limite >= hoy && r.fecha_limite <= en7; }).sort(prio);
  var devueltos = function (f) { return R.filter(function (r) { return f(r) && r.validacion === 'Devuelto'; }).sort(prio); };
  var apoyos = function (f) { return R.filter(function (r) { return f(r) && r.validacion === 'Apoyo en gestión'; }).sort(prio); };
  var notas = function (f) { return R.filter(function (r) { return f(r) && r.nota_rebold && (r.nota_rebold.editado || r.nota_rebold.ts) >= hace7; }).sort(prio); };
  var nuevos = d.recomendaciones.filter(function (r) { return String(r.fecha_alta) >= hace7; }).sort(prio);
  var rValidar = R.filter(function (r) { return r.estado === 'Realizado' && r.validacion === 'Pendiente validación'; })
    .sort(function (a, b) { return String(a.fecha_estado).localeCompare(String(b.fecha_estado)); });
  var rApoyo = R.filter(function (r) { return r.estado !== 'Realizado' && r.validacion === 'Pendiente validación'; })
    .sort(function (a, b) { return String(a.fecha_estado).localeCompare(String(b.fecha_estado)); });
  var cliVenc = R.filter(function (r) { return esCli(r) && sinCerrar(r) && r.fecha_limite && r.fecha_limite < hoy; }).sort(prio);
  var cliSemana = R.filter(function (r) { return esCli(r) && sinCerrar(r) && r.fecha_limite >= hoy && r.fecha_limite <= en7; }).sort(prio);
  var vencidosTot = R.filter(function (r) { return sinCerrar(r) && r.fecha_limite && r.fecha_limite < hoy; }).length;

  var oriHoy = oriResumen_(d, false), oriPot = oriResumen_(d, true), oriBase = oriResumen_({ base: d.base, recomendaciones: [], fecha_base: d.fecha_base }, false);
  var aprob = d.recomendaciones.filter(function (r) { return r.validacion === 'Aprobado'; }).length;
  var url = PropertiesService.getScriptProperties().getProperty('DASHBOARD_URL') || '';
  var fmt = function (n) { return n == null ? '–' : String(n).replace('.', ','); };
  var fd = function (s) { if (!s) return '–'; var p = String(s).slice(0, 10).split('-'); return p[2] + '/' + p[1]; };

  var C = { ink: '#1a1a1a', dim: '#6b6b70', line: '#e6e6ea', accent: '#CD2B54', ok: '#2e9e63', warn: '#c98a0b', bg: '#f6f6f8' };
  var link = function (r) { return url ? '<a href="' + url + '?rec=' + r.id + '" style="color:' + C.accent + ';text-decoration:none;font-weight:600">' + r.id + '</a>' : '<b>' + r.id + '</b>'; };
  var MAX = 12;
  var tabla = function (rows, cols) {
    if (!rows.length) return '<p style="margin:6px 0 14px;color:' + C.dim + ';font-size:13px">Nada pendiente aquí. ✓</p>';
    var h = '<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 4px">';
    rows.slice(0, MAX).forEach(function (r) {
      h += '<tr><td style="padding:7px 8px 7px 0;border-bottom:1px solid ' + C.line + ';vertical-align:top;white-space:nowrap">' + link(r) + '</td>' +
        '<td style="padding:7px 8px;border-bottom:1px solid ' + C.line + ';vertical-align:top;color:' + C.ink + '">' + esc_(corte_(r.titulo, 160)) +
        '<div style="color:' + C.dim + ';font-size:12px;margin-top:2px">' + cols(r) + '</div></td></tr>';
    });
    h += '</table>';
    if (rows.length > MAX) h += '<p style="margin:0 0 14px;font-size:12px;color:' + C.dim + '">y ' + (rows.length - MAX) + ' más en el cuadro de mando.</p>';
    return h;
  };
  var h3 = function (t, n, color) { return '<h3 style="margin:18px 0 2px;font-size:14px;color:' + C.ink + '">' + t + ' <span style="display:inline-block;min-width:20px;padding:0 7px;border-radius:10px;background:' + (color || C.accent) + ';color:#fff;font-size:12px;text-align:center">' + n + '</span></h3>'; };
  var h2 = function (t, s) { return '<h2 style="margin:28px 0 0;padding-top:16px;border-top:2px solid ' + C.ink + ';font-size:17px;text-transform:uppercase;letter-spacing:.03em;color:' + C.ink + '">' + t + '</h2><p style="margin:4px 0 0;color:' + C.dim + ';font-size:13px">' + s + '</p>'; };

  var quien = function (r) { return esCli(r) && !esAg(r) ? CLIENTE : esAg(r) && !esCli(r) ? AG : AG + '/' + CLIENTE; };
  // Bloque de un equipo: vencidos, vencen esta semana, devueltos, apoyos respondidos y comentarios de Rebold.
  var apl = function (f) { return R.filter(function (r) { return f(r) && r.estado === 'Aplazado' && r.validacion === 'Aplazamiento aceptado'; }).sort(prio); };
  var equipo = function (titulo, sub, f, venc, semana) {
    var dv = devueltos(f), ap = apoyos(f), nt = notas(f);
    return h2(titulo, sub) +
      h3('Fecha límite cumplida, sin cerrar', venc.length) +
      tabla(venc, function (r) { return r.indicador + ' · ' + r.prioridad + ' · límite ' + fd(r.fecha_limite) + ' (' + dias(r.fecha_limite, hoy) + ' días) · ' + r.estado; }) +
      h3('Vencen esta semana', semana.length, C.warn) +
      tabla(semana, function (r) { return r.indicador + ' · ' + r.prioridad + ' · límite ' + fd(r.fecha_limite) + ' · ' + r.estado; }) +
      h3('Devueltos por Rebold para completar', dv.length, C.warn) +
      tabla(dv, function (r) { return 'Rebold: ' + esc_(corte_(r.comentario_validacion, 180)); }) +
      h3('Pedidos de apoyo ya respondidos por Rebold', ap.length, C.ok) +
      tabla(ap, function (r) { return 'Respuesta: ' + esc_(corte_(r.comentario_validacion, 180)); }) +
      h3('Comentarios de Rebold sobre ajustes en curso', nt.length, C.ok) +
      tabla(nt, function (r) { return r.estado + ' · Rebold: ' + esc_(corte_(r.nota_rebold.texto, 200)); }) +
      h3('Aplazados', apl(f).length, C.dim) +
      tabla(apl(f), function (r) { return 'Nueva fecha ' + fd(r.fecha_limite) + ' · ' + esc_(corte_(r.comentario_validacion || r.comentario, 180)); });
  };
  var html = '<div style="font-family:Arial,Helvetica,sans-serif;max-width:680px;margin:0 auto;color:' + C.ink + '">' +
    '<div style="background:#000;color:#fff;padding:18px 22px;border-radius:10px 10px 0 0"><div style="font-size:12px;letter-spacing:.12em;color:#E04A70;font-weight:700">' + esc_(CLIENTE.toUpperCase()) + ' · REBOLD AUDIT</div>' +
    '<div style="font-size:20px;font-weight:700;margin-top:4px">Resumen semanal de ajustes</div><div style="font-size:12px;color:#a6a6a8;margin-top:2px">Corte: ' + fd(hoy) + '/' + hoy.slice(0, 4) + '</div></div>' +
    '<div style="background:' + C.bg + ';padding:18px 22px;border-radius:0 0 10px 10px">' +
    '<p style="margin:0 0 14px;font-size:14px;line-height:1.5">Hola equipo, este es el resumen de la semana: lo que falta de cada lado para seguir moviendo el ORI. Si algo necesita apoyo, márquenlo como <b>Necesita apoyo</b> en el cuadro de mando o respondan este correo.</p>' +
    '<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;text-align:center"><tr>' +
    kpi_('ORI validado', fmt(oriHoy), 'base ' + fmt(oriBase), C) + kpi_('Potencial', fmt(oriPot), 'si se aprueba lo pendiente', C) +
    kpi_('Aprobados', aprob, 'de ' + (aprob + R.length) + ' activos', C) + kpi_('Vencidos', vencidosTot, 'sin cerrar', C) +
    '</tr></table>' +

    equipo('Lo que falta de ' + esc_(AG), 'Ajustes en plataformas, campañas y medición.', esAg, agVenc, agSemana) +
    equipo('Lo que falta de ' + CLIENTE, 'Sitio web, contenidos, accesos y desarrollos a cargo del equipo de ' + CLIENTE + '.', esCli, cliVenc, cliSemana) +

    h2('Lo que falta de Rebold', 'Validaciones y respuestas que nos corresponden.') +
    h3('Realizados esperando nuestra validación', rValidar.length) +
    tabla(rValidar, function (r) { return quien(r) + ' reportó ' + fd(r.fecha_estado) + ' · esperando ' + dias(r.fecha_estado, hoy) + ' días · ' + esc_(corte_(r.comentario, 140)); }) +
    h3('Pedidos de apoyo, aplazamientos o cierres sin responder', rApoyo.length) +
    tabla(rApoyo, function (r) { return r.estado + (r.estado === 'Aplazado' && r.fecha_aplazada ? ' al ' + fd(r.fecha_aplazada) : '') + ' · ' + fd(r.fecha_estado) + ' · ' + quien(r) + ': ' + esc_(corte_(r.comentario, 140)); }) +

    h2('Hallazgos nuevos', 'Registrados en la última semana.') +
    h3('Nuevos', nuevos.length, C.dim) +
    tabla(nuevos, function (r) { return r.tipo + ' · ' + r.indicador + ' · límite ' + fd(r.fecha_limite) + ' · ' + esc_(r.responsable); }) +

    (url ? '<p style="margin:24px 0 6px;text-align:center"><a href="' + url + '" style="display:inline-block;background:' + C.accent + ';color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:700;font-size:14px">Abrir el cuadro de mando</a></p>' : '') +
    '<p style="margin:16px 0 0;font-size:11px;color:' + C.dim + ';text-align:center">Resumen automático de los lunes · Rebold · A Post Digital Marketing &amp; Communication Company</p>' +
    '</div></div>';
  var asunto = titulo_() + ' · Resumen semanal ' + fd(hoy) + ' · ORI ' + fmt(oriHoy) + ' · ' + (agVenc.length + cliVenc.length) + ' vencidos · ' + rValidar.length + ' por validar';
  return { asunto: asunto, html: html };
}
function kpi_(l, v, s, C) {
  return '<td style="width:25%;padding:4px"><div style="background:#fff;border:1px solid ' + C.line + ';border-radius:8px;padding:10px 6px">' +
    '<div style="font-size:11px;color:' + C.dim + '">' + l + '</div><div style="font-size:22px;font-weight:700;margin:2px 0">' + v + '</div>' +
    '<div style="font-size:11px;color:' + C.dim + '">' + s + '</div></div></td>';
}
function corte_(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; }
function esc_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/* ---------------- Utilidades ---------------- */
function corta_(t) { t = String(t || ''); return t.length > 220 ? t.slice(0, 217) + '…' : t; }
function now_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss"); }
function iso_(v) {
  if (!v) return '';
  if (v instanceof Date) return Utilities.formatDate(v, TZ, "yyyy-MM-dd'T'HH:mm:ss");
  return String(v);
}
function dateOnly_(v) {
  if (!v) return '';
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return String(v).slice(0, 10);
}
function ym_(v) { return v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM') : String(v).slice(0, 7); }
function hrs_(a, b) {
  var da = new Date(String(a).replace(' ', 'T')), db = new Date(String(b).replace(' ', 'T'));
  return Math.round((db - da) / 36e5 * 10) / 10;
}

