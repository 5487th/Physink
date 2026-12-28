# Verification

Tested locally on Windows with Node.js 24.18.0, npm 11.16.0, installed Google Chrome and Playwright. All sample drawings and project files were created for testing. No user credentials were used.

## Automated tests

| Check | Coverage |
| --- | --- |
| TypeScript and production build | Strict type checking, Vite application build, offline cache generation |
| Automated unit tests | Mechanics, boundary cases, strict and incomplete response fixtures, unknown project fields, typed overrides, comparisons of geometry and AI, bounded bilingual commands |
| Browser workflow | New project, irregular strokes, shapes, brush and snap, move, erase, duplicate, undo, redo, zoom, pan, text, clear, upload, paste, drop and PNG export |
| Synthetic photo tests | Tilted ruled paper with uneven light, transparent PNG, JPEG and white chalk diagrams. Three blocks, two discs and a sloping rail in a separate image. Simulated upload, review, playback and stepping for each |
| Drawn multi-body simulation | Ten bodies and one spring created from 13 marks. Checked visible movement, domino impacts, property and connection changes, 8,410 CSV rows for a seven-second run, graphs, both image exports and offline reopening |
| Live drawing rehearsal | Added a freehand third disc to the ten-body sketch, changed the shape and mass, inspected its energy and confirmed 961 samples for the new body in CSV. Switched to Amharic with 22 rendered bodies across two runs, then added a fourth disc and checked the previous mass |
| Capacity | 32 bodies, 24 springs, 20 seconds, four mass changes before settling on 2.1 kg and 76,832 finite CSV rows. Confirmed the final body and mass, live limits and second graph series |
| Worker transport | A real transfer detaches the original numeric buffer. All unpacked frames and summary values must exactly equal the reference run. Rapid edits and simultaneous A/B playback use the same worker code |
| Offline guide | Blank startup, rough ramp and ball, mass, calculated gravity change, explicit Apply, real numerical graph, offline reload, Moon command and a ten-body worker. No browser POST during the test |
| Personal online provider | Development fixtures with local AI disabled. Tested invalid and expired access, model selection, image and vector submission, two tabs in the same browser, editable scene, malformed output, free daily limit, network failure, abort, tutor, disconnect and credential exclusion from logs, documents, browser storage, cookies and exports |
| School provider | Isolated development fixtures cover explicit provider selection, authority checks, quota and network errors, session isolation, selected-body tutor adjustments, image transport, automatic trace availability and credential sentinel checks |
| Engine switch | Routed a rough drawing from an isolated online development fixture to real loopback Qwen and back. Checked the key field was empty on return and no automatic diagram request occurred |
| Windows Lite archive | Extracted and started the archive on the test port with file access restricted to the extracted copy. Ran model-free drawing, graphs, guide, cached reload and the interactive marble demo. Separately tested the online provider contract in the extracted copy with no external requests |
| Input devices | Emulated touch and pen, mouse transformations, resize, rotation and simulation view selection |
| Library and analysis | All 12 starters, playback, stepping, fullscreen, speed and time, physical properties, all 11 plot quantities, multiple bodies, graph tooltips and resize, equation rendering |
| Local data | Autosave, reopen, duplicate, rename, delete, CSV, JSON round trip, invalid import, drawing PNG, simulation PNG, split PNG and offline reload after cache installation |
| What If | Synchronized A/B motion, Earth and Moon numerical comparison, fit and shared scales, calculated explanation and preserving B as a new experiment |
| Responsive layout | Automated measurements at 12 screen sizes across welcome, simulation, Amharic, comparison, comparison with graphs, draw, review, split, library and settings |
| Accessibility | axe-core automated checks for WCAG 2.0 and 2.1 A and AA tags on 31 sampled studio views, including the trace, review, shape editor, force controls, links, world settings, live bodies, guide, graph and formulas. Manual review of screenshots. This is not accessibility certification |
| Local API | Host and origin filtering, malformed requests, remote-image URL rejection, response validation, cancellation, concurrent-request rejection, reconnect, disconnect and model shutdown |
| Supply chain | Verified SHA-256 hashes for model, vision projector and inference archive. npm audit reported zero known vulnerabilities during this session |

Run `node tools/verify.mjs` to check installed files and the model hashes again. Run the commands in the README for independent browser and numerical verification. Tests write visual evidence under `qa`. Any screenshots there are generated examples, never an API-key form.

