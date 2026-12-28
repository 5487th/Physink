# Physink Full

**Draw it. Simulate it. Understand it.**

This Windows edition includes the live drawing studio, physics solver, graphs, equations, twelve starter experiments, three editable labs, OpenCV notebook reader and optional online connections. It includes the verified Qwen weights, vision projector and llama.cpp runtime for Windows x64. It can run entirely offline.

## Open the lab

1. Extract the whole ZIP to a folder, including node_modules. Use a Windows PC with Node.js 24 or newer.
2. Double-click **Start Physink.bat**. Leave the console open while working. The studio opens at [http://127.0.0.1:4317/](http://127.0.0.1:4317/). Choose **Start drawing** or **Explore without AI**. No npm install, sign-in or model download is needed.
3. Try **Open marble sketch**, add another circle, select **Simulate**, review the shapes and choose **Run experiment**. With AI connected, use **Tutor** to preview “Make gravity half as strong” and check the numbers before applying.
4. Stop the server with Ctrl+C in its console. Only one copy of Physink can serve port 4317 at a time. If the full edition is still running, this launcher opens it.

For a quick class experiment, open **Examples → Labs**. Try buoyancy, rope tension or spring damping. **Lab sheet · PDF** provides [English and Amharic classroom activities](docs/Physink-Classroom.pdf). Click **Play** for a repeatable test or **Live** to change the scene.

Projects are in IndexedDB in this browser profile at this local address. Use **Export → Experiment · JSON** to make a backup before moving computers or clearing browser data. Reopen via **Examples → Import JSON**. The ZIP includes example diagrams, projects and a 90-second demo in docs.

## Use Qwen on the website

Run **Start Physink.bat** and keep the console open. On [physink.vercel.app](https://physink.vercel.app), choose **Local AI → Connect to this PC**, then **Allow this tab** in the local window. Leave that window open. Closing it ends the connection. If Qwen is missing, install it in the Windows app first.

## Optional AI

See [AI engines, school access and verification](docs/AI.md). Open Settings to connect. The command bar, Tutor and the toolbar badge appear after a successful connection. If a previous server is still running, the new version opens on port 4319 with separate browser storage.

[Hack Club AI](https://ai.hackclub.com/) is a personal service for eligible teens aged 13–18 under its [usage rules and daily limits](https://docs.ai.hackclub.com/guide/rules.html). Use only your own authorized key in the labeled field in the app. Keep keys out of diagrams, titles, chat and project files. This option is for your own learning. Never share access. Other students and judges can use the lab without AI.

Connecting checks the account and available vision models. Submitting a sketch online sends the selected image, labels, approximate drawing geometry and description. Tutor and command requests can include the question, selection, recent conversation, scene geometry, forces, measured values and your proposed changes. Hack Club AI, OpenRouter and the model provider may process or log requests. Leave out personal details. Credentials stay in server memory for the tab, with a 15-minute idle limit. Use **Settings → Switch provider** to end the active session before switching. Disconnect in Settings before leaving a shared PC. The browser may block cookies if it is configured to reject site data.

The cloud selector groups providers by availability. A school-managed provider moves into the Available group when an approved connection is configured. Online AI needs internet. No online service is used until you explicitly test or connect. With no connection, the lab reads outlines, typed measurements and some handwritten numbers. Check the estimates in the review. Select **Labels read** chips to inspect values. With an AI connection, try **Ctrl+K** with a selected ball and type `Set its mass to 4 kg`.

## Manage the local model

The model is included. Choose **Local AI → Connect and continue** for local vision and tutoring. No download is required. If the model has been removed, use **Local AI → Download and install** on the welcome screen or in **Settings → Manage local models**. Pressing the button starts a 1.98 GB transfer of the pinned Qwen3.5 2B GGUF and vision projector from Unsloth on Hugging Face and the Windows CPU runtime from ggml-org on GitHub. The complete installation takes about 2.00 GB, plus working space. Allow 2.1 GB free for a fresh install. 8 GB RAM or more is recommended. The panel checks the computer, shows the estimated space needed, and reports measured speed and remaining time when data is available. The lab works throughout.

Use **Pause** to retain partial downloads inside this copy of Physink. Resume from Settings, including after restarting the server. **Cancel download** discards partial transfers. Downloads never start on their own. After SHA-256 verification and installation, choose **Connect** to load Qwen. Local inference stays on the computer. Closing all tabs does not stop a transfer while the console remains open.

To manage files, first disconnect local AI. **Verify & repair** checks hashes and can download missing or damaged components. **Uninstall → Confirm removal** deletes matching model and runtime files in this copy. Modified files are preserved. These actions do not erase projects. Reinstall with **Download and install**.

## Offline notebook reader

OpenCV runs on this computer in a separate browser worker, even without Qwen. Open an image and press **Simulate**. The reader can correct page tilt, reduce shadows and filter rules. Local character matching can recognize isolated numbers next to kg, °, N or m/s. Separate the labels from the lines. A downward arrow by itself can depict gravity. A velocity or force without a clear direction needs review. Ink and images stay editable. The old TypeScript tracer remains available automatically if WebAssembly fails.

The launcher works offline with no browser cache. To reopen the browser without the running server, first load the studio and let offline caching finish. Process one photo once to cache OpenCV. The optional local AI engine and download manager require the launcher to be running. More instructions are in [the editor guide](docs/Editor.md).

## Troubleshooting

- If the terminal reports missing files, extract the complete ZIP again. From the extracted folder run `node tools/verify.mjs` to check the runtime. If you chose to remove Qwen, use `node tools/verify.mjs --lab-only` to check the remaining lab.
- If a model is unavailable, the daily allowance is exhausted or a connection fails, continue with traced outlines and inspect the shapes in the review. The physics solver does not require AI.
- If another app occupies port 4317, close that app or the previous Physink server before restarting. Reopen the local address and refresh.
- To use Amharic, change the language in the toolbar. All interface fonts are included.
