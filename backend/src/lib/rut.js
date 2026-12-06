/**
 * Normalizes and validates a Chilean RUT using module-11.
 * Returns canonical "12345678-K" format or null if invalid.
 */
export function normalizeRut(value) {
  if (typeof value !== 'string') return null
  const compact = value.replace(/[.\s-]/g, '').toUpperCase()
  if (!/^[0-9]{1,8}[0-9K]$/.test(compact)) return null

  const number = String(Number(compact.slice(0, -1)))
  if (number === '0') return null

  const total = [...number].reverse().reduce((sum, digit, index) => {
    return sum + Number(digit) * (2 + index % 6)
  }, 0)
  const expected = '0123456789K'[(11 - total % 11) % 11]

  return compact.at(-1) === expected ? `${number}-${expected}` : null
}
