# Third-party components

The lab runs locally. Offline drawing, simulation and notebook tracing need none of these sites. Only explicit installation or repair can request the model files. The [source list and per-file pins](../server/modelPins.ts) are included in both archives.

| Dependency | Installed artifact | SHA-256 |
| --- | --- | --- |
| [Qwen3.5 2B, Unsloth GGUF revision f6d5376](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/tree/f6d5376be1edb4d416d56da11e5397a961aca8ae) | `models/Qwen3.5-2B-Q4_K_M.gguf` | `aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223` |
| Matching vision projector from the same revision | `models/mmproj-F16.gguf` | `7035e9cb8d7c6a9681d07eef9a364783e86ea4cd73faab2eabb4f43a101830c7` |
| [ggml-org llama.cpp b13735](https://github.com/ggml-org/llama.cpp/releases/tag/b13735) | `llama-b13735-bin-win-cpu-x64.zip` extracted to `tools/llama` | `00c6c040dd4937e81dd1a0c9960a2e7c26d6b72eb80c0c69d4c42e1f679c21fc` |

The original weights are from [Qwen3.5-2B](https://huggingface.co/Qwen/Qwen3.5-2B). The Apache 2.0 text is in `models/LICENSE.txt`. The llama.cpp MIT license is in [llama.cpp-MIT.txt](llama.cpp-MIT.txt). The installed runtime also includes its LLVM OpenMP license. The Windows CPU distribution uses a pinned subset of the publisher ZIP. `server/runtimePins.ts` lists the archive members and SHA-256 values. Only the runtime files selected by `server/modelPins.ts` are installed.

The notebook worker uses [OpenCV.js 4.13.0](https://docs.opencv.org/4.13.0/opencv.js), Apache 2.0. The shipped loader and WebAssembly are in `dist/vision`. The source installation keeps the assets in `public/vision`. OpenCV.txt in that directory contains the copyright notice, full license and change description. `tools/opencv.mjs` extracts the original WebAssembly and adapts the loader to ES modules with fixed closures. No external scripts or model weights are needed for the reader.

| Artifact | SHA-256 |
| --- | --- |
| Original combined OpenCV.js | `63366510248adf3a7eddf3e793dd825404efb7df3749f4d6f8557c7fa4ca8aa0` |
| Local opencv-4.13.0.js | `0b37176ac83f2a213923d7d63603a7f39573b2b20109147ed31c638d97315b37` |
| Local opencv-4.13.0.wasm | `bb2dbf0cd083a532a44c7d577253945ed95bedb8c8dd27deefb2debeb5bc9ad6` |

Planck handles rigid-body collision detection, constraints and rotation. The polygon decomposition library poly-decomp splits concave shapes into convex fixtures. pngjs is used only for image regression tests. See the [provider matrix and checks](AI.md) for optional school and personal connections. Provider marks are bundled locally from [Lobe Icons](https://github.com/lobehub/lobe-icons) under its [MIT license](../dist/lobe-icons-LICENSE.txt) and [Hack Club brand assets](https://hackclub.com/brand/). The packaging script uses fflate to stream both editions to local Windows ZIPs. The installer uses it to read the pinned CPU runtime in a worker. The archive includes licenses and notices for bundled components.

The dependency graph is pinned in package-lock.json. Package copyright and license files remain alongside installed packages in node_modules. The interface bundles Inter, Noto Sans Ethiopic and JetBrains Mono via Fontsource. KaTeX supplies its math fonts. Lucide provides interface icons. The Physink logo, welcome illustration, starter experiment drawings and diagrams were authored for this project.

**Settings → Manage local models → Verify & repair** checks local AI files and can retrieve missing or damaged components. Modified originals are retained under `.physink-preserved`. No globally installed inference service is required. There is no automatic model download on startup. Use `node tools/verify.mjs` to check extracted files with the archive manifest. It detects local copy errors and does not authenticate the publisher of an externally supplied ZIP. Use only the copies you built or obtained from a trusted source.
