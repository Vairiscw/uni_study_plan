import { build } from 'vite'
import { readFile, readdir, writeFile } from 'node:fs/promises'

// The portable build includes fonts and all dynamic imports in a single HTML file.
const result = await build({
  build: {
    write: false,
    publicDir: false,
    rolldownOptions: { output: { codeSplitting: false } },
    chunkSizeWarningLimit: 2000,
  },
})
const outputs = result.output
const html = outputs.find(asset => asset.fileName === 'index.html').source
const js = outputs.find(asset => asset.type === 'chunk').code
const css = outputs.find(asset => asset.fileName.endsWith('.css')).source
const fonts = {}
for (const name of await readdir('public/fonts')) {
  fonts['fonts/' + name] = (await readFile('public/fonts/' + name)).toString('base64')
}
const file = html
  .replace(/<script[^>]+src="[^"]+"[^>]*><\/script>/, '')
  .replace(/<link[^>]+href="[^"]+\.css"[^>]*>/, () => '<style>' + css + '</style>')
  .replace('</body>', () => `<script type="application/json" id="embedded-fonts">${JSON.stringify(fonts)}</script>
    <script type="module">${js.replaceAll('</script', '<\\/script')}</script></body>`)
await writeFile('dist/plan.html', file)
