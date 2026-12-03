const jwt = require("jsonwebtoken");

function autenticar(req, res, next) {
  const encabezado = req.headers.authorization || "";
  const partes = encabezado.split(" ");

  if (
    partes.length !== 2 ||
    partes[0] !== "Bearer" ||
    !partes[1]
  ) {
    return res.status(401).json({
      error: "Debes iniciar sesión."
    });
  }

  try {
    const payload = jwt.verify(
      partes[1],
      process.env.JWT_SECRET,
      { algorithms: ["HS256"] }
    );

    if (!payload.sub || !Number.isInteger(Number(payload.sub))) {
      return res.status(401).json({
        error: "Token inválido."
      });
    }

    req.usuarioId = Number(payload.sub);
    next();
  } catch (error) {
    return res.status(401).json({
      error: "Sesión inválida o expirada."
    });
  }
}

function crearVerificadorUsuario(prisma) {
  return async (req, res, next) => {
    try {
      const usuario = await prisma.usuario.findUnique({
        where: { id: req.usuarioId },
        select: {
          id: true,
          nombre: true,
          email: true,
          rol: true,
          activo: true
        }
      });

      if (!usuario || !usuario.activo) {
        return res.status(401).json({
          error: "Usuario no autorizado."
        });
      }

      req.usuario = usuario;
      next();
    } catch (error) {
      console.error(error);
      res.status(500).json({
        error: "No se pudo verificar el usuario."
      });
    }
  };
}

module.exports = {
  autenticar,
  crearVerificadorUsuario
};