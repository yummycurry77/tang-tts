import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const avatarRoot = resolve('avatar')
const manifest = JSON.parse(await readFile(join(avatarRoot, 'manifest.json'), 'utf8'))
const excludedAvatarPaths = new Set(['previews', 'README.md', 'CODEX_IMPORT_PROMPT.md'].map(path => join(avatarRoot, path)))
for (const source of [manifest.source, ...Object.values(manifest.sources ?? {})]) {
  if (source) excludedAvatarPaths.add(join(avatarRoot, source))
}
delete manifest.source
delete manifest.sources

const frames = Object.values(manifest.states).flatMap(mode => Object.values(mode).flatMap(state => state.frames))
const manifestUrl = pathToFileURL(join(avatarRoot, 'manifest.json'))
const framePath = url => fileURLToPath(new URL(url, manifestUrl))
const publishedFrames = new Set()
for (const frame of frames) {
  const url = frame.webp || frame.png
  if (!url || !(await stat(framePath(url))).isFile()) {
    throw new Error(`Missing avatar frame: ${url}`)
  }
  publishedFrames.add(framePath(url))
}
for (const frame of frames) {
  if (frame.webp && frame.png && !publishedFrames.has(framePath(frame.png))) {
    excludedAvatarPaths.add(framePath(frame.png))
    delete frame.png
  }
}
manifest.notes = manifest.notes?.map(note => note.replace('; each has PNG and WebP versions.', '.'))

function isProjectFile(path) {
  const name = basename(path)
  return name !== '.DS_Store' && !name.startsWith('._')
}

await rm('dist', { recursive: true, force: true })
await mkdir('dist', { recursive: true })
for (const path of ['index.html', 'board.html', 'Socrates_Voice_AI_Spec.md', '.nojekyll']) await cp(path, `dist/${path}`)
for (const path of ['css', 'js', 'vendor']) {
  await cp(path, `dist/${path}`, { recursive: true, filter: isProjectFile })
}
await cp(avatarRoot, 'dist/avatar', {
  recursive: true,
  filter: path => isProjectFile(path) && !excludedAvatarPaths.has(path),
})
await writeFile('dist/avatar/manifest.json', JSON.stringify(manifest))
console.log('Built static site in dist/')
