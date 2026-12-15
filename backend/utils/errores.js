const { Prisma } = require("@prisma/client");

function responderErrorPrisma(
  error,
  res,
  mensajePorDefecto = "Ocurrió un error al procesar la solicitud."
) {
  if (error.status) {
    return res.status(error.status).json({ error: error.message });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError || error.code) {
    if (error.code === "P2002") {
      return res.status(409).json({
        error: "Ya existe un registro con esos datos.",
      });
    }
    if (error.code === "P2003") {
      return res.status(409).json({
        error: "El registro está relacionado con otros datos.",
      });
    }
    if (error.code === "P2025") {
      return res.status(404).json({
        error: "Registro no encontrado.",
      });
    }
    if (error.code === "P2034") {
      return res.status(409).json({
        error: "Conflicto de asignación. Intenta nuevamente.",
      });
    }
  }

  console.error(error);
  return res.status(500).json({ error: mensajePorDefecto });
}

module.exports = { responderErrorPrisma };