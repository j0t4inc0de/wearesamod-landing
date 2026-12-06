export function normalizeRut(value) {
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

export function formatRut(rut) {
  const [number, verifier] = rut.split('-')
  const groupedNumber = number.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return verifier ? `${groupedNumber}-${verifier}` : groupedNumber
}

export function formatRutInput(value) {
  const characters = value.toUpperCase().replace(/[^0-9K]/g, '')
  const compact = characters.match(/^\d{0,8}[0-9K]?/)[0]
  if (compact.endsWith('K') || compact.length >= 8) {
    const body = compact.slice(0, -1)
    return body ? formatRut(`${body}-${compact.at(-1)}`) : ''
  }
  return formatRut(compact)
}

export function updateRutField(event, previousValue) {
  const input = event.target
  let beforeCaret = input.value.slice(0, input.selectionStart)
  let afterCaret = input.value.slice(input.selectionStart)

  // If Backspace or Delete removed only a separator, remove the adjacent character too.
  if (input.value.length < previousValue.length && formatRutInput(input.value) === previousValue) {
    if (event.inputType === 'deleteContentBackward') {
      beforeCaret = beforeCaret.replace(/[0-9K](?=[.-]*$)/i, '')
    } else if (event.inputType === 'deleteContentForward') {
      afterCaret = afterCaret.replace(/^([.-]*)[0-9K]/i, '$1')
    }
  }

  const formatted = formatRutInput(beforeCaret + afterCaret)
  const charactersBeforeCaret = (beforeCaret.match(/[0-9K]/gi) || []).length
  const characters = [...formatted.matchAll(/[0-9K]/g)]
  const lastCharacter = characters[Math.min(charactersBeforeCaret, characters.length) - 1]
  const caret = lastCharacter ? lastCharacter.index + 1 : 0

  input.value = formatted
  input.setSelectionRange(caret, caret)
  return formatted
}
