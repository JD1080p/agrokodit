require("dotenv").config();

const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

async function main() {
  const [nombre, email, rol] = process.argv.slice(2);

  const rolesPermitidos = [
    "SUPERVISOR",
    "OPERADOR",
    "CONSULTA"
  ];

  const password = process.env.TEST_USER_PASSWORD;

  if (
    !nombre?.trim() ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || "") ||
    !rolesPermitidos.includes(rol) ||
    !password ||
    password.length < 12 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    throw new Error(
      "Uso: node scripts/crearUsuarioPrueba.js " +
      '"Nombre" correo@ejemplo.test ROL. ' +
      "Configura TEST_USER_PASSWORD (mínimo 12 caracteres)."
    );
  }

  const emailNormalizado = email.trim().toLowerCase();

  const existente = await prisma.usuario.findUnique({
    where: { email: emailNormalizado }
  });

  if (existente) {
    throw new Error("Ya existe un usuario con ese correo.");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const usuario = await prisma.usuario.create({
    data: {
      nombre: nombre.trim(),
      email: emailNormalizado,
      passwordHash,
      rol
    },
    select: {
      id: true,
      nombre: true,
      email: true,
      rol: true
    }
  });

  console.log("Usuario de prueba creado:", usuario);
}

main()
  .catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });