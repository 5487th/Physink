import type { ModelFile } from '../src/modelState.ts'
import { runtimePins } from './runtimePins.ts'

export type FilePin = { file: string; size: number; sha: string }
export type ComponentPin = { role: ModelFile; url: string; size: number; sha: string; files: FilePin[] }
const release = 'f6d5376be1edb4d416d56da11e5397a961aca8ae'
const quantized = 'https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/' + release + '/'
const gguf = (role: 'weights' | 'projector', file: string, size: number, sha: string): ComponentPin => ({
  role,
  url: quantized + file,
  size,
  sha,
  files: [{ file: 'models/' + file, size, sha }],
})
// Same official revisions and SHA-256 values as the full installation.
// Never accept an executable path or a download host from an HTTP request.
export const components: ComponentPin[] = [
  gguf(
    'weights',
    'Qwen3.5-2B-Q4_K_M.gguf',
    1280835840,
    'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223',
  ),
  gguf(
    'projector',
    'mmproj-F16.gguf',
    668227264,
    '7035e9cb8d7c6a9681d07eef9a364783e86ea4cd73faab2eabb4f43a101830c7',
  ),
  {
    role: 'runtime',
    url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13735/llama-b13735-bin-win-cpu-x64.zip',
    size: 27794999,
    sha: '00c6c040dd4937e81dd1a0c9960a2e7c26d6b72eb80c0c69d4c42e1f679c21fc',
    files: runtimePins
      .filter(([name]) =>
        /^(?:ggml(?:-base|-cpu-[\w-]+)?\.dll|mtmd\.dll|libomp\.dll|llama(?:-common|-server-impl)?\.dll|llama-server\.exe|LICENSE(?:\.txt|-LLVM-OpenMP))$/i.test(
          name,
        ),
      )
      .map(([name, size, sha]) => ({ file: 'tools/llama/' + name, size, sha })),
  },
]
// Older full installations unpacked additional llama.cpp tools. Only include
// byte-identical publisher files in explicit removal, never in new downloads.
export const extras: FilePin[] = [
  ...runtimePins
    .map(([name, size, sha]) => ({ file: 'tools/llama/' + name, size, sha }))
    .filter((o) => !components[2].files.some((p) => p.file === o.file)),
  { file: 'tools/llama.zip', sha: components[2].sha, size: components[2].size },
]
