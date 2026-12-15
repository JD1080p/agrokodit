const PERMISOS = {
  ADMIN: [
    "AGRICOLA_GESTIONAR",
    "PERSONAL_GESTIONAR",
    "PERSONAL_LEER",
    "JORNADA_CREAR",
    "JORNADA_REGISTRAR",
    "JORNADA_CERRAR",
    "USUARIOS_GESTIONAR",
    "AUDITORIA_LEER"
  ],

  SUPERVISOR: [
    "PERSONAL_GESTIONAR",
    "PERSONAL_LEER",
    "JORNADA_CREAR",
    "JORNADA_REGISTRAR",
    "JORNADA_CERRAR"
  ],

  OPERADOR: [
    "JORNADA_REGISTRAR"
  ],

  CONSULTA: []
};

function permisoRequerido(req) {
  const metodo = req.method;

  let ruta = (req.originalUrl || (req.baseUrl + req.path))
    .split("?")[0]
    .replace(/\/+$/, "") || "/";

  if (ruta.startsWith("/api")) {
    ruta = ruta.substring(4) || "/";
  }

  if (metodo === "OPTIONS") {
    return null;
  }

  if (metodo === "GET" || metodo === "HEAD") {
    if (/^\/(?:trabajadores|cuadrillas|colleras)(?:\/\d+)?$/.test(ruta)) {
      return "PERSONAL_LEER";
    }
    if (/^\/usuarios(?:\/\d+)?$/.test(ruta)) {
      return "USUARIOS_GESTIONAR";
    }
    if (/^\/auditoria$/.test(ruta)) {
      return "AUDITORIA_LEER";
    }
    return null;
  }

  const entidades = [
    "empresas",
    "predios",
    "huertos",
    "cuarteles"
  ].join("|");

  const rutaAgricola = new RegExp(
    `^/(?:${entidades})(?:/\\d+)?$`
  );

  if (
    rutaAgricola.test(ruta) &&
    ["POST", "PUT", "PATCH", "DELETE"].includes(metodo)
  ) {
    return "AGRICOLA_GESTIONAR";
  }

  const personal = [
    /^\/trabajadores(?:\/\d+(?:\/(?:cuadrilla|collera))?)?$/,
    /^\/cuadrillas(?:\/\d+(?:\/jefe)?)?$/,
    /^\/colleras(?:\/\d+)?$/
  ];

  if (
    personal.some(expresion => expresion.test(ruta)) &&
    ["POST", "PUT", "PATCH", "DELETE"].includes(metodo)
  ) {
    return "PERSONAL_GESTIONAR";
  }

  if (metodo === "POST" && ruta === "/jornadas") {
    return "JORNADA_CREAR";
  }

  if (
    metodo === "PUT" &&
    /^\/jornadas\/\d+\/(?:asistencia|produccion)$/.test(ruta)
  ) {
    return "JORNADA_REGISTRAR";
  }

  if (
    metodo === "PUT" &&
    /^\/jornadas\/\d+\/cerrar$/.test(ruta)
  ) {
    return "JORNADA_CERRAR";
  }

  if (
    /^\/usuarios(?:\/\d+(?:\/password)?)?$/.test(ruta) &&
    ["POST", "PUT", "PATCH", "DELETE"].includes(metodo)
  ) {
    return "USUARIOS_GESTIONAR";
  }

  return "NO_DEFINIDO";
}

function verificarPermisos(req, res, next) {
  if (!req.usuario || !req.usuario.rol) {
    return res.status(401).json({
      error: "Usuario no autenticado."
    });
  }

  const permiso = permisoRequerido(req);

  if (permiso === null) {
    return next();
  }

  if (permiso === "NO_DEFINIDO") {
    return res.status(403).json({
      error: "Operación no autorizada por la política de acceso."
    });
  }

  const autorizados = PERMISOS[req.usuario.rol] || [];

  if (!autorizados.includes(permiso)) {
    return res.status(403).json({
      error: "No tienes permisos para realizar esta operación."
    });
  }

  next();
}

module.exports = {
  verificarPermisos,
  permisoRequerido,
  PERMISOS
};