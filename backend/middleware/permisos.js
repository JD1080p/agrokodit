const PERMISOS = {
  ADMIN: [
    "AGRICOLA_GESTIONAR",
    "PERSONAL_GESTIONAR",
    "JORNADA_CREAR",
    "JORNADA_REGISTRAR",
    "JORNADA_CERRAR",
    "USUARIOS_GESTIONAR"
  ],

  SUPERVISOR: [
    "PERSONAL_GESTIONAR",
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

  // Usa originalUrl o baseUrl + path para capturar la ruta completa que llega desde Express
  let ruta = (req.originalUrl || (req.baseUrl + req.path))
    .split("?")[0]
    .replace(/\/+$/, "") || "/";

  // Remueve el prefijo /api si viene presente
  if (ruta.startsWith("/api")) {
    ruta = ruta.substring(4) || "/";
  }

  // Las consultas GET y HEAD están disponibles para todos los usuarios autenticados
  if (metodo === "GET" || metodo === "HEAD" || metodo === "OPTIONS") {
    return null;
  }

  // Empresas, predios, huertos y cuarteles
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

  // Trabajadores, cuadrillas y colleras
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

  // Crear jornadas
  if (metodo === "POST" && ruta === "/jornadas") {
    return "JORNADA_CREAR";
  }

  // Registrar asistencia y producción
  if (
    metodo === "PUT" &&
    /^\/jornadas\/\d+\/(?:asistencia|produccion)$/.test(ruta)
  ) {
    return "JORNADA_REGISTRAR";
  }

  // Cerrar jornadas
  if (
    metodo === "PUT" &&
    /^\/jornadas\/\d+\/cerrar$/.test(ruta)
  ) {
    return "JORNADA_CERRAR";
  }

  // Futura administración de usuarios
  if (
    /^\/usuarios(?:\/\d+)?$/.test(ruta) &&
    ["POST", "PUT", "PATCH", "DELETE"].includes(metodo)
  ) {
    return "USUARIOS_GESTIONAR";
  }

  // Bloqueo por defecto para escrituras no clasificadas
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