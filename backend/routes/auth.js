const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const {
  autenticar,
  crearVerificadorUsuario
} = require("../middleware/auth");

const HASH_FICTICIO =
  "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

function crearRutasAuth(prisma) {
  const router = express.Router();

  // Iniciar sesión
  router.post("/login", async (req, res) => {
    try {
      const { email, password } = req.body || {};

      if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        !email.trim() ||
        !password
      ) {
        return res.status(400).json({
          error: "Correo y contraseña obligatorios."
        });
      }

      const usuario = await prisma.usuario.findUnique({
        where: {
          email: email.trim().toLowerCase()
        }
      });

      const coincide = await bcrypt.compare(
        password,
        usuario ? usuario.passwordHash : HASH_FICTICIO
      );

      if (!usuario || !usuario.activo || !coincide) {
        return res.status(401).json({
          error: "Credenciales incorrectas."
        });
      }

      const token = jwt.sign(
        {},
        process.env.JWT_SECRET,
        {
          subject: String(usuario.id),
          expiresIn: process.env.JWT_EXPIRES_IN || "2h",
          algorithm: "HS256"
        }
      );

      return res.json({
        token,
        usuario: {
          id: usuario.id,
          nombre: usuario.nombre,
          email: usuario.email,
          rol: usuario.rol
        }
      });
    } catch (error) {
      console.error(error);
      return res.status(500).json({
        error: "No se pudo iniciar sesión."
      });
    }
  });

  // Consultar sesión actual
  router.get(
    "/me",
    autenticar,
    crearVerificadorUsuario(prisma),
    (req, res) => {
      res.json(req.usuario);
    }
  );

  return router;
}

module.exports = crearRutasAuth;