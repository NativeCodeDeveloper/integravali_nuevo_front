import fs from "fs";
import path from "path";

const inputFiles = [
  "/Users/nicolas/Desktop/Copia de pacienteDatos-2 2.sql",
  "/Users/nicolas/Desktop/Copia de pacienteDatos-2.sql",
  "/Users/nicolas/Desktop/Copia de pacienteDatos-2 6.sql",
  "/Users/nicolas/Desktop/Copia de pacienteDatos-2 5.sql",
  "/Users/nicolas/Desktop/Copia de pacienteDatos-2 4.sql",
  "/Users/nicolas/Desktop/Copia de pacienteDatos-2 3.sql",
  "/Users/nicolas/Desktop/pacienteDatos-2.sql",
];

const outputFile = path.resolve("pacientes_unicos_insert.sql");
const reportFile = path.resolve("pacientes_unicos_reporte.json");

function splitColumns(value) {
  return value.split(",").map((item) => item.trim().replace(/^`|`$/g, ""));
}

function unescapeSqlString(value) {
  return value
    .replace(/\\0/g, "\0")
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\b/g, "\b")
    .replace(/\\Z/g, "\x1a")
    .replace(/\\\\/g, "\\")
    .replace(/\\'/g, "'")
    .replace(/''/g, "'");
}

function parseSqlValue(rawValue) {
  const value = rawValue.trim();

  if (/^NULL$/i.test(value)) {
    return null;
  }

  if (value.startsWith("'") && value.endsWith("'")) {
    return unescapeSqlString(value.slice(1, -1));
  }

  return value;
}

function parseTuples(valuesBlock) {
  const rows = [];
  let index = 0;

  while (index < valuesBlock.length) {
    while (index < valuesBlock.length && /[\s,;]/.test(valuesBlock[index])) {
      index += 1;
    }

    if (valuesBlock[index] !== "(") {
      index += 1;
      continue;
    }

    index += 1;
    const values = [];
    let current = "";
    let inString = false;

    while (index < valuesBlock.length) {
      const char = valuesBlock[index];

      if (inString) {
        current += char;

        if (char === "\\") {
          index += 1;
          if (index < valuesBlock.length) {
            current += valuesBlock[index];
          }
        } else if (char === "'") {
          if (valuesBlock[index + 1] === "'") {
            index += 1;
            current += valuesBlock[index];
          } else {
            inString = false;
          }
        }

        index += 1;
        continue;
      }

      if (char === "'") {
        inString = true;
        current += char;
        index += 1;
        continue;
      }

      if (char === ",") {
        values.push(parseSqlValue(current));
        current = "";
        index += 1;
        continue;
      }

      if (char === ")") {
        values.push(parseSqlValue(current));
        rows.push(values);
        index += 1;
        break;
      }

      current += char;
      index += 1;
    }
  }

  return rows;
}

function parsePacienteRows(file) {
  const sql = fs.readFileSync(file, "utf8");
  const rows = [];
  const insertRegex = /INSERT\s+INTO\s+`pacienteDatos`\s*\(([^)]*)\)\s*VALUES\s*([\s\S]*?);/gi;
  let match;

  while ((match = insertRegex.exec(sql))) {
    const columns = splitColumns(match[1]);
    const tuples = parseTuples(match[2]);

    for (const tuple of tuples) {
      const row = {};
      columns.forEach((column, columnIndex) => {
        row[column] = tuple[columnIndex] ?? null;
      });
      rows.push(row);
    }
  }

  return rows;
}

function normalizeRut(rut) {
  return String(rut ?? "").replace(/[^0-9kK]/g, "").toUpperCase();
}

function sqlValue(value) {
  if (value === null || value === undefined) {
    return "NULL";
  }

  return `'${String(value).replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

const outputColumns = [
  "estado_paciente",
  "nombre",
  "apellido",
  "rut",
  "sexo",
  "nacimiento",
  "prevision_id",
  "telefono",
  "correo",
  "direccion",
  "pais",
  "observacion1",
  "observacion2",
  "observacion3",
  "apoderado",
  "apoderado_rut",
  "medicamentosUsados",
  "habitos",
  "comentariosAdicionales",
];

const seenByRut = new Map();
const keptRows = [];
const duplicateRows = [];
const fileStats = [];

for (const file of inputFiles) {
  const rows = parsePacienteRows(file);
  fileStats.push({ file, rows: rows.length });

  for (const row of rows) {
    const rutKey = normalizeRut(row.rut);

    if (rutKey && seenByRut.has(rutKey)) {
      duplicateRows.push({
        rut: row.rut,
        normalizedRut: rutKey,
        skippedSource: file,
        skippedId: row.id_paciente,
        skippedName: [row.nombre, row.apellido].filter(Boolean).join(" "),
        keptSource: seenByRut.get(rutKey).__source,
        keptId: seenByRut.get(rutKey).id_paciente,
        keptName: [seenByRut.get(rutKey).nombre, seenByRut.get(rutKey).apellido].filter(Boolean).join(" "),
      });
      continue;
    }

    const keptRow = {
      ...row,
      __source: file,
      __normalizedRut: rutKey,
    };

    if (rutKey) {
      seenByRut.set(rutKey, keptRow);
    }

    keptRows.push(keptRow);
  }
}

const valuesSql = keptRows
  .map((row) => `(${outputColumns.map((column) => sqlValue(row[column])).join(", ")})`)
  .join(",\n");

const outputSql = `-- Pacientes unicos para pacienteDatos
-- Generado deduplicando por rut normalizado: sin puntos, guion ni diferencias de mayusculas.
-- Total origen: ${keptRows.length + duplicateRows.length}
-- Insertados: ${keptRows.length}
-- Duplicados omitidos: ${duplicateRows.length}

START TRANSACTION;

INSERT INTO \`pacienteDatos\` (${outputColumns.map((column) => `\`${column}\``).join(", ")}) VALUES
${valuesSql};

COMMIT;
`;

fs.writeFileSync(outputFile, outputSql, "utf8");
fs.writeFileSync(
  reportFile,
  JSON.stringify(
    {
      totalSourceRows: keptRows.length + duplicateRows.length,
      uniqueRows: keptRows.length,
      duplicateRows: duplicateRows.length,
      fileStats,
      duplicates: duplicateRows,
      outputFile,
    },
    null,
    2,
  ),
  "utf8",
);

console.log(`Total origen: ${keptRows.length + duplicateRows.length}`);
console.log(`Unicos para insertar: ${keptRows.length}`);
console.log(`Duplicados omitidos: ${duplicateRows.length}`);
console.log(`SQL generado: ${outputFile}`);
console.log(`Reporte generado: ${reportFile}`);