## Numerical references

| Test | Expected result |
| --- | --- |
| Free fall from 20 m at 10 m/s² | Impact at 2 s. Height after 1 s equals 15 m |
| Projectile at 20 m/s, 45°, g = 10 m/s² | Range 40 m. Peak height 10 m. Flight time 2√2 s |
| Simple pendulum, 3 m, 2° | Quarter-turn crossing and opposite angle agree with the small-angle limit within sample tolerance. The 80° swing has a longer period |
| Spring, k = 4 N/m, m = 1 kg, displacement 2 m | Equilibrium at π/4 s and opposite extreme at π/2 s |
| Two masses at restitution 0, 0.5 and 1 | Momentum invariant, relative speed scales with restitution, elastic kinetic energy conserved |
| Ramp at 30°, g = 10 m/s², no sliding friction | 10 m slide takes 2 s. No-slip solid sphere acceleration is 25/7 m/s² |
| Atwood machine with 4 kg and 1 kg at g = 10 m/s² | Heavier body accelerates downward at 6 m/s² |
| Circle, radius 4 m at 6 m/s | Radial acceleration 9 m/s² |
| Balanced beam with masses 2 kg and 3 kg on 3 m and 2 m arms | Zero angular displacement from a horizontal release |

For Schoolyard free kick on Earth the range is 32.53 m, peak height 6.82 m and flight time 2.36 s. With only gravity changed to the lunar preset, the corresponding values are 196.96 m, 41.32 m and 14.28 s. Differences use unrounded values.

## Browser performance

The recorded ten-body run on this computer took 1.735 seconds from choosing **Run experiment** to pausing after the first results. Chrome reported one 61 ms main-thread task during opening and no tasks over 50 ms while editing three masses or running the synchronized comparison in this pass. These measurements include the browser and automated input. They vary with system load and scene complexity.

## Additional numerical checks

The Planck tests compare independent free-flight bodies against analytical positions within one step, conserve momentum across elastic and partially inelastic collisions, check fixed pivots and rod lengths, preserve concave contours and verify the inertia of a uniform disc. A 1 kg mass attached to a 4 N/m spring begins 1 m from equilibrium. The undamped displacement tracks cos(2t) within 0.00015 m across four seconds. The energy remains within 0.00016 J of the exact 2 J in this test.

A 30° incline test measures the change in speed for a freely sliding block and a rolling uniform disc. The expected accelerations at g = 9.81 m/s² are 4.905 and 3.27 m/s². Both agree to within 0.045 m/s². A drawn pendulum with a 3 m rod released at 0.04 radians passes its lowest point within 0.009 s of the small-angle prediction.

For the added 3.5 kg marble at 1512 × 900, the measured centre height moved from 8.2312 m to 6.9845 m in the first half-second. The analytical fall is 1.22625 m. The sampled fall is 1.24669 m. The 0.02044 m difference is the expected position error from semi-implicit integration at 120 Hz. Different drawings will give different initial positions and contact times.

## AI evidence and limits

The real local model read the typed-label freehand ramp, the same sketch reimported as a PNG, a pendulum without labels, and an image with freehand numerals. In the rerun, the handwritten notebook image yielded 5 kg and 30°. A second, reimported drawing yielded 5 kg but missed the angle. The pendulum observation identified the apparatus while the raw model represented its string as a rail. The traced line and disc provided the pendulum connection in the review. Low confidence still requires review. A typed drop was initially classified as a projectile by the local model. Independent text cues changed the proposed template to free fall. Tests check both the raw boundary and the resulting editable suggestion.

Open-ended tutor inference was tested in English. The bilingual calculated guide was checked in Amharic. The half-gravity command produced a proposal of 4.905 m/s², which was applied through the UI. An Earth–Moon comparison was verified against both runs. Unrestricted generative Amharic quality is unverified. The live model was local Qwen3.5. Both Hack Club AI and school Mistral responses were isolated development fixtures. Authorized live online testing remains outstanding. No Gemini credentials were used.

Images were synthetic hand-drawn test cases generated from irregular pointer paths. No physical notebook camera, real touch device or physical pen was available in this test session. Automated scans cannot establish usability for every learner or cover every input combination.


## Editor release verification on 28 December 2026

