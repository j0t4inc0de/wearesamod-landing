import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { renderLanding, renderNotFound } from '../node_modules/.samod-prerender/entry-server.js'

const dist = new URL('../dist/', import.meta.url)
const index = new URL('index.html', dist)
const shell = await readFile(index, 'utf8')
const appRoot = '<div id="app"></div>'
const baseTitle = '<title>We Are Samod</title>'
if (!shell.includes(appRoot) || !shell.includes(baseTitle)) {
  throw new Error('No se encontraron los puntos de inserción en el HTML de Vite')
}

const siteUrl = 'https://wearesamod.com/'
const title = 'Automatizaciones n8n, sistemas POS y desarrollo web en Chile | Samod'
const description = 'We Are Samod desarrolla automatizaciones con n8n, sistemas POS, páginas web y asistentes virtuales para negocios en Chile.'
const organization = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'We Are Samod',
  url: siteUrl,
  email: 'contacto@wearesamod.com',
  areaServed: { '@type': 'Country', name: 'Chile' },
}
const head = [
  `<title>${title}</title>`,
  `<meta name="description" content="${description}">`,
  `<link rel="canonical" href="${siteUrl}">`,
  '<meta property="og:type" content="website">',
  `<meta property="og:url" content="${siteUrl}">`,
  `<meta property="og:title" content="${title}">`,
  `<meta property="og:description" content="${description}">`,
  `<script type="application/ld+json">${JSON.stringify(organization).replace(/</g, '\\u003c')}</script>`,
].join('\n    ')

const landing = await renderLanding()
await writeFile(index, shell.replace(baseTitle, () => head)
  .replace(appRoot, () => `<div id="app" data-prerendered>${landing}</div>`))

for (const [route, title] of [['pago-facil', 'Pago Fácil'], ['login', 'Panel de mensualidades']]) {
  const directory = new URL(`${route}/`, dist)
  await mkdir(directory, { recursive: true })
  await writeFile(new URL('index.html', directory), shell.replace(baseTitle,
    `<title>${title} | We Are Samod</title>\n    <meta name="robots" content="noindex">`))
}

const notFoundHtml = await renderNotFound()
await writeFile(
  new URL('404.html', dist),
  shell
    .replace(baseTitle, '<title>Página no encontrada | We Are Samod</title>\n    <meta name="robots" content="noindex">')
    .replace(appRoot, () => `<div id="app" data-prerendered>${notFoundHtml}</div>`)
)
