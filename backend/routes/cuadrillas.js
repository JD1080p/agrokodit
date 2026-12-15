const express = require("express");

function crearRutasCuadrillas(prisma) {
  const router = express.Router();

  // Consultar cuadrillas
  router.get("/", async (req, res) => {
    try {
      const cuadrillas = await prisma.cuadrilla.findMany({
        include: {
          jefe: true,
          trabajadores: true,
          colleras: {
            include: {
              trabajadores: true
            }
          }
        },
        orderBy: { id: "asc" }
      });

      res.json(cuadrillas);
    } catch (error) {
      console.error(error);
      res.status(500).json({
        error: "No se pudieron consultar las cuadrillas"
      });
    }
  });

  // Crear cuadrilla
  router.post("/", async (req, res) => {
    try {
      const { nombre } = req.body || {};

      if (typeof nombre !== "string" || !nombre.trim()) {
        return res.status(400).json({
          error: "El nombre de la cuadrilla es obligatorio"
        });
      }

      const cuadrilla = await prisma.cuadrilla.create({
        data: { nombre: nombre.trim() }
      });

      res.status(201).json(cuadrilla);
    } catch (error) {
      if (error.code === "P2002") {
        return res.status(409).json({
          error: "Ya existe una cuadrilla con ese nombre"
        });
      }
      console.error(error);
      res.status(500).json({
        error: "No se pudo crear la cuadrilla"
      });
    }
  });

  // Actualizar nombre o estado de cuadrilla
  router.put("/:id", async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "ID inválido" });
      }

      const { nombre, activa } = req.body || {};
      const datos = {};

      if (nombre !== undefined) {
        if (typeof nombre !== "string" || !nombre.trim()) {
          return res.status(400).json({ error: "El nombre no puede estar vacío" });
        }
        datos.nombre = nombre.trim();
      }

      if (activa !== undefined) {
        if (typeof activa !== "boolean") {
          return res.status(400).json({ error: "El estado activa debe ser booleano" });
        }
        datos.activa = activa;
      }

      if (!Object.keys(datos).length) {
        return res.status(400).json({ error: "No se enviaron cambios válidos" });
      }

      const actualizada = await prisma.cuadrilla.update({
        where: { id },
        data: datos
      });

      res.json(actualizada);
    } catch (error) {
      if (error.code === "P2025") {
        return res.status(404).json({ error: "Cuadrilla no encontrada" });
      }
      if (error.code === "P2002") {
        return res.status(409).json({ error: "Ya existe una cuadrilla con ese nombre" });
      }
      console.error(error);
      res.status(500).json({ error: "No se pudo actualizar la cuadrilla" });
    }
  });

  // Asignar jefe de cuadrilla
  router.put("/:id/jefe", async (req, res) => {
    try {
      const id = Number(req.params.id);
      const jefeId = Number(req.body?.jefeId);

      if (
        !Number.isInteger(id) || id <= 0 ||
        !Number.isInteger(jefeId) || jefeId <= 0
      ) {
        return res.status(400).json({
          error: "IDs inválidos"
        });
      }

      const [cuadrilla, trabajador] = await Promise.all([
        prisma.cuadrilla.findUnique({ where: { id } }),
        prisma.trabajador.findUnique({ where: { id: jefeId } })
      ]);

      if (!cuadrilla || !trabajador) {
        return res.status(404).json({
          error: "Cuadrilla o trabajador no encontrado"
        });
      }

      if (!cuadrilla.activa) {
        return res.status(409).json({
          error: "La cuadrilla está inactiva"
        });
      }

      if (!trabajador.activo) {
        return res.status(409).json({
          error: "No se puede asignar un trabajador inactivo"
        });
      }

      if (trabajador.cuadrillaId !== id) {
        return res.status(409).json({
          error: "El jefe debe pertenecer a la cuadrilla"
        });
      }

      const actualizada = await prisma.cuadrilla.update({
        where: { id },
        data: { jefeId }
      });

      res.json(actualizada);
    } catch (error) {
      if (error.code === "P2002") {
        return res.status(409).json({
          error: "Este trabajador ya dirige otra cuadrilla"
        });
      }

      console.error(error);
      res.status(500).json({
        error: "No se pudo asignar el jefe"
      });
    }
  });

  return router;
}

module.exports = crearRutasCuadrillas;