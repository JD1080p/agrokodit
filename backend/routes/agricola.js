const express = require("express");
const { idValido } = require("../utils/validaciones");
const { responderErrorPrisma } = require("../utils/errores");

function crearRutasAgricolas(prisma) {
  const router = express.Router();

  const modelos = {
    empresas: {
      delegate: "empresa",
      campos: ["nombre", "rut"],
    },
    predios: {
      delegate: "predio",
      campos: ["nombre", "ubicacion", "empresaId"],
    },
    huertos: {
      delegate: "huerto",
      campos: ["nombre", "predioId"],
    },
    cuarteles: {
      delegate: "cuartel",
      campos: ["nombre", "superficie", "huertoId"],
    },
  };

  // ==========================================
  // EMPRESAS
  // ==========================================
  router.get("/empresas", async (req, res) => {
    try {
      const empresas = await prisma.empresa.findMany({
        include: { predios: true },
        orderBy: { id: "asc" },
      });
      res.json(empresas);
    } catch (error) {
      responderErrorPrisma(error, res, "No se pudieron consultar las empresas.");
    }
  });

  router.post("/empresas", async (req, res) => {
    try {
      const { nombre, rut } = req.body || {};

      if (typeof nombre !== "string" || !nombre.trim()) {
        return res.status(400).json({ error: "El nombre es obligatorio." });
      }
      if (rut !== undefined && rut !== null && typeof rut !== "string") {
        return res.status(400).json({ error: "El RUT debe ser texto." });
      }

      const empresa = await prisma.empresa.create({
        data: {
          nombre: nombre.trim(),
          rut: rut?.trim() || null,
        },
      });

      res.status(201).json(empresa);
    } catch (error) {
      responderErrorPrisma(error, res, "No se pudo crear la empresa.");
    }
  });

  // ==========================================
  // PREDIOS
  // ==========================================
  router.get("/predios", async (req, res) => {
    try {
      const predios = await prisma.predio.findMany({
        include: { empresa: true, huertos: true },
        orderBy: { id: "asc" },
      });
      res.json(predios);
    } catch (error) {
      responderErrorPrisma(error, res, "Error al consultar predios.");
    }
  });

  router.post("/predios", async (req, res) => {
    try {
      const { nombre, ubicacion, empresaId } = req.body || {};
      const id = idValido(empresaId);

      if (typeof nombre !== "string" || !nombre.trim() || !id) {
        return res.status(400).json({
          error: "Nombre y empresaId válido son obligatorios.",
        });
      }
      if (
        ubicacion !== undefined &&
        ubicacion !== null &&
        typeof ubicacion !== "string"
      ) {
        return res.status(400).json({ error: "La ubicación debe ser texto." });
      }

      const empresa = await prisma.empresa.findUnique({ where: { id } });
      if (!empresa) {
        return res.status(404).json({ error: "La empresa indicada no existe." });
      }

      const predio = await prisma.predio.create({
        data: {
          nombre: nombre.trim(),
          ubicacion: ubicacion?.trim() || null,
          empresaId: id,
        },
      });

      res.status(201).json(predio);
    } catch (error) {
      responderErrorPrisma(error, res, "No se pudo crear el predio.");
    }
  });

  // ==========================================
  // HUERTOS
  // ==========================================
  router.get("/huertos", async (req, res) => {
    try {
      const huertos = await prisma.huerto.findMany({
        include: { predio: true, cuarteles: true },
        orderBy: { id: "asc" },
      });
      res.json(huertos);
    } catch (error) {
      responderErrorPrisma(error, res, "Error al consultar huertos.");
    }
  });

  router.post("/huertos", async (req, res) => {
    try {
      const { nombre, predioId } = req.body || {};
      const id = idValido(predioId);

      if (typeof nombre !== "string" || !nombre.trim() || !id) {
        return res.status(400).json({
          error: "Nombre y predioId válido son obligatorios.",
        });
      }

      const predio = await prisma.predio.findUnique({ where: { id } });
      if (!predio) {
        return res.status(404).json({ error: "El predio indicado no existe." });
      }

      const huerto = await prisma.huerto.create({
        data: {
          nombre: nombre.trim(),
          predioId: id,
        },
      });

      res.status(201).json(huerto);
    } catch (error) {
      responderErrorPrisma(error, res, "No se pudo crear el huerto.");
    }
  });

  // ==========================================
  // CUARTELES
  // ==========================================
  router.get("/cuarteles", async (req, res) => {
    try {
      const cuarteles = await prisma.cuartel.findMany({
        include: { huerto: true },
        orderBy: { id: "asc" },
      });
      res.json(cuarteles);
    } catch (error) {
      responderErrorPrisma(error, res, "Error al consultar cuarteles.");
    }
  });

  router.post("/cuarteles", async (req, res) => {
    try {
      const { nombre, superficie, huertoId } = req.body || {};
      const id = idValido(huertoId);

      const superficieValida =
        superficie === undefined || superficie === null || superficie === ""
          ? null
          : Number(superficie);

      if (
        typeof nombre !== "string" ||
        !nombre.trim() ||
        !id ||
        (superficieValida !== null &&
          (!Number.isFinite(superficieValida) || superficieValida <= 0))
      ) {
        return res.status(400).json({ error: "Datos del cuartel inválidos." });
      }

      const huerto = await prisma.huerto.findUnique({ where: { id } });
      if (!huerto) {
        return res.status(404).json({ error: "El huerto indicado no existe." });
      }

      const cuartel = await prisma.cuartel.create({
        data: {
          nombre: nombre.trim(),
          superficie: superficieValida,
          huertoId: id,
        },
      });

      res.status(201).json(cuartel);
    } catch (error) {
      responderErrorPrisma(error, res, "No se pudo crear el cuartel.");
    }
  });

  // ==========================================
  // ORGANIZACIÓN (árbol completo)
  // ==========================================
  router.get("/organizacion", async (req, res) => {
    try {
      const organizacion = await prisma.empresa.findMany({
        include: {
          predios: {
            include: {
              huertos: {
                include: {
                  cuarteles: { orderBy: { nombre: "asc" } },
                },
                orderBy: { nombre: "asc" },
              },
            },
            orderBy: { nombre: "asc" },
          },
        },
        orderBy: { nombre: "asc" },
      });

      res.json(organizacion);
    } catch (error) {
      responderErrorPrisma(
        error,
        res,
        "No se pudo obtener la organización agrícola."
      );
    }
  });

  // ==========================================
  // ACTUALIZACIÓN Y ELIMINACIÓN GENÉRICA
  // ==========================================
  router.put("/:tipo/:id", async (req, res, next) => {
    try {
      const config = Object.hasOwn(modelos, req.params.tipo)
        ? modelos[req.params.tipo]
        : null;

      if (!config) return next();

      const id = idValido(req.params.id);
      if (!id) {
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
          error: "No se enviaron campos para actualizar.",
        });
      }

      if ("nombre" in datos) {
        if (typeof datos.nombre !== "string" || !datos.nombre.trim()) {
          return res.status(400).json({
            error: "El nombre no puede estar vacío.",
          });
        }
        datos.nombre = datos.nombre.trim();
      }

      for (const campo of ["rut", "ubicacion"]) {
        if (campo in datos) {
          if (datos[campo] !== null && typeof datos[campo] !== "string") {
            return res.status(400).json({
              error: `${campo} debe ser texto.`,
            });
          }
          datos[campo] = datos[campo]?.trim() || null;
        }
      }

      for (const campo of ["empresaId", "predioId", "huertoId"]) {
        if (campo in datos) {
          const valor = idValido(datos[campo]);
          if (!valor) {
            return res.status(400).json({
              error: `${campo} debe ser un ID válido.`,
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
              error: "La superficie debe ser positiva.",
            });
          }
          datos.superficie = valor;
        }
      }

      const actualizado = await prisma[config.delegate].update({
        where: { id },
        data: datos,
      });

      return res.json(actualizado);
    } catch (error) {
      return responderErrorPrisma(error, res);
    }
  });

  router.delete("/:tipo/:id", async (req, res, next) => {
    try {
      const config = Object.hasOwn(modelos, req.params.tipo)
        ? modelos[req.params.tipo]
        : null;

      if (!config) return next();

      const id = idValido(req.params.id);
      if (!id) {
        return res.status(400).json({ error: "ID inválido." });
      }

      await prisma[config.delegate].delete({ where: { id } });

      return res.json({ mensaje: "Registro eliminado correctamente." });
    } catch (error) {
      return responderErrorPrisma(error, res);
    }
  });

  return router;
}

module.exports = crearRutasAgricolas;