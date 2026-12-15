const express = require("express");
const { Prisma } = require("@prisma/client");
const {
  idValido,
  fechaValida,
  kilosValidos
} = require("../utils/validaciones");

const PUBLICO_TRABAJADOR = {
  id: true,
  nombres: true,
  apellidos: true,
  activo: true,
  cuadrillaId: true,
  colleraId: true
};

async function auditar(tx, req, entidad, entidadId, accion, antes, despues) {
  const plano = (x) => (x == null ? undefined : JSON.parse(JSON.stringify(x)));
  await tx.auditoria.create({
    data: {
      entidad,
      entidadId,
      accion,
      antes: plano(antes),
      despues: plano(despues),
      usuarioId: req.usuario.id
    }
  });
}

function crearRutasJornadas(prisma) {
  const router = express.Router();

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
        take: Math.min(Math.max(Number(req.query.limite) || 100, 1), 500),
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
          creadaPor: { select: { nombre: true } },
          cerradaPor: { select: { nombre: true } },
          cuartel: {
            include: {
              huerto: { include: { predio: true } }
            }
          },
          cuadrilla: {
            include: {
              trabajadores: { select: PUBLICO_TRABAJADOR },
              colleras: true
            }
          },
          asistencias: {
            include: {
              trabajador: { select: PUBLICO_TRABAJADOR },
              registradaPor: { select: { nombre: true } }
            }
          },
          producciones: {
            include: {
              collera: true,
              registradaPor: { select: { nombre: true } }
            }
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
          observacion: observacion?.trim() || null,
          creadaPorId: req.usuario.id
        }
      });

      res.status(201).json(jornada);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return res.status(409).json({
          error: "Esta cuadrilla ya tiene una jornada registrada en esa fecha."
        });
      }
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

        const clave = { jornadaId_trabajadorId: { jornadaId, trabajadorId } };
        const previa = await tx.asistencia.findUnique({ where: clave });
        const datosAsis = {
          presente,
          observacion: observacion?.trim() || null,
          registradaPorId: req.usuario.id,
          registradaEn: new Date()
        };
        const guardada = await tx.asistencia.upsert({
          where: clave,
          update: datosAsis,
          create: { jornadaId, trabajadorId, ...datosAsis }
        });
        await auditar(
          tx,
          req,
          "Asistencia",
          guardada.id,
          previa ? "ACTUALIZAR" : "CREAR",
          previa,
          guardada
        );
        return guardada;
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

    const valor = String(kilos ?? "");
    const kilosOk = kilosValidos(valor);

    const perdidasRaw = req.body?.perdidasKilos;
    const perdidas =
      perdidasRaw === undefined || perdidasRaw === null || perdidasRaw === ""
        ? null
        : String(perdidasRaw);
    const calidad =
      typeof req.body?.calidad === "string" && req.body.calidad.trim()
        ? req.body.calidad.trim().slice(0, 40)
        : null;

    if (!jornadaId || !colleraId || !kilosOk ||
        (perdidas !== null && !kilosValidos(perdidas)) ||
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

        const claveKilos = { jornadaId_colleraId: { jornadaId, colleraId } };
        const previa = await tx.produccion.findUnique({ where: claveKilos });
        const datosProd = {
          kilos: valor,
          observacion: observacion?.trim() || null,
          calidad,
          perdidasKilos: perdidas,
          registradaPorId: req.usuario.id,
          registradaEn: new Date()
        };
        const guardada = await tx.produccion.upsert({
          where: claveKilos,
          update: datosProd,
          create: { jornadaId, colleraId, ...datosProd }
        });
        await auditar(
          tx,
          req,
          "Produccion",
          guardada.id,
          previa ? "ACTUALIZAR" : "CREAR",
          previa,
          guardada
        );
        return guardada;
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

        const totalProducciones = await tx.produccion.count({ where: { jornadaId } });
        if (totalProducciones === 0) {
          throw Object.assign(
            new Error("Registra al menos una producción antes de cerrar"),
            { status: 409 }
          );
        }

        const actualizada = await tx.jornada.update({
          where: { id: jornadaId },
          data: {
            estado: "CERRADA",
            cerradaEn: new Date(),
            cerradaPorId: req.usuario.id
          }
        });
        await auditar(tx, req, "Jornada", jornadaId, "CERRAR", null, actualizada);
        return actualizada;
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