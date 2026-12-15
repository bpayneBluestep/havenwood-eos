// Rebuild in memory so this check cannot replace the committed GitSite assets.
import { gzipSync } from 'node:zlib'
import { build } from 'vite'

const {output} = await build({logLevel: 'error', build: {write: false}})
const files = new Map(output.map(file => [file.fileName, file]))
const entry = output.find(file => file.type === 'chunk' && file.isEntry)
if (!entry) throw new Error('Missing application entry')

function includeStatic(file, seen) {
  if (seen.has(file.fileName)) return
  seen.add(file.fileName)
  if (file.type !== 'chunk') return
  for (const name of [...file.imports, ...file.viteMetadata.importedCss]) {
    includeStatic(files.get(name), seen)
  }
}

for (const route of ['My90', 'Scorecard', 'Meetings', 'Meeting']) {
  const page = output.find(file => file.type === 'chunk' &&
    file.moduleIds.some(id => id.endsWith('/src/routes/' + route + '.tsx')))
  if (!page) throw new Error('Missing route ' + route)
  const names = new Set()
  includeStatic(entry, names)
  includeStatic(page, names)
  let raw = 0, gzip = 0
  for (const name of names) {
    const file = files.get(name)
    const bytes = Buffer.from(file.type === 'chunk' ? file.code : file.source)
    raw += bytes.length
    gzip += gzipSync(bytes).length
  }
  console.log({route, files: names.size, bytes: raw, gzipBytes: gzip})
}
