const express = require("express");
const { Prisma } = require("@prisma/client");

function crearRutasAgricolas(prisma) {
  const router = express.Router();

  const modelos = {
    empresas: {
      delegate: "empresa",
      campos: ["nombre", "rut"]
    },
    predios: {
      delegate: "predio",
      campos: ["nombre", "ubicacion", "empresaId"]
    },
    huertos: {
      delegate: "huerto",
      campos: ["nombre", "predioId"]
    },
    cuarteles: {
      delegate: "cuartel",
      campos: ["nombre", "superficie", "huertoId"]
    }
  };

  function manejarError(error, res) {
    console.error(error);

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        return res.status(409).json({
          error: "Ya existe un registro con esos datos."
        });
      }

      if (error.code === "P2003") {
        return res.status(409).json({
          error: "El registro está relacionado con otros datos."
        });
      }

      if (error.code === "P2025") {
        return res.status(404).json({
          error: "Registro no encontrado."
        });
      }
    }

    return res.status(500).json({
      error: "Ocurrió un error al procesar la solicitud."
    });
  }

  router.put("/:tipo/:id", async (req, res, next) => {
    try {
      const config = Object.hasOwn(modelos, req.params.tipo)
        ? modelos[req.params.tipo]
        : null;

      if (!config) return next();

      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "ID inválido." });
      }

      const body = req.body || {};
      const datos = {};

      for (const campo of config.campos) {
        if (Object.prototype.hasOwnProperty.call(body, campo)) {
          datos[campo] = body[campo];
        }
      }

      if (Object.keys(datos).length === 0) {
        return res.status(400).json({
          error: "No se enviaron campos para actualizar."
        });
      }

      if ("nombre" in datos) {
        if (
          typeof datos.nombre !== "string" ||
          !datos.nombre.trim()
        ) {
          return res.status(400).json({
            error: "El nombre no puede estar vacío."
          });
        }
        datos.nombre = datos.nombre.trim();
      }

      for (const campo of ["empresaId", "predioId", "huertoId"]) {
        if (campo in datos) {
          const valor = Number(datos[campo]);

          if (!Number.isInteger(valor) || valor <= 0) {
            return res.status(400).json({
              error: `${campo} debe ser un ID válido.`
            });
          }

          datos[campo] = valor;
        }
      }

      if ("superficie" in datos) {
        if (datos.superficie === "" || datos.superficie === null) {
          datos.superficie = null;
        } else {
          const valor = Number(datos.superficie);

          if (!Number.isFinite(valor) || valor <= 0) {
            return res.status(400).json({
              error: "La superficie debe ser positiva."
            });
          }

          datos.superficie = valor;
        }
      }

      const actualizado = await prisma[config.delegate].update({
        where: { id },
        data: datos
      });

      return res.json(actualizado);
    } catch (error) {
      return manejarError(error, res);
    }
  });

  router.delete("/:tipo/:id", async (req, res, next) => {
    try {
      const config = Object.hasOwn(modelos, req.params.tipo)
        ? modelos[req.params.tipo]
        : null;

      if (!config) return next();

      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "ID inválido." });
      }

      await prisma[config.delegate].delete({
        where: { id }
      });

      return res.json({
        mensaje: "Registro eliminado correctamente."
      });
    } catch (error) {
      return manejarError(error, res);
    }
  });

  return router;
}

module.exports = crearRutasAgricolas;