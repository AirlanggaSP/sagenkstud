function parseJsLiteral(source) {
  let index = 0

  function skipSpace() {
    while (index < source.length) {
      if (/\s/.test(source[index])) {
        index++
        continue
      }
      if (source.startsWith('//', index)) {
        index = source.indexOf('\n', index)
        if (index === -1) index = source.length
        continue
      }
      if (source.startsWith('/*', index)) {
        const end = source.indexOf('*/', index + 2)
        if (end === -1) throw new Error('Unterminated block comment')
        index = end + 2
        continue
      }
      break
    }
  }

  function parseString() {
    const quote = source[index++]
    let value = ''
    while (index < source.length) {
      const character = source[index++]
      if (character === quote) return value
      if (character !== '\\') {
        value += character
        continue
      }
      if (index >= source.length) throw new Error('Unterminated escape sequence')
      const escaped = source[index++]
      if (escaped === 'n') value += '\n'
      else if (escaped === 'r') value += '\r'
      else if (escaped === 't') value += '\t'
      else if (escaped === 'b') value += '\b'
      else if (escaped === 'f') value += '\f'
      else if (escaped === 'v') value += '\v'
      else if (escaped === '0') value += '\0'
      else if (escaped === 'x') {
        const hex = source.slice(index, index + 2)
        if (!/^[0-9a-fA-F]{2}$/.test(hex)) throw new Error('Invalid hex escape')
        value += String.fromCharCode(parseInt(hex, 16))
        index += 2
      } else if (escaped === 'u') {
        const hex = source.slice(index, index + 4)
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new Error('Invalid unicode escape')
        value += String.fromCharCode(parseInt(hex, 16))
        index += 4
      } else if (escaped === '\n') {
        continue
      } else if (escaped === '\r') {
        if (source[index] === '\n') index++
      } else if (escaped === '$' && quote === '`') {
        value += '$'
      } else {
        value += escaped
      }
    }
    throw new Error('Unterminated string')
  }

  function parseArray() {
    const value = []
    index++
    skipSpace()
    if (source[index] === ']') {
      index++
      return value
    }
    while (index < source.length) {
      value.push(parseValue())
      skipSpace()
      if (source[index] === ']') {
        index++
        return value
      }
      if (source[index] !== ',') throw new Error('Expected comma in array')
      index++
      skipSpace()
      if (source[index] === ']') {
        index++
        return value
      }
    }
    throw new Error('Unterminated array')
  }

  function parseObject() {
    const value = {}
    index++
    skipSpace()
    if (source[index] === '}') {
      index++
      return value
    }
    while (index < source.length) {
      skipSpace()
      let key
      if (source[index] === '"' || source[index] === "'") {
        key = parseString()
      } else {
        const match = /^[A-Za-z_$][\w$]*/.exec(source.slice(index))
        if (!match) throw new Error('Invalid object key')
        key = match[0]
        index += key.length
      }
      skipSpace()
      if (source[index] !== ':') throw new Error('Expected colon in object')
      index++
      value[key] = parseValue()
      skipSpace()
      if (source[index] === '}') {
        index++
        return value
      }
      if (source[index] !== ',') throw new Error('Expected comma in object')
      index++
      skipSpace()
      if (source[index] === '}') {
        index++
        return value
      }
    }
    throw new Error('Unterminated object')
  }

  function parseNumber() {
    const match = /^[-+]?(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/.exec(source.slice(index))
    if (!match) throw new Error('Invalid number')
    index += match[0].length
    if (/^0[xX]/i.test(match[0])) return parseInt(match[0], 16)
    return Number(match[0])
  }

  function parseValue() {
    skipSpace()
    if (source[index] === '"' || source[index] === "'" || source[index] === '`') {
      const quote = source[index]
      if (quote === '`') {
        const end = source.indexOf('`', index + 1)
        if (end === -1) throw new Error('Unterminated template literal')
        const template = source.slice(index, end + 1)
        if (/\$\{/.test(template.slice(1, -1))) {
          throw new Error('Interpolated template literals are not supported')
        }
        index = end + 1
        return parseTemplateBody(template.slice(1, -1))
      }
      return parseString()
    }
    if (source[index] === '[') return parseArray()
    if (source[index] === '{') return parseObject()
    if (source.startsWith('true', index)) {
      index += 4
      return true
    }
    if (source.startsWith('false', index)) {
      index += 5
      return false
    }
    if (source.startsWith('null', index)) {
      index += 4
      return null
    }
    if (/[-+0-9]/.test(source[index])) return parseNumber()
    throw new Error(`Unsupported data value at position ${index}`)
  }

  function parseTemplateBody(template) {
    let value = ''
    let templateIndex = 0
    while (templateIndex < template.length) {
      const character = template[templateIndex++]
      if (character === '\\') {
        if (templateIndex >= template.length) throw new Error('Unterminated escape sequence')
        const escaped = template[templateIndex++]
        if (escaped === 'n') value += '\n'
        else if (escaped === 'r') value += '\r'
        else if (escaped === 't') value += '\t'
        else if (escaped === '\n') continue
        else if (escaped === '\r') {
          if (template[templateIndex] === '\n') templateIndex++
        } else value += escaped
      } else {
        value += character
      }
    }
    return value
  }

  const value = parseValue()
  skipSpace()
  if (index !== source.length) throw new Error(`Unexpected content at position ${index}`)
  return value
}

module.exports = { parseJsLiteral }
