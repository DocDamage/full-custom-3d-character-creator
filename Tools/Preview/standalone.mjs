// Reassemble the original one-file editor from the offline Git distribution.
// Uses only Node built-ins. Never execute the bundled scripts while assembling.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('../../', import.meta.url)
const read = name => readFileSync(new URL(name, root), 'utf8')
const html = read('CharacterLab.html')
const start = html.indexOf('window.geometry={};</script>\n<!-- Offline geometry -->')
const end = html.indexOf('<!-- End offline geometry -->', start)
if (start < 0 || end < start) throw Error('Missing offline geometry block')

function geometry(profile) {
  return [1, 2].map(part => {
    const name = `Offline/${profile}.${part}.js`
    const data = read(name)
    const prefix = `window.geometry.${profile}${part === 1 ? '=' : '+='}"`
    if (!data.startsWith(prefix) || !data.endsWith('";\n')) throw Error('Invalid ' + name)
    return data.slice(prefix.length, -3)
  }).join('')
}

const inline = 'window.geometry={"Male": "' + geometry('Male') +
  '", "Female": "' + geometry('Female') + '"};</script>'
const result = html.slice(0, start) + inline + html.slice(end + '<!-- End offline geometry -->'.length)
const hash = createHash('sha256').update(result).digest('hex')
if (hash !== 'f5f802004005d0fefa9309bcc44611ae75053ef80ed7286be70f6a865f82c8bd') {
  throw Error('The reconstructed editor differs from the original. Check the HTML and all four Offline files.')
}
mkdirSync(new URL('Saved/', root), { recursive: true })
const dest = new URL('Saved/CharacterLab.html', root)
writeFileSync(dest, result)
console.log(fileURLToPath(dest), hash)
