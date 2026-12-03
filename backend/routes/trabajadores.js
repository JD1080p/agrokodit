const express = require("express");

function crearRutasTrabajadores(prisma) {
  const router = express.Router();

  // Listar trabajadores
  router.get("/", async (req, res) => {
    try {
      const trabajadores = await prisma.trabajador.findMany({
        include: {
          cuadrilla: true,
          collera: true
        },
        orderBy: { id: "desc" }
      });

      res.json(trabajadores);
    } catch (error) {
      console.error(error);
      res.status(500).json({
        error: "No se pudieron consultar los trabajadores"
      });
    }
  });

  // Registrar trabajador
  router.post("/", async (req, res) => {
    try {const express = require("express");

function crearRutasTrabajadores(prisma) {
  const router = express.Router();

  // Listar trabajadores
  router.get("/", async (req, res) => {
    try {
      const trabajadores = await prisma.trabajador.findMany({
        include: {
          cuadrilla: true,
          collera: true
        },
        orderBy: { id: "desc" }
      });

      res.json(trabajadores);
    } catch (error) {
      console.error(error);
      res.status(500).json({
        error: "No se pudieron consultar los trabajadores"
      });
    }
  });

  // Registrar trabajador
  router.post("/", async (req, res) => {
    try {
      const { rut, nombres, apellidos, telefono } = req.body;

      if (
        typeof rut !== "string" ||
        !rut.trim() ||
        typeof nombres !== "string" ||
        !nombres.trim() ||
        typeof apellidos !== "string" ||
        !apellidos.trim()
      ) {
        return res.status(400).json({
          error: "RUT, nombres y apellidos son obligatorios"
        });
      }

      const trabajador = await prisma.trabajador.create({
        data: {
          rut: rut.trim(),
          nombres: nombres.trim(),
          apellidos: apellidos.trim(),
          telefono: typeof telefono === "string" && telefono.trim()
            ? telefono.trim()
            : null
        }
      });

      res.status(201).json(trabajador);
    } catch (error) {
      if (error.code === "P2002") {
        return res.status(409).json({
          error: "Ya existe un trabajador con ese RUT"
        });
      }

      console.error(error);
      res.status(500).json({
        error: "No se pudo registrar el trabajador"
      });
    }
  });

  // Actualizar datos básicos
  router.put("/:id", async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          error: "ID inválido"
        });
      }

      const datos = {};
      const { nombres, apellidos, telefono, activo } = req.body;

      for (const [campo, valor] of Object.entries({
        nombres, apellidos
      })) {
        if (valor !== undefined) {
          if (typeof valor !== "string" || !valor.trim()) {
            return res.status(400).json({
              error: `${campo} no puede estar vacío`
            });
          }
          datos[campo] = valor.trim();
        }
      }

      if (telefono !== undefined) {
        if (telefono !== null && typeof telefono !== "string") {
          return res.status(400).json({
            error: "Teléfono inválido"
          });
        }
        datos.telefono = telefono?.trim() || null;
      }

      if (activo !== undefined) {
        if (typeof activo !== "boolean") {
          return res.status(400).json({
            error: "El estado activo debe ser booleano"
          });
        }
        datos.activo = activo;
      }

      if (!Object.keys(datos).length) {
        return res.status(400).json({
          error: "No se enviaron cambios válidos"
        });
      }

      const trabajador = await prisma.trabajador.update({
        where: { id },
        data: datos
      });

      res.json(trabajador);
    } catch (error) {
      if (error.code === "P2025") {
        return res.status(404).json({
          error: "Trabajador no encontrado"
        });
      }

      console.error(error);
      res.status(500).json({
        error: "No se pudo actualizar el trabajador"
      });
    }
  });

  