I built the studio with `npm run build`, started **Start Physink.bat**, and used a separate Chrome profile to exercise the production build on 127.0.0.1 port 4317. The ground test measured the top of the drawn platform against the contact height. A dropped disc came to rest at 2.00565 m on a nominal 2 m surface, within the solver's contact tolerance. I moved and resized the ground, deleted it, and checked the same disc fell past the previous surface with vertical speed below −10 m/s. The same test suite exercised undo and deletion.

The production run covered live creation and erasure, multi-select, joining, grouping, compounds, locking, hiding, layers, vertex editing, drag and throw, impulses, release, checkpoint, copy and paste, persistent projects, mobile inspector, joint changes, breaking and reconnecting, and the particle controls. The 223-particle run recorded 97 redraws in 1.606 seconds on this machine. That measures redraws in this scene. It is not a device-independent frame rate guarantee. The command tests exercised selection, mentions, follow-ups, revised proposals, dismissal, undo, redo, English and Amharic, a 4 kg weight calculation at 9.81 m/s², playback and synchronized comparisons.

The first editor build also passed 83 numerical and validation tests, 12 viewport configurations across 20 interface states, and automated axe checks in 31 states. Axe catches a subset of accessibility issues. Keyboard and touch checks supplement this coverage. The full studio has not undergone an independent accessibility audit. The real local CPU model completed a five-command sequence covering copy, connection, extension, friction and water. In a subsequent test of handwritten labels, Qwen read 5 kg and missed 30° on the notebook. Recognition can vary. Keep measurement review enabled and use the inspector to correct omissions.

Run `npm run test:editor`, `npm run test:commands`, `npm run test:a11y` and `npm run e2e` separately on port 4318. Tests use isolated projects. The local AI test needs installed weights and a compatible CPU.

### Follow-up numerical verification

The expanded suite passed 118 TypeScript tests. Additional checks cover unilateral spring and torsion equations, fully submerged buoyancy, the difference between a sensor and a moving body, tiny drag and gravity, and per-object travel when the fixed platform is the first entry. Long-chart tests inserted isolated positive and negative acceleration peaks into independent test series and confirmed that chart compression retained both series’ extrema and excluded future samples. CSV keeps the full sample history available for a run.

A separate Chrome test drew a circle using the shape tool and a second irregular circle in pencil across the ground. The circle tool placed the first at the boundary when released. The second retained its exact authored points in Draw. Live displayed its stroke edge at 391 pixels with the contact line at 389 pixels. Leaving Live restored the original drawing. I tested calibration against exported and reloaded geometry and checked that a locked part could not be changed from the review inspector.

### Guided labs and measurements

I checked **Examples → Labs** at desktop and narrow widths, including a 320 px Amharic view. The solver preview, playback, Live, labels, graph selection, save, JSON export and reopening ran in Chrome. I changed the density of the sinking body, undid the change, cut and reconnected a support and displayed the two spring heights. I checked text bounding boxes against the SVG arrow shafts. The expanded axe run included the Labs tab for 32 interface states.

- Both blocks start with 0.010 m³ of displaced volume when fully immersed. After 4 seconds their centre heights were approximately 2.57 m for wood and 0.52 m for aluminium. In a separate check I let the blocks drop for two seconds and then reduced the density of the heavy block to 500 kg/m³. Spray lifted by the block had caused false upward pressure. After filtering isolated drops, that trial peaked at 4.08 m and settled near the surface. The regression test checks both peak and settling height.
- Two symmetric ropes holding a 2 kg load would each carry about 12.57 N in the ideal massless case. The largest simulated span load at 6 seconds was 13.13 N with each rope set to 0.06 kg. I verified the load started with slack and swung sideways after one connection was cut.
- At 7 seconds the lightly damped mass had height 4.08 m. The mass with stronger damping had height 3.57 m, close to the predicted equilibrium of 3.58 m. Both springs initially stored 40.5 J.
- Additional command tests covered objects named like reserved scene tokens and an intact mixed selection of 32 bodies, one joint, ground and world. No numerical operation is applied on the basis of a model response alone.

## Offline recognition and review

In the Windows Chrome test run, the old TypeScript tracer and new worker received the same decoded pixels. I used three seeded variations of fourteen synthetic cases each. Cases included irregular outlines, a rotated page, uneven illumination, paper rules, a grid, white chalk, faint ink, several objects, perspective and an empty page. Exact here means the expected number of objects of each shape class. It does not measure pixel-perfect geometry or arbitrary handwriting.

| Pipeline | Exact class counts | Expected objects found | Missed | Extra | Median / p90 processing time |
| --- | --- | --- | --- | --- | --- |
| Earlier TypeScript tracer | 18 of 42 | 73 of 114 | 41 | 164 | 207 / 269 ms |
| OpenCV worker with fallback | 42 of 42 | 114 of 114 | 0 | 0 | 366 / 713 ms |

OpenCV produced outlines for 39 images. Three blank pages used the empty-result fallback. Worker initialization on the first page took 395 ms, measured separately. Times exclude browser decode, upload and review. These are test cases used during development on this PC. The new reader used more time and recognized more of these shapes. This comparison cannot establish real-world accuracy.

To repeat the benchmark in PowerShell, set `$env:PHYSINK_SCAN_REPEATS='3'` for the test process and run `npm.cmd run test:recognition`. The report goes to `qa/scan-results.json`. One pass is the default. `tests/scanoffline.mjs` checks a cached reload without internet, verifies no remote assets or AI submissions, and deliberately blocks WebAssembly in another profile to exercise the fallback.

The worker read all 28 expected measurements in twelve focused fixtures. Six use the notebook handwriting, four use rendered fonts, and two are negative controls. Separate Chrome workflows loaded editable handwritten strokes and a notebook PNG, compared the original and traced views, used keyboard magnification, and tested an explicit 8 kg input taking precedence over the detected 5 kg. I rejected an out-of-range value, applied 7.5 kg, dismissed the reading and confirmed the updated value again. Both the original pen paths and the input image remained intact. A separate image test changed the target of a mass, entered a 15 N force pointing up and a 20 m/s initial velocity pointing left, then checked the exported components.

### Local updates

In a disposable Chrome profile I installed the service worker on a loopback server and loaded one optional reader asset. The test applied two successive versions, verified earlier and current browser code could still be requested offline and deliberately returned an error for a required file on the third update. The previous page still reopened offline. The asset was fetched once and an unused asset stayed unloaded. Neither a submitted request nor the status reply appeared in Cache Storage. I separately compared the downloaded three-page classroom PDF with the source file and loaded it again without a network connection.

## Optional AI, model management and archives

- Local inference used the installed Qwen3.5 2B CPU model. A later handwritten notebook run with the new hints found both 5 kg and 30°. In an extracted Full copy the raw model also read those values, but described the ball as a block. A text-only task requesting two balls and a block above a ramp plus a platform returned an incomplete raw layout. The application reconciled it to the five explicitly named objects. The tests check the final geometry separately from model output.
- I checked only [public model metadata](https://docs.ai.hackclub.com/api/get-models.html) on Hack Club AI without sending a key, image or question. The catalog returned 526 entries on 28 December 2026. The production selector found `qwen/qwen3-vl-30b-a3b-instruct` with reported image input and structured response support. Availability changes. The personal and school authentication and generation paths used isolated development fixtures. Deliberate invalid credentials, exhausted allowance, incompatible models, malformed data and network failures generate expected error statuses in those tests. No authorized live online connection was available. Tests used generated sentinels and checked that no credential reached browser storage, exported projects, logs, or a second tab. Oversized streams and accidental credential echoes are rejected.
- The installer used a disposable set of small files and an injected test transport. No actual model file was overwritten during these tests. The browser exercised availability, user-initiated download, measured speed, ETA, pause, reload, range resumption, continued drawing, cancellation, connection loss, checksum failure, verification, repair, removal and reinstall. Separate tests covered server restart, invalid redirects, incomplete responses, junctions and retention of modified files. I checked publisher response headers for the pinned downloads and verified the actual installed model, projector and runtime against their hashes. A separate full-size install used the actual weights, projector and publisher ZIP through a read-only file transport. It paused after 40,370,176 bytes, restarted the manager, resumed by range, extracted the CPU runtime, verified 2,000,836,829 installed bytes, checked repair without retransmission and removed only the test installation. I did not perform a fresh 1.98 GB internet installation through the manager.
- I extracted each edition into a new test directory, inspected ZIP entry types and paths, verified the per-file manifest, and limited the test server's file access to the extracted installation. Both ran the drawing lab, a dynamic eleven-body demonstration, local photo tracing, measurement review, live editing and commands. Full also ran the included CPU inference program with explicit child process permission. Lite passed the isolated download-manager tests without model files. Browser tests used a separate profile on port 4318. The intended student URL stays on port 4317.
