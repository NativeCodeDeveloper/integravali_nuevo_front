import fs from "fs";

const source = fs.readFileSync("reservas_profesional_33_insert.sql", "utf8");
const insertLine = source
  .split("\n")
  .find((line) => line.startsWith("INSERT INTO `reservaPacientes`"));

const columns = insertLine.slice(0, insertLine.indexOf(" VALUES"));
const valuesBlock = source.slice(source.indexOf("VALUES") + "VALUES".length, source.lastIndexOf(";")).trim();
const rows = [];

let start = -1;
let depth = 0;
let inString = false;

for (let index = 0; index < valuesBlock.length; index += 1) {
  const char = valuesBlock[index];

  if (inString) {
    if (char === "\\") {
      index += 1;
      continue;
    }

    if (char === "'") {
      inString = false;
    }

    continue;
  }

  if (char === "'") {
    inString = true;
    continue;
  }

  if (char === "(") {
    if (depth === 0) {
      start = index;
    }
    depth += 1;
    continue;
  }

  if (char === ")") {
    depth -= 1;
    if (depth === 0 && start >= 0) {
      rows.push(valuesBlock.slice(start, index + 1));
      start = -1;
    }
  }
}

const sql = [
  "-- Reservas para reservaPacientes",
  "-- Un INSERT por reserva para evitar cortes al copiar en phpMyAdmin.",
  "-- id_profesional destino: 33",
  "",
  "START TRANSACTION;",
  "",
  ...rows.map((row) => `${columns} VALUES ${row};`),
  "",
  "COMMIT;",
  "",
].join("\n");

fs.writeFileSync("reservas_profesional_33_insert_por_fila.sql", sql, "utf8");
console.log(`Generadas ${rows.length} consultas INSERT.`);
