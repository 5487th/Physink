# Physink

**[Open Physink](https://physink.vercel.app)** to start drawing or explore examples. For Qwen, run **Start Physink.bat** on this PC, then choose **Local AI → Connect to this PC** on the site. Choose **Allow this tab** in the local window and keep it open. Windows downloads are under **Local AI → Setup and downloads**. See [connections and privacy](docs/AI.md).

The studio shows the command bar, Tutor and AI badge only while connected. Open **Settings** to connect later. You can still draw, run simulations and view equations and graphs without an AI session.

Try the [double pendulum](docs/Double%20pendulum.json) using **Examples → Import JSON**. With the command bar open, type **Make a double pendulum** to review a separate experiment or **Add a double pendulum** to extend your scene. Physink builds both rods directly. One joins the fixed pivot to the upper bob and the other joins the two moving bobs. You can specify the masses and lengths in order, such as “Make a double pendulum with 2 m and 1.5 m rods and 1 kg and 2 kg bobs.”

For a new web release, run `npm run web`. Deploy only the folder printed by that command, recorded in `qa/web-path.txt`. It contains the browser app, Windows Lite ZIP and a server function. Keep the project root, local model files and QA artifacts private. The production function uses a server-only `PHYSINK_SESSION_SECRET` of 32 random bytes encoded as hex. The existing Vercel project already has it configured.

**Draw it. Simulate it. Understand it.**

A local drawing studio, physics laboratory and learning assistant for the AIGen Hackathon 2026 in Ethiopia.

## Start on this PC

1. Open `C:\Users\adam Asteway\Desktop\Physink`.
2. Double-click **Start Physink.bat**. Leave the server console open while working.
3. The launcher opens [Physink on this computer](http://127.0.0.1:4317/). If an earlier version is running on port 4317, the updated studio uses [127.0.0.1 on port 4319](http://127.0.0.1:4319/). Use the address shown by the launcher. Browser saves are separate per port.
4. For a blank studio, choose **Start drawing**. **Explore without AI** opens a schoolyard football experiment. Both work offline without keys or a model.

Stop the server with Ctrl+C in its console. The Desktop project contains the source, tests, dependencies, a production build and the installed CPU model.

For another Windows PC with Node.js 24 or newer, extract one entire archive, including node_modules. Neither edition needs npm install. Use one copy at a time. They share the same address and browser storage on a given PC.

| Windows edition | Included |
| --- | --- |
| [Physink Lite.zip](Physink%20Lite.zip) | The studio, all physics, local OpenCV reader, calculated guide and eligible online options. Add Qwen later if needed. |
| [Physink Full.zip](Physink%20Full.zip) | All Lite features plus the pinned Qwen3.5 2B and llama.cpp CPU runtime for offline inference on Windows x64. |


### Choose how to interpret diagrams

See [AI engines, access rules and verification](docs/AI.md). No AI starts at launch. The app stays at the loopback address even when an online provider is selected. Only connect an account you are allowed to use. **Settings → Switch provider** ends the active connection and opens the provider picker. Use **Disconnect** to stay in the model-free lab. Your drawing stays open. A failed request offers local tracing and manual review. Physink never switches to a second AI provider by itself.

| Option | How it works |
| --- | --- |
| **Hack Club AI** | The default online choice on this PC. A personal free service for [eligible teens 13–18](https://hackclub.com/privacy-and-terms) with [usage rules and limits](https://docs.ai.hackclub.com/guide/rules.html). Enter your own authorized key only in the app's masked field. Select **Connect and continue**. No local model is needed. Never share access. |
| **Local AI** | On this PC, the selector opens on Local AI. Choose **Connect and continue** to run the installed Qwen3.5 2B vision and language model in llama.cpp. No key or internet is needed. Nothing is uploaded. Disconnecting stops inference for all tabs of this local server. |
| **Start drawing** or **Explore without AI** | Trace drawings, label shapes, run experiments and explore equations. No model, internet connection or account is required. |
| **Managed connection** | Mistral appears only on a local installation with approved institutional access. |

#### Personal online access

The [Hack Club dashboard](https://ai.hackclub.com/) manages an eligible student's own credentials. Connect checks the account and selects a compatible Qwen vision model from the service's current model list. No experiment is submitted during that check. Physink clears the input and holds the key in the local server's memory for this tab. It is excluded from project data, logs, caches and exports. The session ends on disconnect, server shutdown or 15 minutes of inactivity. Closing or reloading the page requests disconnection. The timeout covers unexpected browser exits. Use **Disconnect** before leaving a shared computer.

Online interpretation needs internet. Pressing **Simulate** can send the cropped sketch or photo, geometry hints, labels and typed description through Hack Club AI and OpenRouter to the model provider. Tutor can send a question, recent chat and a numerical summary of the selected experiment. Providers may retain request information. Keep personal information and secrets out of all projects and questions. Only the local physics engine calculates playback. Cloud adapters were verified with fixtures. Only public model metadata was checked live.

#### School access


The school evaluation option uses Mistral Small. The school must control [API access and the necessary permissions](https://legal.mistral.ai/terms/commercial-terms-of-service/), [Free mode for evaluation](https://help.mistral.ai/en/articles/698531-why-am-i-hitting-api-rate-limits-and-how-do-i-increase-them) and any necessary guardian consent. The school must check its actual account tier and data settings. Physink cannot independently verify billing status. There is no automatic upgrade or fallback to a paid service.

**Cloud AI → Mistral → Connect and continue** validates an available institution connection. Simulate then sends a cropped drawing or imported diagram, approximate geometry, labels and the typed prompt to Mistral. Tutor sends the question, short chat history and numerical scene context. [Free mode data may be used for training](https://help.mistral.ai/en/articles/347617-do-you-use-my-user-data-to-train-your-artificial-intelligence-models). Use only approved, non-personal material. Use Settings → Disconnect to change providers. Reviewing locally while an online request is in progress cancels the request but cannot retract content already sent.

The [Gemini API terms](https://ai.google.dev/gemini-api/terms) exclude apps directed at or likely to be used by under-18s. The [Puter developer agreement](https://puter.com/developer-agreement) also requires developers to be at least 18. This student-facing build leaves out both integrations. Keep secrets out of drawings, notes and titles.

#### Local AI manager

This PC already has a verified local model. On a compatible Windows x64 machine with missing files, choose **Local AI → Download and install** on first launch or use **Settings → Manage local models**. Nothing downloads on startup. A fresh install transfers 1,976,858,103 bytes from the [pinned model and runtime sources](docs/Components.md). Budget at least 2.1 GB of free space and preferably 8 GB RAM or more. The panel checks available storage and reports bytes, transfer rate and an estimated time when it can measure speed.

**Pause** keeps the partial files for a later **Resume**, including after a server restart. **Cancel download** discards the staged transfers. With the launcher running, a transfer can continue while you draw. **Verify & repair** checks the files and can download missing or damaged components. The installer checks SHA-256 before publishing any file and runs an inference check after installation. Disconnect local AI before removal. **Uninstall → Confirm removal** deletes matching installation files. Modified files are preserved. The lab and saved projects remain available.

### Build an experiment from your own shapes

1. Choose **New**, then draw two circles above a triangle. Add upright rectangles at the low end and a horizontal line under them. Try **Open marble sketch** in the drawing guide for the original 13 strokes used in the ten-body test.
2. Watch **Live trace** count bodies, surfaces and links. Closed outlines become movable bodies. Triangular ramps, long platforms and open rails usually stay fixed. Draw a spring or rope towards the body it connects to. Add a nearby text label such as **2 kg**, **28°**, **3 m/s** or **8 N**. Use an arrow to specify the direction. A lone downward arrow represents gravity.
3. Click **Simulate**. Correct the shape interpretation in **Review your scene**. Select an object on the diagram or by name and change its properties. Open **Size & position → Body shape** to correct a disc or block. Drag misplaced bodies, set a block to fixed, add a link, change the drawing scale or choose a different gravity. A teal dot marks given values. Check the other values and any AI suggestions. **Review now without AI** is available while the optional model is running.
4. Choose **Run experiment**. Use **Split** to keep the ink visible. **Live** lets you draw, erase, throw and change physical properties while a scene runs. Choose **Save current state as start** to make a live pose repeatable. Recorded and textbook experiments also support restart and time scrubbing. Select a body to inspect its actual velocity, acceleration and energy. Use **Graphs** to compare two bodies. CSV includes every body in the run. When adding another mark, material edits to single-stroke bodies stay linked to their marks. A new typed measurement takes priority. Check positions and links after retracing.
5. **Textbook model** opens the separate idealized lessons. These include a sliding block and a solid rolling sphere on a ramp. A disc in the drawn scene has the rotational inertia of a flat disc. You can see that physical difference in the acceleration.

**Notebook photos and handwriting.** Paste, drop or upload one diagram and select **Simulate**. A local browser worker loads the bundled OpenCV reader on demand, corrects detectable page perspective, filters lines and shadows and traces outlines. A TypeScript tracer runs if the worker or WebAssembly is unavailable. It also works without an AI account. Try isolated values with kg, °, N or m/s, leaving some white space between labels and outlines. Switch between **Original** and **Traced outlines**. Click the original to magnify it and use the arrow keys to inspect details. Select a **Labels read** chip in the review to correct the number and its target. A handwritten reading is an estimate. An explicit typed measurement wins. Complex notation, arbitrary handwriting and crowded diagrams may need manual correction. The original photo and strokes remain editable.

For an editable starting point, import [the marble sketch](docs/Marble%20cascade%20sketch.json) or [the reviewed scene](docs/Marble%20cascade.json) from **Examples → Import JSON**. More test material includes [a freehand notebook](docs/Notebook%20ramp.json) and its [PNG image](docs/Notebook%20ramp.png).

When revisiting a reviewed sketch, **Simulate** keeps your edited scene. To try a different interpreter, choose **Settings → Switch provider**, connect, return to **Draw** and use **Analyze again**. With AI disconnected, **Trace again** reads the original outlines locally. The current scene stays intact until you accept the new result. **Cancel** leaves the old setup in place.

### Three quick experiments

Open **Examples → Labs**. **Lab sheet · PDF** downloads a [three-page classroom pack](docs/Physink-Classroom.pdf) with English and Amharic student pages and a teacher key. Each experiment is an editable scene. The preview animates on hover or keyboard focus when motion is enabled. Press **Play** for a repeatable trial or **Live** to intervene.

- **Float or sink?** Compare equal-volume wood and aluminium blocks. Change the density of the sinking block during Live playback.
- **Two ropes, one load** Compare tension in a pair of supports. Cut one and watch the load swing.
- **Which settles first?** Graph the height of two identical masses on differently damped springs.

### Inspect the result

- Open **Equations** to inspect a numerical substitution. Select a fixed triangular ramp for its angle and an ideal sliding prediction. Select a spring-loaded body to inspect stored energy and elastic force. Select a suspended load to compare slack and measured tension. When water is present, compare a full-immersion prediction with the measured motion. With a connected model, open **Tutor** and try “Show measurements”, “Give me a practice question”, “Make gravity half as strong” or “Use Moon gravity”. Review the change in motion before choosing **Apply**. 
- Open **Schoolyard free kick** from Examples, click **What if?** and play. B uses lunar gravity by default with an Earth baseline. Turn on **Match spatial scales** to compare distances directly. Edit A and B separately. Choose **Keep B as a new project** to retain the temporary variant.
- Choose English or Amharic in the toolbar or Settings. Low-bandwidth mode reduces image resolution, animation and playback redraws.

## Live physics editor

See [Using the live studio](docs/Editor.md) for the ground, connected objects, independent layers, springs, water, 2D approximations and classroom examples. You can build a new experiment from your own shapes. Starter projects are optional.

Choose **Advanced** for detailed body, collision, water and joint controls. Drag across empty paper to select a group. Shift-click adds or removes an item. The hatched line in Draw is the ground collision surface. Its height, width, friction, restitution and visibility are editable.

With a connected model, press Ctrl+K to use the command bar. Type @ to choose objects. Ask for measurements, request a change or compare two setups. An edit preview needs your approval and can be undone as one action. Conversations stay in memory and reset when you switch providers. Follow-up edits can send geometry, selection, measurements and recent exchanges to the chosen online engine. They do not attach the original photo again.

## Save and reopen

Autosave writes to IndexedDB on this computer. Click Save or press Ctrl+S at any time. Open **Examples → Saved** for previous work, renaming, duplication and deletion. Use the same browser profile and local port. Private browsing and clearing site data can erase experiments. Export a JSON backup before moving computers or clearing your profile.

The installed project store and export files include imported pictures, strokes, text and any accepted scene. Review them before sharing. The on-device modes work without sending these materials to a remote provider. Both online connections follow the disclosures above.

On supported browsers the production app caches built assets after first load. Internet access can be disconnected. Keep the local Express process running for AI. Browser offline emulation can block requests even to loopback. The built-in lab, saved experiments and calculations can reopen from cache after a successful first load. For a cached session without the launcher, first process a photo to cache the optional OpenCV assets. With the launcher running these files are available locally even on a new offline computer.

## Keyboard controls

| Keys | Action |
| --- | --- |
| V, P, E | Select, pencil, eraser |
| L, R, C, G | Line, rectangle, circle, triangular ramp |
| A, S, O, T | Arrow, spring, rope, label |
| H or hold Space while dragging | Pan the drawing |
| I or Ctrl+V | Import or paste an image |
| +, −, 0 | Zoom in, zoom out, fit |
| Shift while drawing | Constrain a rectangle or ellipse to equal dimensions |
| Arrow keys, Shift+arrows | Nudge a selected object by 1 or 10 units |
| Ctrl+D, Delete | Duplicate or delete the selection |
| Ctrl+C, Ctrl+X, Ctrl+V | Copy, cut and paste between drawings in the same studio tab |
| Ctrl+G, Ctrl+Shift+G | Group or ungroup |
| Ctrl+J, Ctrl+Shift+J | Join strokes into one outline or separate the original strokes |
| Ctrl+K | Focus the command bar while connected |
| Ctrl+Z, Ctrl+Y | Undo and redo |
| Ctrl+S, Ctrl+Enter | Save and review the drawing |
| Space in simulation | Play or pause |
| ? | Keyboard reference |

Select a shape to resize it with the handles, rotate it with the upper handle or drag to reposition. Double-click existing text to edit it. Imported photos are reduced to a maximum long edge of 1800 pixels, or 960 in low-bandwidth mode. For best recognition, crop the notebook to one high-contrast diagram and include units.

## Source and verification

The installed runtime is Node.js 24.18.0. Use Node 24 or later with npm. Chrome was used for browser tests. Node 24 executes the backend TypeScript directly. From the project directory in PowerShell, the following commands are available.

| Command | Purpose |
| --- | --- |
| `node tools/verify.mjs` | Check the app and verify model hashes when installed. Add `--local` to require the model, or `--lab-only` after intentional removal |
| `npm.cmd run check` | Strict TypeScript checks |
| `npm.cmd test` | Physics, input validation, commands and persistence fixtures |
| `npm.cmd run build` | Check types, build production assets and generate the offline worker |
| `npm.cmd start` | Serve the production build locally without opening a browser |
| `npm.cmd run e2e` | Browser controls, persistence, gestures and responsive layout checks |
| `npm.cmd run worksheet` | Regenerate the local A4 lab sheet and plot from the three actual setups before building |
| `npm.cmd run test:shapes` | Custom drawing, photo tracing, physics, export, offline reload, demo, performance and scene limits |
| `npm.cmd run test:guide` | Model-free drawing and offline calculations, including a ten-body scene |
| `npm.cmd run test:pc` | Check hosted pairing, rejection, cancellation and visibility of assistant controls with a QA build and isolated test responses |
| `npm.cmd run test:pc:live` | Check the deployed website against the running Windows app and its installed model in a fresh Chrome profile |
| `npm.cmd run test:switch` | Same original sketch across the personal online fixture and real on-device Qwen |
| `npm.cmd run test:student` | Personal online flow using isolated development fixtures with local AI disabled |
| `npm.cmd run test:editor` | Ground, hierarchy, editing while running, clipboard, inspector, joints, water, command previews and undo |
| `npm.cmd run test:commands` | Real local Qwen requests for contextual edits |
| `npm.cmd run test:installer` | Disposable installation with small test files, including interrupted transfers and repair |
| `npm.cmd run test:installer:local` | Full-size offline installation into a disposable directory. Requires the pinned local model, projector, original `tools/llama.zip` and at least 2.3 GB of free space |
| `npm.cmd run test:recognition` | Label reading, corrections, rough photos, offline fallback and a timed comparison with the earlier tracer |
| `npm.cmd run package:windows` | Rebuild both launchable ZIPs. Full requires the verified local AI files on disk |
| `npm.cmd run test:full` | Extract and verify Full, run browser tests and load its included Qwen model |
| `npm.cmd run lite` | Build the lightweight Windows ZIP, leaving the full installation in place |
| `npm.cmd run test:lite` | Extract that archive in QA, verify dependencies, run the demo and online contract fixtures |
| `npm.cmd run test:school` | Isolated development fixtures for the school API contract. No remote request |
| `npm.cmd run test:cache` | Test two successive offline updates and a broken installation in a disposable profile |
| `npm.cmd run test:playback` | Check Pause at normal and reduced CPU speed, single steps, 20 seconds of live data, offline water playback, worker fallback and the three labs |
| `npm.cmd run test:a11y` | Automated WCAG checks across the primary views |
| `npm.cmd run test:ai` | Exercise the installed CPU model with drawings, an imported image, prompts and tutor questions |
| `npm.cmd run test:visual` | Capture browser review images in the local qa folder |

Tests run in disposable browser profiles. The isolated QA build on port 4318 keeps browser tests separate from active work. The AI process is shared between local tabs of a server. The test runner starts and stops its own local server when needed. Use `npm.cmd ci` only if dependencies are missing or corrupted. Reinstalling dependencies requires internet access. Normal launch uses the included dependencies.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Browser cannot connect | Start the launcher and wait for the listening message. Check that port 4317 is available. Use the IPv4 address above |
| Online connection failed | Check the internet connection and provider access. For a rejected key, use the service dashboard. For rate or daily limits, continue without AI or switch to the installed model in Settings |
| On-device model unavailable | Check **Settings → Manage local models** and the [model files](docs/Components.md). Close memory-heavy applications. Built-in simulations still run |
| On-device model takes time to load | First connection loads roughly 1.95 GB of model files. Inference is CPU-based. Wait for completion or cancel. The model unloads after 15 idle minutes |
| Recognition is uncertain | Use a high-contrast image and separated outlines. Check the shape count, fix any missing body, and type measurements with units. The review lets you correct material properties and positions |
| Nothing moves | Check time, velocity, gravity, friction and initial conditions. A stationary or fully resisted experiment can have zero travel |
| Saved work seems missing | Use the original browser and profile. Open Examples → Saved. A localhost hostname and an IP address have separate browser storage |
| UI appears out of date | After rebuilding, close old tabs and reopen the address. Refresh once more if a new service worker has just installed |
| Amharic response is weak | Use Equations and the measured values. Local generative models can make language and physics errors |

## Further reading

- [Printable two-page hackathon handout and presenter script](docs/Physink%20Demo.pdf)
- [Architecture, assumptions and numerical methods](docs/Architecture.md)
- [Hackathon description and timed 90-second demo](docs/Hackathon.md)
- [Development log and limitations](docs/Development.md)
- [Third-party files and hashes](docs/Components.md)
- [Verification notes](docs/Verification.md)
