const express = require("express");
const { Prisma } = require("@prisma/client");

function crearRutasJornadas(prisma) {
  const router = express.Router();

  function idValido(valor) {
    const n = Number(valor);
    return Number.isInteger(n) && n > 0 ? n : null;
  }

  function fechaValida(valor) {
    if (
      typeof valor !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(valor)
    ) return null;

    const fecha = new Date(`${valor}T00:00:00.000Z`);

    return !Number.isNaN(fecha.getTime()) &&
      fecha.toISOString().slice(0, 10) === valor
      ? fecha : null;
  }

  function errorRespuesta(error, res) {
    console.error(error);

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        return res.status(409).json({
          error: "El registro ya existe."
        });
      }
      if (error.code === "P2003") {
        return res.status(409).json({
          error: "La relación indicada no es válida."
        });
      }
      if (error.code === "P2025") {
        return res.status(404).json({
          error: "Registro no encontrado."
        });
      }
    }

    return res.status(500).json({
      error: "Error interno al procesar la solicitud."
    });
  }

  // Consultar jornadas
  router.get("/", async (req, res) => {
    try {
      const jornadas = await prisma.jornada.findMany({
        include: {
          cuartel: {
            include: {
              huerto: true
            }
          },
          cuadrilla: true,
          asistencias: true,
          producciones: true
        },
        orderBy: [
          { fecha: "desc" },
          { id: "desc" }
        ]
      });

      res.json(jornadas);
    } catch (error) {
      errorRespuesta(error, res);
    }
  });

  // Consultar una jornada
  router.get("/:id", async (req, res) => {
    try {
      const id = idValido(req.params.id);

      if (!id) {
        return res.status(400).json({
          error: "ID inválido."
        });
      }

      const jornada = await prisma.jornada.findUnique({
        where: { id },
        include: {
          cuartel: {
            include: {
              huerto: { include: { predio: true } }
            }
          },
          cuadrilla: {
            include: {
              trabajadores: true,
              colleras: true
            }
          },
          asistencias: {
            include: { trabajador: true }
          },
          producciones: {
            include: { collera: true }
          }
        }
      });

      if (!jornada) {
        return res.status(404).json({
          error: "Jornada no encontrada."
        });
      }

      res.json(jornada);
    } catch (error) {
      errorRespuesta(error, res);
    }
  });

  // Crear jornada
  router.post("/", async (req, res) => {
    try {
      const { fecha, cuartelId, cuadrillaId, observacion } = req.body;

      const fechaObj = fechaValida(fecha);
      const idCuartel = idValido(cuartelId);
      const idCuadrilla = idValido(cuadrillaId);

      if (!fechaObj || !idCuartel || !idCuadrilla) {
        return res.status(400).json({
          error: "Fecha, cuartel y cuadrilla son obligatorios."
        });
      }

      if (
        observacion !== undefined &&
        observacion !== null &&
        typeof observacion !== "string"
      ) {
        return res.status(400).json({
          error: "Observación inválida."
        });
      }

      const [cuartel, cuadrilla] = await Promise.all([
        prisma.cuartel.findUnique({
          where: { id: idCuartel }
        }),
        prisma.cuadrilla.findUnique({
          where: { id: idCuadrilla }
        })
      ]);

      if (!cuartel || !cuadrilla) {
        return res.status(404).json({
          error: "Cuartel o cuadrilla no encontrados."
        });
      }

      if (!cuadrilla.activa) {
        return res.status(409).json({
          error: "La cuadrilla está inactiva."
        });
      }

      // Corrección 3: Evitar jornada duplicada en la misma fecha y cuadrilla
      const duplicada = await prisma.jornada.findFirst({
        where: { fecha: fechaObj, cuadrillaId: idCuadrilla }
      });

      if (duplicada) {
        return res.status(409).json({
          error: "Esta cuadrilla ya tiene una jornada registrada en esa fecha."
        });
      }

      const jornada = await prisma.jornada.create({
        data: {
          fecha: fechaObj,
          cuartelId: idCuartel,
          cuadrillaId: idCuadrilla,
          observacion: observacion?.trim() || null
        }
      });

      res.status(201).json(jornada);
    } catch (error) {
      errorRespuesta(error, res);
    }
  });

  // Registrar o actualizar asistencia
  router.put("/:id/asistencia", async (req, res) => {
    const jornadaId = idValido(req.params.id);
    const trabajadorId = idValido(req.body?.trabajadorId);
    const presente = req.body?.presente;
    const observacion = req.body?.observacion;

    if (!jornadaId || !trabajadorId ||
        typeof presente !== "boolean" ||
        (observacion != null &&
         typeof observacion !== "string")) {
      return res.status(400).json({
        error: "Datos de asistencia inválidos."
      });
    }

    try {
      const resultado = await prisma.$transaction(async (tx) => {
        // Bloquear la jornada durante la operación
        const filas = await tx.$queryRaw`
          SELECT id, estado, "cuadrillaId"
          FROM "Jornada"
          WHERE id = ${jornadaId}
          FOR UPDATE
        `;

        const jornada = filas[0];

        if (!jornada) {
          throw Object.assign(new Error("Jornada no encontrada"), {
            status: 404
          });
        }

        if (jornada.estado !== "ABIERTA") {
          throw Object.assign(new Error("La jornada está cerrada"), {
            status: 409
          });
        }

        const trabajador = await tx.trabajador.findUnique({
          where: { id: trabajadorId }
        });

        if (!trabajador || !trabajador.activo ||
            trabajador.cuadrillaId !== jornada.cuadrillaId) {
          throw Object.assign(
            new Error("Trabajador no activo en esta cuadrilla"),
            { status: 409 }
          );
        }

        // Corrección 2: Impedir marcar ausente si su collera ya registró producción
        if (!presente && trabajador.colleraId) {
          const produccion = await tx.produccion.findUnique({
            where: {
              jornadaId_colleraId: {
                jornadaId,
                colleraId: trabajador.colleraId
              }
            }
          });

          if (produccion) {
            throw Object.assign(
              new Error("No se puede marcar ausente: su collera ya tiene producción registrada"),
              { status: 409 }
            );
          }
        }

        return tx.asistencia.upsert({
          where: {
            jornadaId_trabajadorId: {
              jornadaId,
              trabajadorId
            }
          },
          update: {
            presente,
            observacion: observacion?.trim() || null
          },
          create: {
            jornadaId,
            trabajadorId,
            presente,
            observacion: observacion?.trim() || null
          }
        });
      });

      res.json(resultado);
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({
          error: error.message
        });
      }
      errorRespuesta(error, res);
    }
  });

  // Registrar o actualizar producción
  router.put("/:id/produccion", async (req, res) => {
    const jornadaId = idValido(req.params.id);
    const colleraId = idValido(req.body?.colleraId);
    const kilos = req.body?.kilos;
    const observacion = req.body?.observacion;

    // Hasta 2 decimales, sin valores negativos
    const valor = String(kilos ?? "");
    const kilosValidos =
      /^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(valor);

    if (!jornadaId || !colleraId || !kilosValidos ||
        (observacion != null &&
         typeof observacion !== "string")) {
      return res.status(400).json({
        error: "Producción inválida."
      });
    }

    try {
      const resultado = await prisma.$transaction(async (tx) => {
        const filas = await tx.$queryRaw`
          SELECT id, estado, "cuadrillaId"
          FROM "Jornada"
          WHERE id = ${jornadaId}
          FOR UPDATE
        `;

        const jornada = filas[0];

        if (!jornada) {
          throw Object.assign(new Error("Jornada no encontrada"), {
            status: 404
          });
        }

        if (jornada.estado !== "ABIERTA") {
          throw Object.assign(new Error("La jornada está cerrada"), {
            status: 409
          });
        }

        const collera = await tx.collera.findUnique({
          where: { id: colleraId },
          include: { trabajadores: true }
        });

        if (!collera || !collera.activa ||
            collera.cuadrillaId !== jornada.cuadrillaId) {
          throw Object.assign(
            new Error("Collera no válida para esta jornada"),
            { status: 409 }
          );
        }

        if (collera.trabajadores.length !== 2 ||
            collera.trabajadores.some(t => !t.activo)) {
          throw Object.assign(
            new Error("La collera necesita dos integrantes activos"),
            { status: 409 }
          );
        }

        const asistencias = await tx.asistencia.findMany({
          where: {
            jornadaId,
            trabajadorId: {
              in: collera.trabajadores.map(t => t.id)
            },
            presente: true
          }
        });

        if (asistencias.length !== 2) {
          throw Object.assign(
            new Error("Ambos integrantes deben tener asistencia presente"),
            { status: 409 }
          );
        }

        return tx.produccion.upsert({
          where: {
            jornadaId_colleraId: {
              jornadaId,
              colleraId
            }
          },
          update: {
            kilos: valor,
            observacion: observacion?.trim() || null
          },
          create: {
            jornadaId,
            colleraId,
            kilos: valor,
            observacion: observacion?.trim() || null
          }
        });
      });

      res.json(resultado);
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({
          error: error.message
        });
      }
      errorRespuesta(error, res);
    }
  });

  // Cerrar una jornada
  router.put("/:id/cerrar", async (req, res) => {
    const jornadaId = idValido(req.params.id);

    if (!jornadaId) {
      return res.status(400).json({
        error: "ID de jornada inválido."
      });
    }

    try {
      const resultado = await prisma.$transaction(async (tx) => {
        const filas = await tx.$queryRaw`
          SELECT id, estado, "cuadrillaId"
          FROM "Jornada"
          WHERE id = ${jornadaId}
          FOR UPDATE
        `;

        const jornada = filas[0];

        if (!jornada) {
          throw Object.assign(new Error("Jornada no encontrada"), {
            status: 404
          });
        }

        if (jornada.estado === "CERRADA") {
          throw Object.assign(new Error("Jornada ya cerrada"), {
            status: 409
          });
        }

        const trabajadores = await tx.trabajador.findMany({
          where: {
            cuadrillaId: jornada.cuadrillaId,
            activo: true
          },
          select: { id: true }
        });

        const asistencias = await tx.asistencia.findMany({
          where: { jornadaId },
          select: { trabajadorId: true }
        });

        const registrados = new Set(
          asistencias.map(a => a.trabajadorId)
        );

        if (trabajadores.some(t => !registrados.has(t.id))) {
          throw Object.assign(
            new Error("Faltan asistencias por registrar"),
            { status: 409 }
          );
        }

        // Corrección 4: Exigir al menos una producción antes de cerrar la jornada
        const totalProducciones = await tx.produccion.count({ where: { jornadaId } });
        if (totalProducciones === 0) {
          throw Object.assign(
            new Error("Registra al menos una producción antes de cerrar"),
            { status: 409 }
          );
        }

        return tx.jornada.update({
          where: { id: jornadaId },
          data: {
            estado: "CERRADA",
            cerradaEn: new Date()
          }
        });
      });

      res.json({
        mensaje: "Jornada cerrada correctamente.",
        jornada: resultado
      });
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({
          error: error.message
        });
      }
      errorRespuesta(error, res);
    }
  });

  return router;
}

module.exports = crearRutasJornadas;