// Asignar trabajador a cuadrilla
router.put("/:id/cuadrilla", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const cuadrillaId = Number(req.body.cuadrillaId);

    if (
      !Number.isInteger(id) || id <= 0 ||
      !Number.isInteger(cuadrillaId) || cuadrillaId <= 0
    ) {
      return res.status(400).json({
        error: "IDs inválidos"
      });
    }

    const [trabajador, cuadrilla] = await Promise.all([
      prisma.trabajador.findUnique({ where: { id } }),
      prisma.cuadrilla.findUnique({ where: { id: cuadrillaId } })
    ]);

    if (!trabajador || !cuadrilla) {
      return res.status(404).json({
        error: "Trabajador o cuadrilla no encontrado"
      });
    }

    if (!trabajador.activo || !cuadrilla.activa) {
      return res.status(409).json({
        error: "Trabajador o cuadrilla inactiva"
      });
    }

    // Corrección 6: Si ya pertenece a la misma cuadrilla, retorna el objeto sin hacer cambios innecesarios
    if (trabajador.cuadrillaId === cuadrillaId) {
      return res.json(trabajador);
    }

    const actualizado = await prisma.$transaction(async (tx) => {
      // Evita dejar una collera asociada a otra cuadrilla
      const resultado = await tx.trabajador.update({
        where: { id },
        data: {
          cuadrillaId,
          colleraId: null
        }
      });

      // Si dirigía otra cuadrilla, libera esa jefatura
      await tx.cuadrilla.updateMany({
        where: {
          jefeId: id,
          id: { not: cuadrillaId }
        },
        data: { jefeId: null }
      });

      return resultado;
    });

    res.json(actualizado);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "No se pudo asignar la cuadrilla"
    });
  }
});

// Asignar trabajador a collera
router.put("/:id/collera", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const colleraId = Number(req.body.colleraId);

    if (
      !Number.isInteger(id) || id <= 0 ||
      !Number.isInteger(colleraId) || colleraId <= 0
    ) {
      return res.status(400).json({
        error: "IDs inválidos"
      });
    }

    const resultado = await prisma.$transaction(async (tx) => {
      const trabajador = await tx.trabajador.findUnique({
        where: { id }
      });

      const collera = await tx.collera.findUnique({
        where: { id: colleraId },
        include: { trabajadores: true }
      });

      if (!trabajador || !collera) {
        const error = new Error("Registro no encontrado");
        error.status = 404;
        throw error;
      }

      if (!trabajador.activo || !collera.activa) {
        const error = new Error("Trabajador o collera inactiva");
        error.status = 409;
        throw error;
      }

      if (trabajador.cuadrillaId !== collera.cuadrillaId) {
        const error = new Error(
          "El trabajador debe pertenecer a la misma cuadrilla"
        );
        error.status = 409;
        throw error;
      }

      if (
        collera.trabajadores.length >= 2 &&
        trabajador.colleraId !== colleraId
      ) {
        const error = new Error("La collera ya tiene dos integrantes");
        error.status = 409;
        throw error;
      }

      return tx.trabajador.update({
        where: { id },
        data: { colleraId }
      });
    }, {
      isolationLevel: "Serializable"
    });

    res.json(resultado);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        error: error.message
      });
    }

    if (error.code === "P2034") {
      return res.status(409).json({
        error: "Conflicto de asignación. Intenta nuevamente."
      });
    }

    console.error(error);
    res.status(500).json({
      error: "No se pudo asignar la collera"
    });
  }
});


  return router;
}

module.exports = crearRutasTrabajadores;
      const { rut, nombres, apellidos, telefono } = req.body;

      if (
        typeof rut !== "string" ||
        !rut.trim() ||
        typeof nombres !== "string" ||
        !nombres.trim() ||
        typeof apellidos !== "string" ||
        !apellidos.trim()
      ) {
        return res.status(400).json({
          error: "RUT, nombres y apellidos son obligatorios"
        });
      }

      const trabajador = await prisma.trabajador.create({
        data: {
          rut: rut.trim(),
          nombres: nombres.trim(),
          apellidos: apellidos.trim(),
          telefono: typeof telefono === "string" && telefono.trim()
            ? telefono.trim()
            : null
        }
      });

      res.status(201).json(trabajador);
    } catch (error) {
      if (error.code === "P2002") {
        return res.status(409).json({
          error: "Ya existe un trabajador con ese RUT"
        });
      }

      console.error(error);
      res.status(500).json({
        error: "No se pudo registrar el trabajador"
      });
    }
  });

  // Actualizar datos básicos
  router.put("/:id", async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          error: "ID inválido"
        });
      }

      const datos = {};
      const { nombres, apellidos, telefono, activo } = req.body;

      for (const [campo, valor] of Object.entries({
        nombres, apellidos
      })) {
        if (valor !== undefined) {
          if (typeof valor !== "string" || !valor.trim()) {
            return res.status(400).json({
              error: `${campo} no puede estar vacío`
            });
          }
          datos[campo] = valor.trim();
        }
      }

      if (telefono !== undefined) {
        if (telefono !== null && typeof telefono !== "string") {
          return res.status(400).json({
            error: "Teléfono inválido"
          });
        }
        datos.telefono = telefono?.trim() || null;
      }

      if (activo !== undefined) {
        if (typeof activo !== "boolean") {
          return res.status(400).json({
            error: "El estado activo debe ser booleano"
          });
        }
        datos.activo = activo;
      }

      if (!Object.keys(datos).length) {
        return res.status(400).json({
          error: "No se enviaron cambios válidos"
        });
      }

      const trabajador = await prisma.trabajador.update({
        where: { id },
        data: datos
      });

      res.json(trabajador);
    } catch (error) {
      if (error.code === "P2025") {
        return res.status(404).json({
          error: "Trabajador no encontrado"
        });
      }

      console.error(error);
      res.status(500).json({
        error: "No se pudo actualizar el trabajador"
      });
    }
  });

  
