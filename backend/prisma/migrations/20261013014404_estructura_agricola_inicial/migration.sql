-- CreateTable
CREATE TABLE "Empresa" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "rut" TEXT,
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Empresa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Predio" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "ubicacion" TEXT,
    "empresaId" INTEGER NOT NULL,

    CONSTRAINT "Predio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Huerto" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "predioId" INTEGER NOT NULL,

    CONSTRAINT "Huerto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cuartel" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "superficie" DOUBLE PRECISION,
    "huertoId" INTEGER NOT NULL,

    CONSTRAINT "Cuartel_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Empresa_rut_key" ON "Empresa"("rut");

-- CreateIndex
CREATE UNIQUE INDEX "Predio_empresaId_nombre_key" ON "Predio"("empresaId", "nombre");

-- CreateIndex
CREATE UNIQUE INDEX "Huerto_predioId_nombre_key" ON "Huerto"("predioId", "nombre");

-- CreateIndex
CREATE UNIQUE INDEX "Cuartel_huertoId_nombre_key" ON "Cuartel"("huertoId", "nombre");

-- AddForeignKey
ALTER TABLE "Predio" ADD CONSTRAINT "Predio_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Huerto" ADD CONSTRAINT "Huerto_predioId_fkey" FOREIGN KEY ("predioId") REFERENCES "Predio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cuartel" ADD CONSTRAINT "Cuartel_huertoId_fkey" FOREIGN KEY ("huertoId") REFERENCES "Huerto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
