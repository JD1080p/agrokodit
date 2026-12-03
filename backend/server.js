require("dotenv").config();

if (!process.env.JWT_SECRET) {
  console.error("Falta JWT_SECRET en el archivo .env");
  process.exit(1);
}

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { PrismaClient } = require("@prisma/client");

const crearRutasAuth = require("./routes/auth");
const crearRutasAgricolas = require("./routes/agricola");
const crearRutasTrabajadores = require("./routes/trabajadores");
const crearRutasCuadrillas = require("./routes/cuadrillas");
const crearRutasColleras = require("./routes/colleras");
const crearRutasJornadas = require("./routes/jornadas");
const crearRutasReportes = require("./routes/reportes");

const {
  autenticar,
  crearVerificadorUsuario
} = require("./middleware/auth");

const {
  verificarPermisos
} = require("./middleware/permisos");

const app = express();
const prisma = new PrismaClient();

app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN || "http://localhost:5173"
}));
app.use(express.json());

// Responde errores al crear registros (duplicados -> 409)
function responderErrorCreacion(error, res, mensaje) {
  if (error.code === "P2002") {
    return res.status(409).json({
      error: "Ya existe un registro con esos datos."
    });
  }

  console.error(error);

  return res.status(500).json({
    error: mensaje
  });
}

// ==========================================
// RUTAS PÚBLICAS
// ==========================================

// Comprobar backend y base de datos
app.get("/api/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.json({
      proyecto: "AgroKODIT",
      backend: "Funcionando",
      database: "Conectada",
      sprint: 1
    });
  } catch (error) {
    console.error("Error de conexión:", error.message);

    res.status(503).json({
      backend: "Funcionando",
      database: "Sin conexión"
    });
  }
});

// Autenticación (login y /me)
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

// ==========================================
// EMPRESAS
// ==========================================
app.get("/api/empresas", async (req, res) => {
  try {
    const empresas = await prisma.empresa.findMany({
      include: {
        predios: true
      }
    });

    res.json(empresas);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      error: "No se pudieron consultar las empresas"
    });
  }
});

app.post("/api/empresas", async (req, res) => {
  try {
    const { nombre, rut } = req.body;

    if (typeof nombre !== "string" || !nombre.trim()) {
      return res.status(400).json({
        error: "El nombre es obligatorio"
      });
    }

    const empresa = await prisma.empresa.create({
      data: {
        nombre: nombre.trim(),
        rut: typeof rut === "string" && rut.trim()
          ? rut.trim()
          : null
      }
    });

    res.status(201).json(empresa);
  } catch (error) {
    responderErrorCreacion(error, res, "No se pudo crear la empresa");
  }
});

// ==========================================
// PREDIOS
// ==========================================
app.get("/api/predios", async (req, res) => {
  try {
    const predios = await prisma.predio.findMany({
      include: {
        empresa: true,
        huertos: true
      },
      orderBy: { id: "asc" }
    });

    res.json(predios);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Error al consultar predios"
    });
  }
});

app.post("/api/predios", async (req, res) => {
  try {
    const { nombre, ubicacion, empresaId } = req.body;
    const id = Number(empresaId);

    if (
      typeof nombre !== "string" ||
      !nombre.trim() ||
      !Number.isInteger(id) ||
      id <= 0
    ) {
      return res.status(400).json({
        error: "Nombre y empresaId válido son obligatorios"
      });
    }

    const empresa = await prisma.empresa.findUnique({
      where: { id }
    });

    if (!empresa) {
      return res.status(404).json({
        error: "La empresa indicada no existe"
      });
    }

    const predio = await prisma.predio.create({
      data: {
        nombre: nombre.trim(),
        ubicacion: typeof ubicacion === "string" && ubicacion.trim()
          ? ubicacion.trim()
          : null,
        empresaId: id
      }
    });

    res.status(201).json(predio);
  } catch (error) {
    responderErrorCreacion(error, res, "No se pudo crear el predio");
  }
});

// ==========================================
// HUERTOS
// ==========================================
app.get("/api/huertos", async (req, res) => {
  try {
    const huertos = await prisma.huerto.findMany({
      include: {
        predio: true,
        cuarteles: true
      },
      orderBy: { id: "asc" }
    });

    res.json(huertos);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Error al consultar huertos"
    });
  }
});

