require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const readline = require("readline");

const prisma = new PrismaClient();

function preguntar(texto) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise(resolve => {
    rl.question(texto, respuesta => {
      rl.close();
      resolve(respuesta);
    });
  });
}

async function main() {
  const existentes = await prisma.usuario.count();

  if (existentes > 0) {
    throw new Error(
      "Ya existen usuarios. No se permite crear " +
      "otro administrador con este script inicial."
    );
  }

  const nombre = await preguntar("Nombre del administrador: ");
  const email = await preguntar("Correo de prueba: ");
  const password = process.env.ADMIN_INITIAL_PASSWORD;

  if (!nombre.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      !password ||
      password.length < 12 ||
      Buffer.byteLength(password, "utf8") > 72) {
    throw new Error(
      "Revisa nombre, correo y ADMIN_INITIAL_PASSWORD " +
      "(mínimo 12 caracteres y máximo 72 bytes)."
    );
  }

  const hash = await bcrypt.hash(password, 12);

  const usuario = await prisma.usuario.create({
    data: {
      nombre: nombre.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: hash,
      rol: "ADMIN"
    },
    select: {
      id: true,
      nombre: true,
      email: true,
      rol: true
    }
  });

  console.log("Administrador creado:", usuario.email);
}

main()
  .catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });