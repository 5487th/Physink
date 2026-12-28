# Physink connections

On the web, choose **Start drawing** or **Explore examples** for the physics lab. Use drawings, measurements, graphs and equations without a model. The bottom command bar, suggestions, Tutor and AI badge appear only while you have an active connection. Open **Settings** to connect later without losing your drawing.

## Use your PC’s Qwen from the website

1. Start **Start Physink.bat** on the same PC as your browser. Keep the Windows app running. If Qwen is already installed, skip the download.
2. Open [physink.vercel.app](https://physink.vercel.app) and choose **Local AI → Connect to this PC**. Inside a project, open **Settings → Local AI**.
3. Check the local approval window for **physink.vercel.app**. Select **Allow this tab**. Leave the window open and return to the website. Loading Qwen can take a minute.
4. Close the approval window or select **Disconnect** to end the link for this tab. After 15 minutes without an AI request, pair again. A model used by other local sessions can continue running.

Physink pairs one browser tab with one local window. It sends sketches, questions and edit requests over a private browser message channel. The Windows app runs Qwen on this PC and returns the result to the requesting tab. These requests do not pass through the hosted API. The website cannot manage model files. Closing, refreshing or navigating away from either page ends the link. The drawing stays in the original browser’s storage.

**First install or update.** Open **Local AI → Setup and downloads** for the Windows Lite ZIP and optional manual downloads. If updating an older installation, close its launcher, extract the ZIP and copy the new `dist` folder into your existing Physink folder. Keep your `models` and `tools` folders. Start the launcher again. For a new installation choose **Local AI → Download and install** in the Windows app. If the launcher uses 4319, choose that port under **Setup and downloads** on the website.

If the approval window does not appear, check that the launcher is running and that your browser allows pop-ups for the official website. Other domains, including preview deployments, cannot pair. You can also use the Windows app directly.

## Online account

**Hack Club AI** is optional. Use your own eligible account and review the [Hack Club rules and usage limits](https://docs.ai.hackclub.com/guide/rules.html). Your key passes through Physink’s HTTPS function. It uses a tab-specific encrypted HttpOnly cookie that expires after 15 idle minutes. Disconnect when you finish. No shared key is supplied.

## Windows app

Physink runs on this computer. Double-click **Start Physink.bat** and keep its console open. A normal launch uses [127.0.0.1 on port 4317](http://127.0.0.1:4317/). If a previous version is still running there, this version opens [port 4319](http://127.0.0.1:4319/). Each port has separate browser storage. Use **Export → Experiment · JSON** and **Examples → Import JSON** to copy a project between them.

## Start with a sketch

1. Choose **Local AI** to use this computer, **Cloud AI** for an authorized connection or **Continue without AI** for the offline tools. When Qwen is installed, the selector starts on Local AI unless an approved school Mistral connection is the online default. Opening the app does not start an AI session.
2. Choose a model. **Test connection** checks access. For cloud connections, choose **Use this engine** after testing. **Connect and continue** checks and enables the selected model in one step. The test never submits your drawing.
3. Draw a long slanted line down from a pivot and a circle centered on the lower end. Click **Simulate**. In the review, check that the bob has a rod and the upper end is fixed. Choose **Run experiment**. For a flexible link, draw with **Rope**. Try **Spring** to see stretching and recoil.
4. Pause the run. With AI connected, ask Tutor why the bob is fastest near the bottom. Use the command bar to request a change and review the proposal before applying it. The local physics engine calculates motion, measurements and graphs. Check AI interpretations, labels and explanations against the diagram and equations.
5. Click the AI badge in the toolbar or open **Settings**. **Change model** lets you select another approved model on the same service. Confirm with **Use model**. **Switch provider** ends the current session and keeps your project open. **Disconnect** returns to the physics lab. A switch never submits the existing drawing. To request a fresh interpretation, return to Draw and choose **Analyze again**.

## Connection options

- **Local Qwen** runs on this computer after you install the files. No account is needed.
- **Hack Club AI** uses a personal key and Qwen3 VL. On Windows, the local server keeps this key in memory for the current tab. Use only your own key.
- The original **Mistral** connection appears only in locally managed installations where access is configured. It is unavailable on the public site.

## Privacy and data flow

- A cloud vision request can include the submitted sketch or photo, handwriting, visible geometry and instructions. A text-only model gets text and locally traced geometry, without pixels. Commands and tutoring can send selections, scene information, measurements and recent conversation. Hack Club requests pass through OpenRouter to the model provider. Online services may retain data. Omit names, personal information and secrets.
- Sessions end after 15 idle minutes. Disconnect before leaving a shared device. Keep personal details and credentials out of prompts, drawings, and project names. Exports include original drawings and imported images.
- Partial model data stays on the local server. The studio shows response progress, then uses the validated result. Cancelling stops the request. A provider may already have received submitted data. Invalid output is rejected, and local tracing remains available. There is no automatic paid fallback.

## Local installation and recovery

**Local AI → Download and install** starts only on your request. A clean install transfers 1,976,858,103 bytes. Allow about 2.1 GB of free disk space, with 8 GB RAM recommended. Physink checks architecture, disk space and the [pinned components](Components.md), reuses matching files, verifies SHA-256 and starts llama.cpp on loopback. It checks both connectivity and a short inference. No Python, Ollama or manual runtime setup is required.

Keep using the studio during installation. **Manage local models** shows progress, speed and estimated remaining time. **Pause** preserves partial files across restarts. **Resume** or **Retry download** continues the transfer. **Cancel download** clears staged data. **Verify & repair** replaces only missing or damaged components. **Uninstall** requires confirmation and preserves user projects and modified files. Use Disconnect first if the model is running.

If the server cannot be reached, reopen the launcher and click **Retry** in the updated tab. The offline lab still supports drawing, photo tracing, springs, ropes, pendulums, live simulation, measurements, graphs, saved experiments and equations.
