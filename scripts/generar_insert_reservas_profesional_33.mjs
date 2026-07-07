import fs from "fs";
import path from "path";

const inputFile = "/Users/nicolas/Desktop/reservaPacientes-2.sql";
const outputFile = path.resolve("reservas_profesional_33_insert.sql");
const reportFile = path.resolve("reservas_profesional_33_reporte.json");
const destinoProfesionalId = "33";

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
  if (/^NULL$/i.test(value)) return null;
  if (value.startsWith("'") && value.endsWith("'")) return unescapeSqlString(value.slice(1, -1));
  return value;
}

function parseTuples(valuesBlock) {
  const rows = [];
  let index = 0;

  while (index < valuesBlock.length) {
    while (index < valuesBlock.length && /[\s,;]/.test(valuesBlock[index])) index += 1;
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
          if (index < valuesBlock.length) current += valuesBlock[index];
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

function parseReservaRows(file) {
  const sql = fs.readFileSync(file, "utf8");
  const rows = [];
  const insertRegex = /INSERT\s+INTO\s+`reservaPacientes`\s*\(([^)]*)\)\s*VALUES\s*([\s\S]*?);/gi;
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

function duplicateKey(row) {
  return [
    normalizeRut(row.rut),
    row.fechaInicio ?? "",
    row.horaInicio ?? "",
    row.fechaFinalizacion ?? "",
    row.horaFinalizacion ?? "",
  ].join("|");
}

function score(row) {
  const estado = String(row.estadoReserva ?? "").trim().toLowerCase();
  if (estado === "finalizado") return 5;
  if (estado === "asiste") return 4;
  if (estado === "reservada") return 3;
  if (estado === "no asiste") return 2;
  if (estado === "pendiente pago") return 1;
  return 0;
}

function sqlValue(value) {
  if (value === null || value === undefined) return "NULL";
  return `'${String(value).replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

const outputColumns = [
  "nombrePaciente",
  "apellidoPaciente",
  "rut",
  "telefono",
  "email",
  "fechaInicio",
  "horaInicio",
  "fechaFinalizacion",
  "horaFinalizacion",
  "monto_reserva",
  "motivo_reserva",
  "estadoReserva",
  "estadoPeticion",
  "preference_id",
  "recordatorio12h",
  "recordatorio6h",
  "id_profesional",
  "wspRecordatorio12h",
  "wspRecordatorio6h",
  "wspRecordatorio1h",
];

const sourceRows = parseReservaRows(inputFile);
const chosenByKey = new Map();
const duplicates = [];

for (const row of sourceRows) {
  const key = duplicateKey(row);
  const preparedRow = {
    ...row,
    monto_reserva: null,
    motivo_reserva: null,
    id_profesional: destinoProfesionalId,
  };

  if (!chosenByKey.has(key)) {
    chosenByKey.set(key, preparedRow);
    continue;
  }

  const current = chosenByKey.get(key);
  if (score(preparedRow) > score(current)) {
    chosenByKey.set(key, preparedRow);
    duplicates.push({ omitted: current, kept: preparedRow, key });
  } else {
    duplicates.push({ omitted: preparedRow, kept: current, key });
  }
}

const keptRows = [...chosenByKey.values()].sort((a, b) => {
  const dateCompare = String(a.fechaInicio ?? "").localeCompare(String(b.fechaInicio ?? ""));
  if (dateCompare !== 0) return dateCompare;
  return String(a.horaInicio ?? "").localeCompare(String(b.horaInicio ?? ""));
});

const valuesSql = keptRows
  .map((row) => `(${outputColumns.map((column) => sqlValue(row[column])).join(", ")})`)
  .join(",\n");

const outputSql = `-- Reservas para reservaPacientes
-- Origen: ${inputFile}
-- Total origen: ${sourceRows.length}
-- Insertadas: ${keptRows.length}
-- Duplicadas omitidas: ${duplicates.length}
-- id_profesional destino: ${destinoProfesionalId}
-- Duplicado definido por rut + fechaInicio + horaInicio + fechaFinalizacion + horaFinalizacion.

START TRANSACTION;

INSERT INTO \`reservaPacientes\` (${outputColumns.map((column) => `\`${column}\``).join(", ")}) VALUES
${valuesSql};

COMMIT;
`;

fs.writeFileSync(outputFile, outputSql, "utf8");
fs.writeFileSync(
  reportFile,
  JSON.stringify(
    {
      totalSourceRows: sourceRows.length,
      insertedRows: keptRows.length,
      duplicateRows: duplicates.length,
      destinationProfessionalId: destinoProfesionalId,
      duplicates: duplicates.map(({ omitted, kept, key }) => ({
        key,
        omittedId: omitted.id_reserva,
        omittedRut: omitted.rut,
        omittedDate: omitted.fechaInicio,
        omittedTime: omitted.horaInicio,
        omittedState: omitted.estadoReserva,
        keptId: kept.id_reserva,
        keptRut: kept.rut,
        keptDate: kept.fechaInicio,
        keptTime: kept.horaInicio,
        keptState: kept.estadoReserva,
      })),
    },
    null,
    2,
  ),
  "utf8",
);

console.log(`Total origen: ${sourceRows.length}`);
console.log(`Reservas para insertar: ${keptRows.length}`);
console.log(`Duplicadas omitidas: ${duplicates.length}`);
console.log(`SQL generado: ${outputFile}`);
console.log(`Reporte generado: ${reportFile}`);
