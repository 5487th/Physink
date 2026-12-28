# <img src="public/mark.svg" width="38" alt=""> Physink

**Draw it. Simulate it. Understand it.**

Physink turns a sketch or a notebook photo into an editable 2D physics experiment. Draw a ramp, release a marble, then change the slope and compare the two runs. The physics engine runs in your browser. You can draw, simulate, inspect equations and export results without an account or AI.

Built for the AIGen Hackathon 2026 in Ethiopia, with **English and Amharic** controls and classroom materials.

**[Open Physink](https://physink.vercel.app/)** · [Watch the two-minute demo](Physink%20Demo.mp4?raw=1) · [Download Windows Lite](https://physink.vercel.app/downloads/physink-lite.zip) · [Get the classroom PDF](docs/Physink-Classroom.pdf)

[![Physink demo. A sketched marble rolls down a ramp and strikes a row of blocks.](docs/physink-demo.jpg)](Physink%20Demo.mp4?raw=1)

[First experiment](#your-first-experiment) · [Demo projects](#recreate-the-demo) · [Local Qwen](#connect-local-qwen) · [Run from source](#run-from-source) · [Troubleshooting](#troubleshooting)

## Your first experiment

1. [Open the lab](https://physink.vercel.app/) and choose **Start drawing**. Choose **Open marble sketch** in the drawing guide to load a ramp, marbles, blocks and a hanging spring.
2. Predict how many blocks will fall. Draw another circle above the ramp, leaving space between the outlines. The top of the hatched strip marks ground level.
3. Click **Simulate**. In **Review your scene**, compare **Original** with **Traced outlines**. Select the new disc, set its mass to **3.5 kg** and check that the ramp is fixed.
4. Choose **Run experiment**. Pause at the first collision. Select a marble and open **Graphs** to see how its speed changed. **Equations** shows how measured quantities enter the calculation.
5. Choose **What if?** to compare two setups on the same clock. Change one variable in B and replay. **Keep B as a new project** saves the variation separately.

For a ready-made comparison, choose **Explore examples** on the website, open **Schoolyard free kick** and press **What if?**. The first flight uses Earth gravity and the second uses lunar gravity. Turn on **Match spatial scales** to compare distances directly.

## Recreate the demo

The [demo video](Physink%20Demo.mp4?raw=1) includes the current website, an approved connection to a Windows PC and an actual local Qwen response. The wait for the response is shortened.

To open a project below, download the JSON file. On GitHub, use **Download raw file** if the file opens as text. In Physink, choose **Examples → Import JSON**, select the file and press **Play**. For an unprocessed sketch, choose **Simulate** first.

| Time | Try it yourself | What to look for |
| --- | --- | --- |
| 0:00 | Draw a triangular ramp and a circle above it. | Identify the point on the speed graph where the disc reaches the floor. |
| 0:16 | [Original marble sketch](docs/Marble%20cascade%20sketch.json) or [reviewed starting scene](docs/Marble%20cascade.json) | Add a third marble. Does its mass change how many blocks fall? |
| 0:28 | [Connect local Qwen](#connect-local-qwen) | Approve one website tab from the PC. |
| 0:40 | [Double pendulum](docs/Double%20pendulum.json) | Follow the lower bob as its pivot moves with the upper bob. |
| 0:50 | With AI connected, open **Tutor**. | Ask “How is velocity different from speed?” and check the arrow and speed readout. |
| 0:59 | **Schoolyard free kick → What if?** | Which ball is still rising when the other lands? |
| 1:08 | **Examples → Labs → Float or sink?** | Compare equal volumes of wood and aluminium. |
| 1:14 | [Four springs](docs/experiments/four-springs.json) | Each mass is 1.5 kg and each spring is 21 N/m. Damping increases from left to right. |
| 1:22 | [Five springs in a chain](docs/experiments/spring-chain.json) | Start with one moving mass and track the disturbance through the other three. |
| 1:29 | [Six rope pendulums](docs/experiments/pendulum-wave.json) | The bobs start at the same angle. Shorter pendulums complete each swing sooner. |
| 1:37 | **Examples → Labs → Two ropes, one load** | Choose **Live**, pause, select the left rope, choose **Cut rope** and resume. |
| 1:48 | [Three pendulums coupled by two springs](docs/experiments/coupled-pendulums.json) | Change the spring stiffness. How long does it take the third bob to respond? |
| 1:54 | **Export** | Save an editable project, measurements or a picture. |

The [classroom pack](docs/Physink-Classroom.pdf) has English and Amharic student pages and a teacher key. It covers the three built-in labs, including **Which settles first?**, a two-spring comparison you can investigate with **Graphs → Height**.

## Build and inspect a scene

- **Draw** with a mouse, pen or touch. Closed outlines can become moving bodies. Open rails and triangular ramps normally become supports. Add labels such as `2 kg`, `28°`, `3 m/s` or `8 N`. Use an arrow to indicate direction.
- **Import a notebook diagram** by pasting, dropping or opening an image. Try the [sample photo](docs/Notebook%20ramp.png) and [editable notebook project](docs/Notebook%20ramp.json). Leave space between handwriting and outlines. Use **Labels read** to correct a value or its target. Typed measurements take priority.
- **Attach and edit** ropes, springs, rods, pins and pulleys. Use **Advanced** for joint limits, damping, collision settings, forces, materials and water. Group objects to edit them together or choose **Merge rigid body** to make them move as one.
- **Split** puts the sketch beside the simulation. **Simulate** runs a reviewed setup you can restart, pause, step and scrub. **Live** lets you grab, throw, draw and change properties during motion. Use **Save current state as start** to preserve a live pose.
- **Inspect** speed, acceleration, forces and energy for a selected body. A fixed trial, its graphs and its exported measurements use the same samples. **Textbook model** offers idealized lessons on projectiles, free fall, ramps, pendulums, springs, collisions, friction, pulleys, circular motion and torque.

### What the simulation represents

Physink uses metres, kilograms and seconds. Positive y points up. The interface shows angles in degrees. Custom scenes support up to 32 bodies and 24 connections. Recorded custom runs last 1–20 seconds, sampled at 120 Hz. Live scrubbing keeps a recent 20-second history.

The geometry and assumptions matter. A drawn disc and a solid sphere have different rotational inertia. A slack rope can tighten suddenly, producing a higher peak tension than a static calculation predicts. Water is a two-dimensional approximation. Check the scale, units, labels and attachments before interpreting a result. See the [editor guide](docs/Editor.md) and [numerical methods](docs/Architecture.md).

## Connect local Qwen

The **Physics lab** works on its own. The command bar, AI suggestions, **Tutor** and the model badge appear only while an AI connection is active. You can connect through **Settings** without closing a project.

### Install on Windows once

1. Use a Windows x64 PC with Node.js 24 or newer. Download [Physink Lite](https://physink.vercel.app/downloads/physink-lite.zip) ([SHA-256](https://physink.vercel.app/downloads/physink-lite.zip.sha256)) or choose **Local AI → Setup and downloads** on the website.
2. Extract the entire ZIP, including `node_modules`. Double-click **Start Physink.bat** and keep its console open. The packaged app includes its dependencies. A Git clone follows the [source instructions](#run-from-source).
3. In the **local app**, choose **Local AI → Download and install**. The optional download is about 1.98 GB. Allow 2.1 GB of free space for the model and runtime. 8 GB of RAM is recommended.
4. Physink verifies the model, its vision projector and the llama.cpp CPU runtime. If Qwen is already installed in this copy, skip the download. Choose **Connect and continue** to use it directly in the Windows app.

The local model is **Qwen3.5 2B Q4_K_M**. Once installed, it can run offline without an API key. **Settings → Manage local models** provides pause, resume, verification, repair and removal. See the [component manifest](docs/Components.md) for file details.

### Pair the website with this PC

1. Run **Start Physink.bat** on the same PC as your browser. Leave the launcher running.
2. On **[physink.vercel.app](https://physink.vercel.app/)** choose **Local AI → Connect to this PC**. From an open project, start in **Settings → Local AI**.
3. Check that the local approval window names `physink.vercel.app`. Choose **Allow this tab** and leave the window open. Return to the website and look for the **Qwen** badge and **Local Qwen** in the command bar.
4. To end this tab’s connection, choose **Disconnect** in the approval window or close it. Reloading either page ends the link. After 15 minutes without an AI request, pair again.

The website exchanges requests with the approved window through a browser message channel. The Windows app runs inference on the PC. Local Qwen requests bypass the hosted AI endpoint. Only the official website can pair. Preview deployments and other domains can use the physics lab.

### Try a command

Press **Ctrl+K** while connected. Type `@` to pick an object from the current scene. Review any proposed changes before applying them. One undo reverses an applied batch.

| Request | Result to check |
| --- | --- |
| `Make a double pendulum with 2 m and 1.5 m rods and 1 kg and 2 kg bobs` | Review a new experiment with a fixed pivot, an upper bob and a lower bob. |
| `Add a double pendulum` | Preview adding the pair to the current scene. |
| `Set its mass to 4 kg` | Select a body first, then check the object and new value in the preview. |
| `How is velocity different from speed?` | Compare the explanation with the direction arrow and the measured speed. |

Physink has a dedicated builder for double pendulums. It connects the upper bob to the fixed pivot and the lower bob to the upper one. You can also [import the same type of setup](docs/Double%20pendulum.json) with AI disconnected. The physics engine calculates the motion. AI interpretations and explanations can be wrong, so check them against the scene and equations.

## Privacy and offline use

| Mode | Where it runs | What leaves the device |
| --- | --- | --- |
| Physics lab | The browser traces sketches and photos, solves motion and draws graphs. | The lab can run without sending project data to an AI provider. |
| Local Qwen | The Windows app runs inference on the same PC, including when paired with the website. | Model installation downloads files. Local inference keeps sketches and questions on the PC. |
| Hack Club AI | An optional online connection using your own eligible account and key. | Submitted images, labels, geometry, instructions, selected objects, recent chat and measurements may reach Hack Club AI, OpenRouter and the model provider. |
| Managed Mistral | Available only on configured local installations with approved school access. | Submitted material goes to the configured online service. Check the school’s rules before use. |

**Connecting and submitting are separate actions.** Testing a connection checks access without sending your experiment. When an online model is connected, **Simulate**, commands and Tutor can submit data. Keep names, personal details and credentials out of drawings, prompts and projects. Physink does not silently switch providers.

The website uses a tab-specific encrypted cookie for the Hack Club session. The Windows server keeps the credential in memory for that tab. Choose **Settings → Disconnect** before leaving a shared computer. **Switch provider** keeps your drawing open. See [connections, privacy and installation recovery](docs/AI.md).

For a classroom without reliable internet, extract Windows Lite in advance. The local launcher serves the app, fonts and OpenCV reader. Supported browsers can also reopen a cached production build after a successful first load. Process a sample photo while online to cache the optional vision files, then test offline on the classroom device.

## Save and share

Physink autosaves to IndexedDB in the current browser profile. Open **Examples → Saved** to revisit projects. The hosted site, local ports and different browser profiles have separate libraries. Pairing Qwen does not sync them. Export before clearing browser data, changing PCs or closing a private session.

| Export | Use it for |
| --- | --- |
| **Experiment · JSON** | Preserve editable strokes, imported images and the accepted setup. Reopen with **Examples → Import JSON**. |
| **Measurements · CSV** | Plot the numerical samples in a spreadsheet or compare different bodies. |
| **Simulation · PNG** | Add the current view to a report or lesson. |

Review images and text in exported projects before sharing. The live playback history is temporary. Choose **Save current state as start** before exporting if you want to restart from a particular live state.

<details>
<summary><strong>Keyboard shortcuts</strong></summary>

| Keys | Action |
| --- | --- |
| V, P, E | Select, draw, erase |
| L, R, C, G | Line, rectangle, circle, triangular ramp |
| A, S, O, T | Arrow, spring, rope, text |
| H or hold Space and drag | Pan the drawing |
| I or Ctrl+V | Import or paste an image |
| +, −, 0 | Zoom in, zoom out, fit |
| Shift-click | Add or remove an item from the selection |
| Arrow keys, Shift+arrows | Nudge by one or ten units |
| Ctrl+C, Ctrl+X, Ctrl+V | Copy, cut or paste a selection in the same studio tab |
| Ctrl+D, Delete | Duplicate or delete |
| Ctrl+G, Ctrl+Shift+G | Group or ungroup |
| Ctrl+J, Ctrl+Shift+J | Join or separate strokes |
| Ctrl+Z, Ctrl+Y | Undo or redo |
| Ctrl+S, Ctrl+Enter | Save or review the drawing |
| Space in simulation | Play or pause |
| Ctrl+K | Focus the command bar while connected |
| ? | Open the keyboard reference |

</details>

## Run from source

Install **Node.js 24 or newer**, npm and Git. From a terminal, run the following commands.

```sh
git clone https://github.com/5487th/Physink.git
cd Physink
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317/) and leave the terminal running. Stop the server with **Ctrl+C**. On Windows, `npm.cmd` also works in PowerShell. After editing the frontend, rebuild and refresh the browser. Restart the server after backend changes.

The source checkout includes the OpenCV reader. The optional model, CPU runtime, generated ZIPs and installed dependencies are excluded from Git. The physics lab needs no environment variables or model download.

### How it works

| Stage | Implementation |
| --- | --- |
| Draw and recognize | [React and Konva editor](src/Drawing.tsx), [OpenCV worker](src/photo.worker.ts), [label reader](src/labelOCR.ts) and [measurements](src/measurements.ts) turn strokes and imported diagrams into editable geometry. |
| Review | [Project schemas](src/schema.ts), [assemblies](src/assembly.ts) and the [scene builder](src/Builder.tsx) validate bodies, links and parameters before a run. |
| Simulate | [Textbook solvers](src/physics.ts), the [Planck world](src/world.ts), [constraints](src/constraints.ts) and [water model](src/liquid.ts) produce the measurements. |
| Display and persist | [Scene rendering](src/Board.tsx), [analysis](src/Analysis.tsx) and the [project library](src/library.ts) handle playback, graphs, equations and saved experiments. |
| Connect | The [web tab](src/pcLink.ts) and [approval window](src/PairWindow.tsx) handle pairing. [Express](server/index.ts) serves the local build. The [hosted function](server/web.ts) handles the online connection. |

### Tests and verification

Run the checks from the project root. Browser suites use Chrome through Playwright. The QA runner uses port 4318 so tests can run separately from a local studio. Run the browser suites one at a time.

| Command | Coverage |
| --- | --- |
| `npm run check` | TypeScript checks |
| `npm test` | Mechanics, recognition, validation, commands and persistence |
| `npm run verify -- --lab-only` | Check the built lab and bundled OpenCV files without requiring Qwen |
| `npm run verify -- --local` | Also require and verify the pinned local AI files |
| `npm run e2e` | Drawing, gestures, comparisons, equations, labs and layout |
| `npm run test:pc` | Pairing, refusal, expiry, AI visibility, ground alignment and double pendulum creation with fixtures |
| `npm run test:pc:live` | Exercise the official website and a running Windows installation with Qwen installed |
| `npm run test:editor` | Live editing, joints, water, commands, clipboard and undo |
| `npm run test:playback` | Pause, stepping, live history and playback under load |
| `npm run test:recognition` | Diagram tracing, label assignment and corrections |
| `npm run test:a11y` | Automated accessibility checks |

See [package.json](package.json) for the full command list and [verification notes](docs/Verification.md) for test scope and limitations.

### Package and deploy

| Command | Output |
| --- | --- |
| `npm run lite` | A launchable `Physink Lite.zip` with the application and production dependencies |
| `npm run full` | A `Physink Full.zip` with the verified local model, projector and CPU runtime. These files must already be installed. |
| `npm run package:windows` | Both Windows editions |
| `npm run test:lite` or `npm run test:full` | Extract and test the corresponding archive |
| `npm run web` | A separate Vercel deployment directory containing the browser app, Windows Lite ZIP, checksum and hosted API |

For Vercel, deploy **only the directory printed by `npm run web`**. Its path is also written to `qa/web-path.txt`. The [staging script](tools/web.mjs) generates the deployment configuration. Keep the source tree, QA files, credentials and local model weights out of the deployment.

The hosted Hack Club connection requires a server-side `PHYSINK_SESSION_SECRET` containing 32 random bytes encoded as 64 hexadecimal characters. Store it in the deployment environment. The physics lab works without it. Website-to-PC pairing is restricted to `https://physink.vercel.app`.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No chat bar or Tutor | This is normal in the physics lab. Connect through **Settings** to enable AI controls. |
| Qwen is installed, but the site cannot connect | Start the Windows launcher on the same PC. Use the official website, allow its popup and keep the approval window open. Check the port under **Setup and downloads**. |
| The launcher opens port 4319 | An earlier Physink version may be running on 4317. Use the address printed by the launcher and choose the matching port on the website. |
| The model is missing or slow | Check **Manage local models → Verify & repair**. The first connection loads the model into memory. You can continue drawing while it loads. |
| The drawing looks wrong | Separate overlapping outlines, check the scale and review labels, fixed bodies and link endpoints. Use **Trace again** offline or **Analyze again** while connected. |
| A saved project is missing | Return to the original browser profile, site and port. Transfer between them with JSON export and import. |
| Old controls still appear | Close other Physink tabs, reopen the current address and refresh after the updated service worker installs. |

## More resources

- [Live editor and classroom activities](docs/Editor.md) · [AI setup and data flow](docs/AI.md)
- [Hackathon presenter notes](docs/Hackathon.md) · [Printable demo handout](docs/Physink%20Demo.pdf)
- [Architecture and assumptions](docs/Architecture.md) · [Development notes](docs/Development.md)
- [Third-party components and hashes](docs/Components.md) · [llama.cpp license](docs/llama.cpp-MIT.txt)
