require("dotenv").config();

if (!process.env.JWT_SECRET) {
  console.error("Falta JWT_SECRET en el archivo .env");
  process.exit(1);
}

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { PrismaClient } = require("@prisma/client");

const crearRutasAuth = require("./routes/auth");
const crearRutasAgricolas = require("./routes/agricola");
const crearRutasTrabajadores = require("./routes/trabajadores");
const crearRutasCuadrillas = require("./routes/cuadrillas");
const crearRutasColleras = require("./routes/colleras");
const crearRutasJornadas = require("./routes/jornadas");
const crearRutasReportes = require("./routes/reportes");
const crearRutasAuditoria = require("./routes/auditoria");
const crearRutasUsuarios = require("./routes/usuarios");

const {
  autenticar,
  crearVerificadorUsuario,
} = require("./middleware/auth");

const { verificarPermisos } = require("./middleware/permisos");

const app = express();
app.set("trust proxy", 1);

const prisma = new PrismaClient();

app.use(helmet());

const origenesPermitidos = (process.env.CORS_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);
app.use(cors({ origin: origenesPermitidos }));

app.use(express.json({ limit: "100kb" }));

const limitarLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    error: "Demasiados intentos. Intenta nuevamente en unos minutos.",
  },
});

// ==========================================
// RUTAS PÚBLICAS
// ==========================================
app.get("/api/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ backend: "Funcionando", database: "Conectada" });
  } catch (error) {
    console.error("Error de conexión:", error.message);
    res.status(503).json({ backend: "Funcionando", database: "Sin conexión" });
  }
});

app.use("/api/auth/login", limitarLogin);
app.use("/api/auth", crearRutasAuth(prisma));

// ==========================================
// DESDE AQUÍ TODO REQUIERE SESIÓN Y PERMISOS
// ==========================================
app.use(
  "/api",
  autenticar,
  crearVerificadorUsuario(prisma),
  verificarPermisos
);

app.use("/api/jornadas", crearRutasJornadas(prisma));
app.use("/api/trabajadores", crearRutasTrabajadores(prisma));
app.use("/api/cuadrillas", crearRutasCuadrillas(prisma));
app.use("/api/colleras", crearRutasColleras(prisma));
app.use("/api/reportes", crearRutasReportes(prisma));
app.use("/api/auditoria", crearRutasAuditoria(prisma));
app.use("/api/usuarios", crearRutasUsuarios(prisma));
app.use("/api", crearRutasAgricolas(prisma));

// ==========================================
// RUTAS NO ENCONTRADAS Y ERRORES
// ==========================================
app.use("/api", (req, res) => {
  res.status(404).json({ error: "Ruta no encontrada." });
});

app.use((err, req, res, next) => {
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Solicitud demasiado grande." });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "JSON inválido." });
  }
  console.error(err);
  res.status(500).json({ error: "Error interno del servidor." });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`AgroKODIT API: http://localhost:${PORT}`);
});
```[cite: 1]