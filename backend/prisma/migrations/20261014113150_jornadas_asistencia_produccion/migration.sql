-- CreateEnum
CREATE TYPE "EstadoJornada" AS ENUM ('ABIERTA', 'CERRADA');

-- CreateTable
CREATE TABLE "Jornada" (
    "id" SERIAL NOT NULL,
    "fecha" DATE NOT NULL,
    "estado" "EstadoJornada" NOT NULL DEFAULT 'ABIERTA',
    "observacion" TEXT,
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cerradaEn" TIMESTAMP(3),
    "cuartelId" INTEGER NOT NULL,
    "cuadrillaId" INTEGER NOT NULL,

    CONSTRAINT "Jornada_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Asistencia" (
    "id" SERIAL NOT NULL,
    "presente" BOOLEAN NOT NULL,
    "observacion" TEXT,
    "registradaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "jornadaId" INTEGER NOT NULL,
    "trabajadorId" INTEGER NOT NULL,

    CONSTRAINT "Asistencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Produccion" (
    "id" SERIAL NOT NULL,
    "kilos" DECIMAL(12,2) NOT NULL,
    "observacion" TEXT,
    "registradaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "jornadaId" INTEGER NOT NULL,
    "colleraId" INTEGER NOT NULL,

    CONSTRAINT "Produccion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Jornada_fecha_idx" ON "Jornada"("fecha");

-- CreateIndex
CREATE INDEX "Jornada_cuartelId_fecha_idx" ON "Jornada"("cuartelId", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "Asistencia_jornadaId_trabajadorId_key" ON "Asistencia"("jornadaId", "trabajadorId");

-- CreateIndex
CREATE UNIQUE INDEX "Produccion_jornadaId_colleraId_key" ON "Produccion"("jornadaId", "colleraId");

-- AddForeignKey
ALTER TABLE "Jornada" ADD CONSTRAINT "Jornada_cuartelId_fkey" FOREIGN KEY ("cuartelId") REFERENCES "Cuartel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Jornada" ADD CONSTRAINT "Jornada_cuadrillaId_fkey" FOREIGN KEY ("cuadrillaId") REFERENCES "Cuadrilla"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asistencia" ADD CONSTRAINT "Asistencia_jornadaId_fkey" FOREIGN KEY ("jornadaId") REFERENCES "Jornada"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asistencia" ADD CONSTRAINT "Asistencia_trabajadorId_fkey" FOREIGN KEY ("trabajadorId") REFERENCES "Trabajador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Produccion" ADD CONSTRAINT "Produccion_jornadaId_fkey" FOREIGN KEY ("jornadaId") REFERENCES "Jornada"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Produccion" ADD CONSTRAINT "Produccion_colleraId_fkey" FOREIGN KEY ("colleraId") REFERENCES "Collera"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
