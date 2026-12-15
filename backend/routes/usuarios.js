const express = require("express");
const bcrypt = require("bcryptjs");
const { idValido } = require("../utils/validaciones");

const SELECT_USUARIO = {
  id: true,
  nombre: true,
  email: true,
  rol: true,
  activo: true,
};

module.exports = function crearRutasUsuarios(prisma) {
  const router = express.Router();

  // GET /api/usuarios (opcional: ?activo=true|false)
  router.get("/", async (req, res) => {
    try {
      const where = {};
      if (req.query.activo === "true") where.activo = true;
      if (req.query.activo === "false") where.activo = false;

      const usuarios = await prisma.usuario.findMany({
        where,
        select: SELECT_USUARIO,
        orderBy: { id: "asc" },
      });

      res.json(usuarios);
    } catch (error) {
      console.error("Error al listar usuarios:", error);
      res.status(500).json({ error: "Error al listar usuarios" });
    }
  });

  // POST /api/usuarios
  router.post("/", async (req, res) => {
    const { nombre, email, password, rol } = req.body || {};

    if (typeof nombre !== "string" || !nombre.trim()) {
      return res.status(400).json({ error: "El nombre es obligatorio" });
    }
    if (typeof email !== "string" || !email.trim() || !email.includes("@")) {
      return res.status(400).json({ error: "El correo electrónico no es válido" });
    }
    if (typeof password !== "string" || password.length < 8) {
      return res
        .status(400)
        .json({ error: "La contraseña debe tener al menos 8 caracteres" });
    }
    if (typeof rol !== "string" || !rol.trim()) {
      return res.status(400).json({ error: "El rol es obligatorio" });
    }

    try {
      const passwordHash = await bcrypt.hash(password, 10);
      const emailNormalizado = email.trim().toLowerCase();

      const nuevo = await prisma.$transaction(async (tx) => {
        const usuario = await tx.usuario.create({
          data: {
            nombre: nombre.trim(),
            email: emailNormalizado,
            passwordHash,
            rol: rol.trim(),
            activo: true,
          },
          select: SELECT_USUARIO,
        });

        await tx.auditoria.create({
          data: {
            usuarioId: req.usuario.id,
            accion: "CREAR",
            entidad: "Usuario",
            entidadId: usuario.id,
            despues: usuario,
          },
        });

        return usuario;
      });

      res.status(201).json(nuevo);
    } catch (error) {
      if (error.code === "P2002") {
        return res
          .status(409)
          .json({ error: "Ya existe un usuario registrado con ese correo" });
      }
      if (error.name === "PrismaClientValidationError") {
        return res.status(400).json({ error: "El rol indicado no es válido" });
      }
      console.error("Error al crear usuario:", error);
      res.status(500).json({ error: "Error al crear usuario" });
    }
  });

  // PUT /api/usuarios/:id
  router.put("/:id", async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "ID de usuario inválido" });
    }

    const { nombre, email, rol, activo } = req.body || {};
    const data = {};

    if (nombre !== undefined) {
      if (typeof nombre !== "string" || !nombre.trim()) {
        return res.status(400).json({ error: "El nombre no puede estar vacío" });
      }
      data.nombre = nombre.trim();
    }

    if (email !== undefined) {
      if (typeof email !== "string" || !email.trim() || !email.includes("@")) {
        return res.status(400).json({ error: "El correo electrónico no es válido" });
      }
      data.email = email.trim().toLowerCase();
    }

    if (rol !== undefined) {
      if (typeof rol !== "string" || !rol.trim()) {
        return res.status(400).json({ error: "El rol no es válido" });
      }
      if (id === req.usuario?.id && rol.trim() !== "ADMIN") {
        return res
          .status(400)
          .json({ error: "No puedes quitar tu propio rol de administrador" });
      }
      data.rol = rol.trim();
    }

    if (activo !== undefined) {
      if (typeof activo !== "boolean") {
        return res.status(400).json({ error: "El campo activo debe ser booleano" });
      }
      if (id === req.usuario?.id && activo === false) {
        return res
          .status(400)
          .json({ error: "No puedes desactivar tu propio usuario" });
      }
      data.activo = activo;
    }

    if (Object.keys(data).length === 0) {
      return res
        .status(400)
        .json({ error: "No se enviaron campos válidos para actualizar" });
    }

    try {
      const actualizado = await prisma.$transaction(async (tx) => {
        const previo = await tx.usuario.findUnique({
          where: { id },
          select: SELECT_USUARIO,
        });

        if (!previo) {
          throw Object.assign(new Error("Usuario no encontrado"), {
            code: "P2025",
          });
        }

        const usuario = await tx.usuario.update({
          where: { id },
          data,
          select: SELECT_USUARIO,
        });

        await tx.auditoria.create({
          data: {
            usuarioId: req.usuario.id,
            accion: "ACTUALIZAR",
            entidad: "Usuario",
            entidadId: usuario.id,
            antes: previo,
            despues: usuario,
          },
        });

        return usuario;
      });

      res.json(actualizado);
    } catch (error) {
      if (error.code === "P2025") {
        return res.status(404).json({ error: "Usuario no encontrado" });
      }
      if (error.code === "P2002") {
        return res
          .status(409)
          .json({ error: "Ya existe otro usuario con ese correo" });
      }
      if (error.name === "PrismaClientValidationError") {
        return res.status(400).json({ error: "El rol indicado no es válido" });
      }
      console.error("Error al actualizar usuario:", error);
      res.status(500).json({ error: "Error al actualizar usuario" });
    }
  });

  // PUT /api/usuarios/:id/password
  router.put("/:id/password", async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "ID de usuario inválido" });
    }

    const { password } = req.body || {};
    if (typeof password !== "string" || password.length < 8) {
      return res
        .status(400)
        .json({ error: "La contraseña debe tener al menos 8 caracteres" });
    }

    try {
      const passwordHash = await bcrypt.hash(password, 10);

      await prisma.$transaction(async (tx) => {
        await tx.usuario.update({
          where: { id },
          data: { passwordHash },
        });

        await tx.auditoria.create({
          data: {
            usuarioId: req.usuario.id,
            accion: "CAMBIAR_PASSWORD",
            entidad: "Usuario",
            entidadId: id,
            despues: { passwordActualizada: true },
          },
        });
      });

      res.json({ mensaje: "Contraseña actualizada correctamente" });
    } catch (error) {
      if (error.code === "P2025") {
        return res.status(404).json({ error: "Usuario no encontrado" });
      }
      console.error("Error al cambiar contraseña:", error);
      res.status(500).json({ error: "Error al cambiar contraseña" });
    }
  });

  return router;
};