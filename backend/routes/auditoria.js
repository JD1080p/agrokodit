const express = require("express");

module.exports = (prisma) => {
  const router = express.Router();

  router.get("/", async (req, res) => {
    const entidadId = Number(req.query.entidadId);
    const where = {
      ...(typeof req.query.entidad === "string" ? { entidad: req.query.entidad } : {}),
      ...(Number.isInteger(entidadId) && entidadId > 0 ? { entidadId } : {})
    };

    try {
      const registros = await prisma.auditoria.findMany({
        where,
        orderBy: { id: "desc" },
        take: 200,
        include: { usuario: { select: { nombre: true, rol: true } } }
      });
      res.json(registros);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "No se pudo consultar la auditoría." });
    }
  });

  return router;
};