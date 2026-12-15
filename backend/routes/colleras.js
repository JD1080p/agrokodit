const express = require("express");

function crearRutasColleras(prisma) {
  const router = express.Router();

  const INCLUIR = { cuadrilla: true, trabajadores: true };

  function idValido(valor) {
    const n = Number(valor);
    return Number.isInteger(n) && n > 0 ? n : null;
  }

  const falla = (status, message) =>
    Object.assign(new Error(message), { status });

  function responder(error, res, mensaje) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    if (error.code === "P2002") {
      return res.status(409).json({ error: "Ya existe una collera con ese nombre" });
    }
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Collera no encontrada" });
    }
    if (error.code === "P2034") {
      return res.status(409).json({ error: "Conflicto de asignación. Intenta nuevamente." });
    }
    console.error(error);
    return res.status(500).json({ error: mensaje });
  }

  // Valida que el valor sea una pareja: arreglo de exactamente 2 ids válidos y distintos.
  function parsearPareja(valor) {
    if (!Array.isArray(valor) || valor.length !== 2) {
      throw falla(400, "Una collera debe tener exactamente 2 trabajadores.");
    }
    const ids = valor.map((v) =>
      typeof v === "number" || typeof v === "string" ? idValido(v) : null
    );
    if (ids.some((id) => id === null)) {
      throw falla(400, "Los identificadores de trabajador no son válidos.");
    }
    if (ids[0] === ids[1]) {
      throw falla(400, "No puedes seleccionar al mismo trabajador dos veces.");
    }
    return ids;
  }

  // Dentro de una transacción: valida la pareja y deja la collera con exactamente esos 2 integrantes.
  async function asignarPareja(tx, colleraId, cuadrillaId, ids) {
    const trabajadores = await tx.trabajador.findMany({
      where: { id: { in: ids } }
    });

    if (trabajadores.length !== 2) {
      throw falla(404, "Alguno de los trabajadores no existe.");
    }

    for (const t of trabajadores) {
      const nombre = `${t.nombres} ${t.apellidos}`;
      if (!t.activo) {
        throw falla(409, `${nombre} está inactivo.`);
      }
      if (t.cuadrillaId !== cuadrillaId) {
        throw falla(409, `${nombre} no pertenece a la cuadrilla de la collera.`);
      }
      if (t.colleraId !== null && t.colleraId !== colleraId) {
        throw falla(409, `${nombre} ya pertenece a otra collera.`);
      }
    }

    // Libera a quienes estaban en la collera y ya no están en la lista.
    await tx.trabajador.updateMany({
      where: { colleraId, id: { notIn: ids } },
      data: { colleraId: null }
    });

    await tx.trabajador.updateMany({
      where: { id: { in: ids } },
      data: { colleraId }
    });
  }

  // No se puede quitar gente de una collera con producción en una jornada abierta.
  async function exigirSinProduccionAbierta(tx, colleraId) {
    const abiertas = await tx.produccion.count({
      where: { colleraId, jornada: { estado: "ABIERTA" } }
    });
    if (abiertas > 0) {
      throw falla(
        409,
        "La collera tiene producción en una jornada abierta. Cierra la jornada antes de cambiar sus integrantes."
      );
    }
  }

  router.get("/", async (req, res) => {
    try {
      const colleras = await prisma.collera.findMany({
        include: INCLUIR,
        orderBy: { id: "asc" }
      });
      res.json(colleras);
    } catch (error) {
      responder(error, res, "No se pudieron consultar las colleras");
    }
  });

  // Crear collera. Si se envía trabajadorIds debe ser una pareja válida.
  router.post("/", async (req, res) => {
    try {
      const { nombre, cuadrillaId, trabajadorIds } = req.body || {};
      const idCuadrilla = idValido(cuadrillaId);

      if (typeof nombre !== "string" || !nombre.trim() || !idCuadrilla) {
        return res.status(400).json({
          error: "Nombre y cuadrillaId son obligatorios"
        });
      }

      const ids = trabajadorIds === undefined ? null : parsearPareja(trabajadorIds);

      const creada = await prisma.$transaction(
        async (tx) => {
          const cuadrilla = await tx.cuadrilla.findUnique({
            where: { id: idCuadrilla }
          });
          if (!cuadrilla) throw falla(404, "La cuadrilla no existe");
          if (!cuadrilla.activa) throw falla(409, "La cuadrilla está inactiva");

          const collera = await tx.collera.create({
            data: { nombre: nombre.trim(), cuadrillaId: idCuadrilla }
          });

          if (ids) {
            await asignarPareja(tx, collera.id, idCuadrilla, ids);
          }

          return tx.collera.findUnique({
            where: { id: collera.id },
            include: INCLUIR
          });
        },
        { isolationLevel: "Serializable" }
      );

      res.status(201).json(creada);
    } catch (error) {
      responder(error, res, "No se pudo crear la collera");
    }
  });

  // Actualizar nombre, estado o composición.
  //  - trabajadorIds: [a, b]  reemplaza los integrantes (exactamente 2, distintos, activos, misma cuadrilla, sin otra collera)
  //  - vaciar: true           desarma la collera (quita a todos sus integrantes)
  router.put("/:id", async (req, res) => {
    try {
      const id = idValido(req.params.id);
      if (!id) {
        return res.status(400).json({ error: "ID inválido" });
      }

      const { nombre, activa, trabajadorIds, vaciar } = req.body || {};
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

      if (vaciar !== undefined && typeof vaciar !== "boolean") {
        return res.status(400).json({ error: "El campo vaciar debe ser booleano" });
      }

      const desarmar = vaciar === true;
      const ids = trabajadorIds === undefined ? null : parsearPareja(trabajadorIds);

      if (desarmar && ids) {
        return res.status(400).json({
          error: "No se puede desarmar y reasignar integrantes en la misma operación."
        });
      }
      if (datos.activa === false && ids) {
        return res.status(400).json({
          error: "No se puede desactivar una collera y asignarle integrantes a la vez."
        });
      }

      if (!Object.keys(datos).length && !desarmar && !ids) {
        return res.status(400).json({ error: "No se enviaron cambios válidos" });
      }

      const actualizada = await prisma.$transaction(
        async (tx) => {
          const actual = await tx.collera.findUnique({ where: { id } });
          if (!actual) throw falla(404, "Collera no encontrada");

          if (ids) {
            const quedaActiva = datos.activa === undefined ? actual.activa : datos.activa;
            if (!quedaActiva) {
              throw falla(409, "La collera está inactiva. Actívala antes de asignarle integrantes.");
            }
            const integrantes = await tx.trabajador.findMany({
              where: { colleraId: id },
              select: { id: true }
            });
            // Solo se exige jornada cerrada si se QUITA a alguien; completar una collera incompleta es libre.
            if (integrantes.some((t) => !ids.includes(t.id))) {
              await exigirSinProduccionAbierta(tx, id);
            }
            await asignarPareja(tx, id, actual.cuadrillaId, ids);
          }

          if (desarmar) {
            const quedan = await tx.trabajador.count({ where: { colleraId: id } });
            if (quedan > 0) await exigirSinProduccionAbierta(tx, id);
            await tx.trabajador.updateMany({
              where: { colleraId: id },
              data: { colleraId: null }
            });
          }

          if (datos.activa === false) {
            await tx.trabajador.updateMany({
              where: { colleraId: id },
              data: { colleraId: null }
            });
          }

          if (Object.keys(datos).length) {
            await tx.collera.update({ where: { id }, data: datos });
          }

          return tx.collera.findUnique({ where: { id }, include: INCLUIR });
        },
        { isolationLevel: "Serializable" }
      );

      res.json(actualizada);
    } catch (error) {
      responder(error, res, "No se pudo actualizar la collera");
    }
  });

  return router;
}

module.exports = crearRutasColleras;