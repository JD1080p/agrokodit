
const express = require("express");

function crearRutasColleras(prisma) {
  const router = express.Router();

  router.get("/", async (req, res) => {
    try {
      const colleras = await prisma.collera.findMany({
        include: {
          cuadrilla: true,
          trabajadores: true
        },
        orderBy: { id: "asc" }
      });

      res.json(colleras);
    } catch (error) {
      console.error(error);
      res.status(500).json({
        error: "No se pudieron consultar las colleras"
      });
    }
  });

  router.post("/", async (req, res) => {
    try {
      const { nombre, cuadrillaId } = req.body;
      const id = Number(cuadrillaId);

      if (
        typeof nombre !== "string" ||
        !nombre.trim() ||
        !Number.isInteger(id) ||
        id <= 0
      ) {
        return res.status(400).json({
          error: "Nombre y cuadrillaId son obligatorios"
        });
      }

      const cuadrilla = await prisma.cuadrilla.findUnique({
        where: { id }
      });

      if (!cuadrilla) {
        return res.status(404).json({
          error: "La cuadrilla no existe"
        });
      }

      const collera = await prisma.collera.create({
        data: {
          nombre: nombre.trim(),
          cuadrillaId: id
        }
      });

      res.status(201).json(collera);
    } catch (error) {
      console.error(error);
      res.status(500).json({
        error: "No se pudo crear la collera"
      });
    }
  });

  return router;
}

module.exports = crearRutasColleras;