// Asignar trabajador a cuadrilla
router.put("/:id/cuadrilla", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const cuadrillaId = Number(req.body.cuadrillaId);

    if (
      !Number.isInteger(id) || id <= 0 ||
      !Number.isInteger(cuadrillaId) || cuadrillaId <= 0
    ) {
      return res.status(400).json({
        error: "IDs inválidos"
      });
    }

    const [trabajador, cuadrilla] = await Promise.all([
      prisma.trabajador.findUnique({ where: { id } }),
      prisma.cuadrilla.findUnique({ where: { id: cuadrillaId } })
    ]);

    if (!trabajador || !cuadrilla) {
      return res.status(404).json({
        error: "Trabajador o cuadrilla no encontrado"
      });
    }

    if (!trabajador.activo || !cuadrilla.activa) {
      return res.status(409).json({
        error: "Trabajador o cuadrilla inactiva"
      });
    }

    const actualizado = await prisma.$transaction(async (tx) => {
      // Evita dejar una collera asociada a otra cuadrilla
      const resultado = await tx.trabajador.update({
        where: { id },
        data: {
          cuadrillaId,
          colleraId: null
        }
      });

      // Si dirigía otra cuadrilla, libera esa jefatura
      await tx.cuadrilla.updateMany({
        where: {
          jefeId: id,
          id: { not: cuadrillaId }
        },
        data: { jefeId: null }
      });

      return resultado;
    });

    res.json(actualizado);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "No se pudo asignar la cuadrilla"
    });
  }
});

// Asignar trabajador a collera
router.put("/:id/collera", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const colleraId = Number(req.body.colleraId);

    if (
      !Number.isInteger(id) || id <= 0 ||
      !Number.isInteger(colleraId) || colleraId <= 0
    ) {
      return res.status(400).json({
        error: "IDs inválidos"
      });
    }

    const resultado = await prisma.$transaction(async (tx) => {
      const trabajador = await tx.trabajador.findUnique({
        where: { id }
      });

      const collera = await tx.collera.findUnique({
        where: { id: colleraId },
        include: { trabajadores: true }
      });

      if (!trabajador || !collera) {
        const error = new Error("Registro no encontrado");
        error.status = 404;
        throw error;
      }

      if (!trabajador.activo || !collera.activa) {
        const error = new Error("Trabajador o collera inactiva");
        error.status = 409;
        throw error;
      }

      if (trabajador.cuadrillaId !== collera.cuadrillaId) {
        const error = new Error(
          "El trabajador debe pertenecer a la misma cuadrilla"
        );
        error.status = 409;
        throw error;
      }

      if (
        collera.trabajadores.length >= 2 &&
        trabajador.colleraId !== colleraId
      ) {
        const error = new Error("La collera ya tiene dos integrantes");
        error.status = 409;
        throw error;
      }

      return tx.trabajador.update({
        where: { id },
        data: { colleraId }
      });
    }, {
      isolationLevel: "Serializable"
    });

    res.json(resultado);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        error: error.message
      });
    }

    if (error.code === "P2034") {
      return res.status(409).json({
        error: "Conflicto de asignación. Intenta nuevamente."
      });
    }

    console.error(error);
    res.status(500).json({
      error: "No se pudo asignar la collera"
    });
  }
});


  return router;
}

module.exports = crearRutasTrabajadores;