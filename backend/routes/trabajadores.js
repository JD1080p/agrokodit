const express = require("express");
const { idValido, rutValido } = require("../utils/validaciones");

function crearRutasTrabajadores(prisma) {
  const router = express.Router();

  const falla = (status, message) =>
    Object.assign(new Error(message), { status });

  function responder(error, res, mensaje) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    if (error.code === "P2002") {
      return res.status(409).json({ error: "Ya existe un trabajador con ese RUT" });
    }
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Trabajador no encontrado" });
    }
    if (error.code === "P2034") {
      return res.status(409).json({ error: "Conflicto de asignación. Intenta nuevamente." });
    }
    console.error(error);
    return res.status(500).json({ error: mensaje });
  }

  // Listar trabajadores
  router.get("/", async (req, res) => {
    try {
      const trabajadores = await prisma.trabajador.findMany({
        include: { cuadrilla: true, collera: true },
        orderBy: { id: "desc" }
      });
      res.json(trabajadores);
    } catch (error) {
      responder(error, res, "No se pudieron consultar los trabajadores");
    }
  });

  // Registrar trabajador
  router.post("/", async (req, res) => {
    try {
      const { rut, nombres, apellidos, telefono } = req.body || {};
      if (
        typeof rut !== "string" || !rut.trim() ||
        typeof nombres !== "string" || !nombres.trim() ||
        typeof apellidos !== "string" || !apellidos.trim()
      ) {
        return res.status(400).json({ error: "RUT, nombres y apellidos son obligatorios" });
      }
      if (process.env.VALIDAR_RUT === "true" && !rutValido(rut)) {
        return res.status(400).json({ error: "El RUT ingresado no es válido" });
      }
      const trabajador = await prisma.trabajador.create({
        data: {
          rut: rut.trim(),
          nombres: nombres.trim(),
          apellidos: apellidos.trim(),
          telefono: typeof telefono === "string" && telefono.trim() ? telefono.trim() : null
        }
      });
      res.status(201).json(trabajador);
    } catch (error) {
      responder(error, res, "No se pudo registrar el trabajador");
    }
  });

  // Actualizar datos básicos (si se desactiva, libera collera y jefatura)
  router.put("/:id", async (req, res) => {
    try {
      const id = idValido(req.params.id);
      if (!id) return res.status(400).json({ error: "ID inválido" });

      const datos = {};
      const { nombres, apellidos, telefono, activo } = req.body || {};

      for (const [campo, valor] of Object.entries({ nombres, apellidos })) {
        if (valor !== undefined) {
          if (typeof valor !== "string" || !valor.trim()) {
            return res.status(400).json({ error: `${campo} no puede estar vacío` });
          }
          datos[campo] = valor.trim();
        }
      }
      if (telefono !== undefined) {
        if (telefono !== null && typeof telefono !== "string") {
          return res.status(400).json({ error: "Teléfono inválido" });
        }
        datos.telefono = telefono?.trim() || null;
      }
      if (activo !== undefined) {
        if (typeof activo !== "boolean") {
          return res.status(400).json({ error: "El estado activo debe ser booleano" });
        }
        datos.activo = activo;
      }
      if (!Object.keys(datos).length) {
        return res.status(400).json({ error: "No se enviaron cambios válidos" });
      }

      const trabajador = await prisma.$transaction(async (tx) => {
        if (datos.activo === false) {
          datos.colleraId = null;
          await tx.cuadrilla.updateMany({ where: { jefeId: id }, data: { jefeId: null } });
        }
        return tx.trabajador.update({ where: { id }, data: datos });
      });

      res.json(trabajador);
    } catch (error) {
      responder(error, res, "No se pudo actualizar el trabajador");
    }
  });

  // Asignar trabajador a cuadrilla
  router.put("/:id/cuadrilla", async (req, res) => {
    try {
      const id = idValido(req.params.id);
      const cuadrillaId = idValido(req.body?.cuadrillaId);
      if (!id || !cuadrillaId) return res.status(400).json({ error: "IDs inválidos" });

      const [trabajador, cuadrilla] = await Promise.all([
        prisma.trabajador.findUnique({ where: { id } }),
        prisma.cuadrilla.findUnique({ where: { id: cuadrillaId } })
      ]);
      if (!trabajador || !cuadrilla) {
        return res.status(404).json({ error: "Trabajador o cuadrilla no encontrado" });
      }
      if (!trabajador.activo || !cuadrilla.activa) {
        return res.status(409).json({ error: "Trabajador o cuadrilla inactiva" });
      }

      // Corrección 6: misma cuadrilla -> no se toca la collera
      if (trabajador.cuadrillaId === cuadrillaId) return res.json(trabajador);

      const actualizado = await prisma.$transaction(async (tx) => {
        const resultado = await tx.trabajador.update({
          where: { id },
          data: { cuadrillaId, colleraId: null }
        });
        await tx.cuadrilla.updateMany({
          where: { jefeId: id, id: { not: cuadrillaId } },
          data: { jefeId: null }
        });
        return resultado;
      });
      res.json(actualizado);
    } catch (error) {
      responder(error, res, "No se pudo asignar la cuadrilla");
    }
  });

  // Asignar a collera, o quitar de su collera con { colleraId: null }
  router.put("/:id/collera", async (req, res) => {
    try {
      const id = idValido(req.params.id);
      const quitar = req.body?.colleraId === null;
      const colleraId = quitar ? null : idValido(req.body?.colleraId);
      if (!id || (!quitar && !colleraId)) {
        return res.status(400).json({ error: "IDs inválidos" });
      }

      const resultado = await prisma.$transaction(async (tx) => {
        const trabajador = await tx.trabajador.findUnique({ where: { id } });
        if (!trabajador) throw falla(404, "Registro no encontrado");

        if (quitar) {
          return tx.trabajador.update({ where: { id }, data: { colleraId: null } });
        }

        const collera = await tx.collera.findUnique({
          where: { id: colleraId },
          include: { trabajadores: true }
        });
        if (!collera) throw falla(404, "Registro no encontrado");
        if (!trabajador.activo || !collera.activa) {
          throw falla(409, "Trabajador o collera inactiva");
        }
        if (trabajador.cuadrillaId !== collera.cuadrillaId) {
          throw falla(409, "El trabajador debe pertenecer a la misma cuadrilla");
        }
        if (collera.trabajadores.length >= 2 && trabajador.colleraId !== colleraId) {
          throw falla(409, "La collera ya tiene dos integrantes");
        }
        return tx.trabajador.update({ where: { id }, data: { colleraId } });
      }, { isolationLevel: "Serializable" });

      res.json(resultado);
    } catch (error) {
      responder(error, res, "No se pudo asignar la collera");
    }
  });

  return router;
}

module.exports = crearRutasTrabajadores;