app.post("/api/huertos", async (req, res) => {
  try {
    const { nombre, predioId } = req.body;
    const id = Number(predioId);

    if (
      typeof nombre !== "string" ||
      !nombre.trim() ||
      !Number.isInteger(id) ||
      id <= 0
    ) {
      return res.status(400).json({
        error: "Nombre y predioId válido son obligatorios"
      });
    }

    const predio = await prisma.predio.findUnique({
      where: { id }
    });

    if (!predio) {
      return res.status(404).json({
        error: "El predio indicado no existe"
      });
    }

    const huerto = await prisma.huerto.create({
      data: {
        nombre: nombre.trim(),
        predioId: id
      }
    });

    res.status(201).json(huerto);
  } catch (error) {
    responderErrorCreacion(error, res, "No se pudo crear el huerto");
  }
});

// ==========================================
// CUARTELES
// ==========================================
app.get("/api/cuarteles", async (req, res) => {
  try {
    const cuarteles = await prisma.cuartel.findMany({
      include: {
        huerto: true
      },
      orderBy: { id: "asc" }
    });

    res.json(cuarteles);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Error al consultar cuarteles"
    });
  }
});

app.post("/api/cuarteles", async (req, res) => {
  try {
    const { nombre, superficie, huertoId } = req.body;
    const id = Number(huertoId);

    const superficieValida =
      superficie === undefined ||
      superficie === null ||
      superficie === ""
        ? null
        : Number(superficie);

    if (
      typeof nombre !== "string" ||
      !nombre.trim() ||
      !Number.isInteger(id) ||
      id <= 0 ||
      (superficieValida !== null &&
        (!Number.isFinite(superficieValida) ||
         superficieValida <= 0))
    ) {
      return res.status(400).json({
        error: "Datos del cuartel inválidos"
      });
    }

    const huerto = await prisma.huerto.findUnique({
      where: { id }
    });

    if (!huerto) {
      return res.status(404).json({
        error: "El huerto indicado no existe"
      });
    }

    const cuartel = await prisma.cuartel.create({
      data: {
        nombre: nombre.trim(),
        superficie: superficieValida,
        huertoId: id
      }
    });

    res.status(201).json(cuartel);
  } catch (error) {
    responderErrorCreacion(error, res, "No se pudo crear el cuartel");
  }
});

// ==========================================
// ORGANIZACIÓN (árbol empresa > predio > huerto > cuartel)
// ==========================================
app.get("/api/organizacion", async (req, res) => {
  try {
    const organizacion = await prisma.empresa.findMany({
      include: {
        predios: {
          include: {
            huertos: {
              include: {
                cuarteles: {
                  orderBy: { nombre: "asc" }
                }
              },
              orderBy: { nombre: "asc" }
            }
          },
          orderBy: { nombre: "asc" }
        }
      },
      orderBy: { nombre: "asc" }
    });

    res.json(organizacion);
  } catch (error) {
    console.error("Error al consultar organización:", error);

    res.status(500).json({
      error: "No se pudo obtener la organización agrícola."
    });
  }
});

// ==========================================
// PERSONAL, JORNADAS Y REPORTES
// ==========================================
app.use("/api/jornadas", crearRutasJornadas(prisma));
app.use("/api/trabajadores", crearRutasTrabajadores(prisma));
app.use("/api/cuadrillas", crearRutasCuadrillas(prisma));
app.use("/api/colleras", crearRutasColleras(prisma));
app.use("/api/reportes", crearRutasReportes(prisma));

// PUT/DELETE de empresas, predios, huertos y cuarteles.
// Va al final porque su ruta /:tipo/:id captura cualquier ruta de
// dos segmentos y podría tapar a los módulos anteriores.
app.use("/api", crearRutasAgricolas(prisma));

// ==========================================
// RUTAS NO ENCONTRADAS Y ERRORES
// ==========================================
app.use("/api", (req, res) => {
  res.status(404).json({
    error: "Ruta no encontrada."
  });
});

app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "JSON inválido."
    });
  }

  console.error(err);

  res.status(500).json({
    error: "Error interno del servidor."
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`AgroKODIT API: http://localhost:${PORT}`);
});