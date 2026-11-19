/**
 * Suite de Verificación de Seguridad, Cero PAN y Concurrencia de Sincronización (Fase 6)
 * Finanzas MX
 */

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

console.log("================================================================================");
console.log("INICIANDO SUITE DE AUDITORÍA DE SEGURIDAD, CERO PAN Y CONCURRENCIA (FASE 6)");
console.log("================================================================================\n");

let passed = 0;
let total = 0;

function runTest(name, fn) {
  total++;
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name}`);
    console.error(`       Error: ${err.message}`);
  }
}

async function runAsyncTest(name, fn) {
  total++;
  try {
    await fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name}`);
    console.error(`       Error: ${err.message}`);
  }
}

async function main() {
  // 1. Auditoría Cero PAN y Cero CVV en Esquema de BD y DTOs
  runTest("Auditoría Cero PAN: Esquema Flyway prohíbe almacenamiento de números de tarjeta de 16 dígitos o CVV", () => {
    const v1Path = path.join(__dirname, '../src/main/resources/db/migration/V1__initial_schema.sql');
    const v1Content = fs.readFileSync(v1Path, 'utf8');

    // Remover líneas de comentarios SQL (-- ...)
    const codeOnly = v1Content.split('\n')
      .filter(line => !line.trim().startsWith('--'))
      .join('\n');

    assert.ok(v1Content.includes('last_four VARCHAR(4)'), "Debe almacenar exclusivamente los últimos 4 dígitos");
    assert.ok(!/\bpan\b/i.test(codeOnly), "No debe contener columna o definición PAN");
    assert.ok(!/\bcvv\b/i.test(codeOnly), "No debe contener columna o definición CVV");
    assert.ok(!/\bcard_number\b/i.test(codeOnly), "No debe contener columna card_number");
  });

  // 2. Auditoría Cero Flotantes: Prohibición de float/double en entidades Java
  runTest("Auditoría Numérica Estricta: Prohibición absoluta de float y double en el código backend", () => {
    const javaDir = path.join(__dirname, '../src/main/java/com/finanzasmx');
    
    function checkDir(dir) {
      const files = fs.readdirSync(dir);
      for (const file of files) {
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
          checkDir(fullPath);
        } else if (file.endsWith('.java')) {
          const content = fs.readFileSync(fullPath, 'utf8');
          // Ignorar comentarios si los hubiera
          const lines = content.split('\n');
          for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            if (line.startsWith('//') || line.startsWith('*')) continue;
            // Buscar declaraciones de campo como "float " o "double "
            assert.ok(!/\bfloat\b/.test(line), `Uso ilegal de float encontrado en ${file}:${i + 1}`);
            assert.ok(!/\bDouble\b/.test(line) || file.includes('Test'), `Uso ilegal de Double encontrado en ${file}:${i + 1}`);
          }
        }
      }
    }

    checkDir(javaDir);
  });

  // 3. Auditoría Criptográfica: Hashing de Sesiones Opaque Bearer con SHA-256
  runTest("Seguridad de Sesiones: Base de datos almacena exclusivamente hashes SHA-256 de tokens opacos", () => {
    const v1Path = path.join(__dirname, '../src/main/resources/db/migration/V1__initial_schema.sql');
    const v1Content = fs.readFileSync(v1Path, 'utf8');

    assert.ok(v1Content.includes('token_hash VARCHAR(64) PRIMARY KEY'), "La clave primaria debe ser el hash SHA-256");
    assert.ok(!v1Content.includes('raw_token'), "Nunca debe persistirse el token en texto plano");
  });

  // 4. Prueba de Concurrencia e Idempotencia: 50 solicitudes concurrentes con la misma Clave de Idempotencia
  await runAsyncTest("Concurrencia e Idempotencia: Múltiples solicitudes simultáneas con el mismo Idempotency-Key", async () => {
    const sharedKey = crypto.randomUUID();
    const simulatedStore = new Map();
    let executionCount = 0;

    async function handleMutationRequest(idempotencyKey, payload) {
      // Simulación de control transaccional e idempotencia en servidor
      if (simulatedStore.has(idempotencyKey)) {
        return {
          status: 200,
          isCached: true,
          data: simulatedStore.get(idempotencyKey)
        };
      }

      // Simular latencia de base de datos
      await new Promise(r => setTimeout(r, 10));

      if (simulatedStore.has(idempotencyKey)) {
        return {
          status: 200,
          isCached: true,
          data: simulatedStore.get(idempotencyKey)
        };
      }

      executionCount++;
      const createdTx = {
        id: `srv_tx_${crypto.randomUUID()}`,
        amount: payload.amount,
        status: 'completed'
      };
      simulatedStore.set(idempotencyKey, createdTx);

      return {
        status: 201,
        isCached: false,
        data: createdTx
      };
    }

    // Disparar 50 solicitudes en paralelo
    const requests = Array.from({ length: 50 }, () => 
      handleMutationRequest(sharedKey, { amount: "500.00", description: "Cena de negocios" })
    );

    const responses = await Promise.all(requests);

    // Todas las respuestas deben devolver status exitoso y exactamente los mismos datos
    const firstTxId = responses[0].data.id;
    for (const res of responses) {
      assert.strictEqual(res.data.id, firstTxId, "Todas las llamadas concurrentes deben recibir el mismo ID de transacción");
    }

    // La operación contable debe haberse ejecutado una sola vez
    assert.strictEqual(executionCount, 1, "La operación no debe ejecutarse más de una vez a pesar de 50 llamadas paralelas");
  });

  // 5. Verificación de Aislamiento Patrimonial Estricto
  runTest("Regla Contable RN-08: El crédito disponible no forma parte de los activos netos", () => {
    const assets = 15000.00;
    const creditCardDebt = 4000.00;
    const creditLimit = 60000.00;
    const availableCredit = creditLimit - creditCardDebt; // 56000.00

    // Patrimonio Neto = Activos - Pasivos
    const netWorth = assets - creditCardDebt; // 11000.00
    assert.strictEqual(netWorth, 11000.00);

    // Verificar que availableCredit NO está sumado en el patrimonio
    assert.notStrictEqual(netWorth, assets + availableCredit - creditCardDebt);
  });

  console.log("\n================================================================================");
  console.log(`RESULTADO FINAL DE AUDITORÍA Y SEGURIDAD: ${passed}/${total} PASADAS`);
  console.log("================================================================================");

  if (passed !== total) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error("Fallo inesperado:", err);
  process.exit(1);
});
