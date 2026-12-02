/**
 * Utilidades aritméticas exactas basadas en centavos (BigInt).
 * Cero aritmética de coma flotante IEEE-754 (AGENTS.md).
 */

const DECIMAL_MONEY_REGEX = /^([+-])?(\d+)(?:\.(\d{1,2}))?$/;
const MAX_ABS_CENTS = 99999999999999n; // NUMERIC(14,2): 12 dígitos enteros + 2 decimales = 14 dígitos
const LOW_BALANCE_THRESHOLD_CENTS = 50000n; // $500.00 MXN (REM-10)

/**
 * Convierte una cadena decimal (ej. "-1.50", "100.00", "25") a centavos exactos BigInt.
 * Rechaza tipos numéricos binarios, >2 decimales o formatos inválidos.
 */
function toCents(decimalStr) {
  if (typeof decimalStr !== 'string') {
    throw new TypeError('El importe monetario debe ser string decimal exacto, no number/float');
  }
  const trimmed = decimalStr.trim();
  const match = DECIMAL_MONEY_REGEX.exec(trimmed);
  if (!match) {
    throw new RangeError(`Formato monetario inválido (máximo 2 decimales): "${decimalStr}"`);
  }

  const sign = match[1] === '-' ? -1n : 1n;
  const whole = BigInt(match[2]);
  const fracRaw = match[3] || '';
  const frac = BigInt(fracRaw.padEnd(2, '0'));
  const totalAbs = whole * 100n + frac;

  if (totalAbs > MAX_ABS_CENTS) {
    throw new RangeError(`El importe excede el límite NUMERIC(14,2): "${decimalStr}"`);
  }

  return totalAbs === 0n ? 0n : sign * totalAbs;
}

/**
 * Formatea centavos exactos BigInt a string decimal con 2 decimales ("-0.50", "1250.00").
 */
function fromCents(cents) {
  if (typeof cents !== 'bigint') {
    throw new TypeError('Los centavos deben ser BigInt');
  }
  const isNegative = cents < 0n;
  const abs = isNegative ? -cents : cents;
  if (abs > MAX_ABS_CENTS) {
    throw new RangeError('Resultado excede el límite NUMERIC(14,2)');
  }
  const whole = abs / 100n;
  const frac = abs % 100n;
  return (isNegative ? '-' : '') + whole.toString() + '.' + frac.toString().padStart(2, '0');
}

function addMoney(aStr, bStr) {
  return fromCents(toCents(aStr) + toCents(bStr));
}

function subMoney(aStr, bStr) {
  return fromCents(toCents(aStr) - toCents(bStr));
}

function isLowBalance(decimalStr) {
  return toCents(decimalStr) < LOW_BALANCE_THRESHOLD_CENTS;
}

module.exports = {
  MAX_ABS_CENTS,
  LOW_BALANCE_THRESHOLD_CENTS,
  toCents,
  fromCents,
  addMoney,
  subMoney,
  isLowBalance
};
