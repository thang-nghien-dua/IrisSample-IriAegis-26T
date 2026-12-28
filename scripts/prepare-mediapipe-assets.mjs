import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = resolve(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')
const destination = resolve(root, 'public', 'mediapipe', 'wasm')
const assets = [
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm',
  'vision_wasm_nosimd_internal.js',
  'vision_wasm_nosimd_internal.wasm',
]

mkdirSync(destination, { recursive: true })
for (const asset of assets) {
  copyFileSync(resolve(source, asset), resolve(destination, asset))
}
