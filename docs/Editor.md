# Physink live studio

**Draw it. Simulate it. Understand it.**

## First five minutes

1. Choose **Start drawing**. Sketch a ball above the hatched line or use **Circle**. The top edge of the hatching is the collision surface. A new drawing starts at 0 m. Select the surface, drag it vertically or choose a finite width and drag its ends. Use **Advanced → Add platform** to build a staircase.
2. Select a shape and open **Physics body**. Set a mass and an initial velocity. Select **Live** to see a sketch move while you continue drawing. Use **Simulate** for an interpretation and review before running. The sketch remains editable in **Draw** and **Split**.
3. Enable **Grab and throw** during live playback, move a dynamic body, then release it. Choose **Select** for direct editing. Select a body to apply an impulse or freeze it in place. Play, pause and step are distinct controls. A step advances 1/120 s.
4. With AI connected, press **Ctrl+K**. Type `Calculate the weight of @` and pick a disc. A mass of 4 kg in Earth gravity with gravity scale 1 gives 39.24 N. Predict the Moon result before asking `What if we use Moon gravity?`. The second experiment has a weight of 6.48 N. What changes in flight? What stays the same?
5. Choose **Restart** to restore the start pose. **Save current state as start** makes the measured pose, velocities, rope nodes and water state the starting conditions for a future run. Save the project locally. **Examples → Saved** reopens it after a browser restart.

**Beginner** and **Advanced** change the controls shown. Both use the same document. On narrow screens, use the panel button to reveal the inspector. Choose language and theme in **Settings**.

## Try three predictions

Open **Examples → Labs**. Download the [lab sheet](Physink-Classroom.pdf) for a shared computer lesson. Print page 1 for English or page 2 for Amharic. Page 3 contains the teacher notes. Hover over a card or reach it using Tab for a calculated preview. The three labs work offline. Choose **Play** for a fixed trial. Choose **Live** for interventions. A shortcut from a trial to Live continues the current motion.

### Float or sink?

Both blocks have volume 0.010 m³. Their square cross-sections are 1 m by 1 m in a 1 cm slice. Fresh water has a density of 1,000 kg/m³. The wood has a mass of 6 kg and the aluminium a mass of 27 kg. The largest buoyant force on either block is 98.1 N. Compare that with weights of 58.86 N and 264.87 N on Earth.

Let the blocks fall. In Live, select the aluminium block and change **Physics body → Density** to 500 kg/m³. This models a much lighter material at fixed mass, so the displaced volume increases. The 2D outline stays the same. Which way does the block move? Undo the edit to compare.

### Two ropes, one load

Two 4 m ropes support a 2 kg load. Each anchor is 2.5 m sideways from the attachment on the load. First assume straight, massless ropes at rest. With θ measured from vertical, sin θ = 2.5 / 4 and 2 T cos θ = mg. That gives about 12.57 N per rope. Open **Equations** to compare the ideal prediction and the strongest span tension. The simulated ropes have mass, start slack and can pull much harder during sudden tightening. Try **Live**, select the left rope and choose **Cut rope**. Predict the direction of the swing. Pause and try **Reconnect** or **Undo**.

### Which settles first?

Both objects have mass 1.75 kg and both springs have stiffness 16 N/m. Only the damping ratio differs. Open **Graphs → Height**. Predict which trace will approach a steady value first. In equilibrium the spring extends by mg/k, or about 1.07 m, below its unloaded length of 2.2 m. The anchor is at 6.85 m, so the steady height is about 3.58 m. Damping changes how a mass gets there.

## Edit a scene

| Goal | Controls |
| --- | --- |
| Pick multiple objects | Select and Shift-click, or drag a selection rectangle on empty paper. Ctrl+A selects unlocked marks. Use the hierarchy to reach a thin or hidden object. |
| Refine ink | Use handles to resize or rotate. Use **Edit points** on supported strokes or polygons. Text, arrows, photos and freehand lines remain in the source. |
| Close a shape | Select open strokes that form one outline. Use **Join strokes** or Ctrl+J. The source strokes are retained for **Separate strokes** or Ctrl+Shift+J. Avoid self-intersections. |
| Organize | Ctrl+G groups the selection. Ctrl+Shift+G ungroups it. Appearance, stacking order and layer controls are independent of the solver. Hiding a layer alone leaves its physics active. |
| Build one rigid body | Select solids, choose **Merge rigid body**, then **Separate bodies** to split them again. A group remains editable without becoming one mechanical body. |
| Copy | Ctrl+D duplicates. Ctrl+C or Ctrl+X followed by Ctrl+V transfers a selection within the same studio tab, including to another drawing. Body IDs and any internal connections are remapped. The system clipboard receives an opaque reference. Keep the tab open. Image paste also works. |
| Change physics | Choose Dynamic for a moving body, Static for a support, Kinematic for prescribed motion, Sensor for overlap detection or Decorative for a purely visual shape. An open rail stays fixed. A rod or pivot in **Joints** models a support without adding a solid bar. |
| Inspect or constrain | Edit the transform and rotation pivot, then material, motion, force, torque and damping. Collision category and mask control which solids can touch. An unlocked object may still belong to a locked layer. |
| Undo | Ctrl+Z undoes an edit. Ctrl+Y redoes it. Applying several reviewed command operations counts as one edit. |
| Review | Use the hierarchy to select the world, a body, connection or water. Click **Simulate** to review and correct a new scene. **Analyze again** is a separate interpretation of the original drawing. |

Live playback retains a recent 20-second window for scrubbing. Seeking backward resumes from the chosen sample and discards the later branch. The local project stores the starting setup and editable ink. Save the current state as a new start to preserve a particular live pose. A restored state can differ by contact-solver roundoff because the engine reconstructs its contact caches. A recorded run is bounded to 1–20 seconds. What If compares reproducible recorded runs from the stored starting setup.

## Read a diagram from paper

Import a photo or draw a small measurement alongside a body. Try **5 kg** by a ball or **30°** by a ramp. Keep units separate from the object's outline. Choose **Simulate**. Open **Original** to inspect the source with a magnifier. Click to toggle magnification. The arrow keys move the magnified area. Return to **Traced outlines** to edit shapes. Select a **Labels read** chip in review to inspect the proposed value and target. Confirm or correct the measurement. A typed label takes priority. Use an arrow for a directed velocity or force. If the reader cannot find an arrow, choose the direction in degrees before applying the label. A positive angle turns counterclockwise from the right. **Ignore this reading** removes the contribution of an estimate. Reassigning a label restores its earlier target unless you already changed that field manually.

Local reading is limited to separated numbers with kg, °, N or m/s and simple geometry. The photo reader can correct some page tilt and shadows. Keep the full page in view when possible. A photo is still one image in the drawing, with separately editable physical objects in review. The application preserves the image and original ink.

## The command bar and tutor

Choose an engine in **Settings** to show the command bar below the drawing and simulation. The bar and Tutor disappear on disconnect. Use Ctrl+K to focus, Enter to send, Shift+Enter for a second line, and Escape to dismiss or cancel. Expand it to choose **Auto**, **Edit**, **Calculate** or **Explain**. The lightbulb offers contextual examples. Selection chips show the intended subjects. Remove a chip or type @ for named targets. The arrows and Tab navigate suggestions.

Try these with the corresponding objects in the scene.

| Request | What to check |
| --- | --- |
| `Add another ball twice as heavy.` | The original stays in place. The copy has a new ID. |
| `Connect these two objects with a rope.` | Shift-select the endpoints first. Check the anchors in the inspector. |
| `Make the rope longer.` | The selected or recent rope is extended. |
| `Add water at the bottom.` | Run Live. Add a wood block and a steel block and compare their depths. |
| `Show the forces.` | Look for the net-force overlay. |
| `Set playback speed to 0.5x` | Elapsed simulation time advances at half speed. |
| `Check my setup` | Check for a disabled layer, locked rotation, missing support or broken connection. |
| `ስበትን ግማሽ አድርግ` | Review the new value before applying half the current gravity. |
| `የ @B1 ክብደት አስላ` | Show the weight using the body's mass and gravity. |

Check highlighted objects with **Before** and **After** and read the proposed numerical changes. **Edit request** lets you revise them without applying. **Cancel** leaves the simulation untouched. **Apply changes** commits one undoable action. In What If, the bar targets A. A new comparison request proposes a change for B. Keep B as a separate project to continue with that version.

**Local controls** use a limited phrase parser and the physics engine. The offline tutor covers standard questions and measurements. Open-ended interpretation and tutoring require a connected engine. An online request can send the instructions, scene geometry, selection, recent exchanges and measurements to the chosen provider. Image interpretation sends the selected sketch or photograph. A follow-up edit uses geometry and readings, without attaching the image again. Clear personal details from photos and labels first. Changing provider clears the conversational context. A draft is not sent just because an engine changed.

## Connections and 2D assumptions

The laboratory uses metres, seconds, kilograms and radians internally for motion. Positive y is up. The inspector displays orientation in degrees. The pivot controls rotation edits. The solver determines mass properties from geometry, assigned mass and optional inertia. In a planar teaching model, a drawn disc rotates like a disc. The textbook rolling example explicitly uses a solid sphere.

| Connection | Model |
| --- | --- |
| Weld | Holds relative pose. |
| Pivot or hinge | Makes two local anchor points coincide and allows rotation. |
| Rod or distance | Maintains endpoint spacing, with optional travel limits on a distance connection. |
| Slider | Allows relative translation along a specified axis. |
| Motor | Drives a rotation toward a target rate with limited torque. |
| Pulley | An ideal fixed guide system with constant length A + ratio × length B. Use two different bodies below the guide points. |
| Rope | Tension only. A single segment is a direct maximum-distance constraint. Multiple segments add discrete masses and allow sag, slack, stretch and damping. Collision uses small beads, so a very thin feature can pass between beads. Cut a segment, specify a breaking load or reconnect in the inspector. |
| Linear spring | Rest length, stiffness, preload and damping. Extension responds to positive displacement. Compression responds to negative displacement. Both responds in either direction. Travel limits restrict the range. Coil count controls the illustration. |
| Torsion spring | Relative angle replaces extension. Stiffness is in N·m/rad. A rest angle and preload set the neutral pose. |

An undamped linear spring uses stored energy ½ k x² for its active displacement x. A torsion spring uses radians. Preload shifts the neutral point. The integrator uses bounded substeps for stiff springs. A very light load, high stiffness or fast impact is sensitive to timestep and geometry. Inspect the simulated forces and test a smaller step in the model tests before using an extreme result. Breaking loads are estimated from step reactions. No material fatigue or fracture propagation is simulated.

## Water experiment

Drag a water region or use **Add water**. A particle region can have rigid side and bottom walls and an open top. Turn off tank walls to pour onto other surfaces. Place an emitter or drain, change viscosity and density, and try splash or pour during playback. Use particle view to see the samples directly. A simpler bath region approximates a prescribed fluid field.

The free surface uses position-based particles, local neighbor pressure corrections, viscosity and collision projection. Fluid drag exchanges opposite impulses between a moving body and nearby water. Buoyancy uses an estimated immersed fraction of the outline and displaced volume equal to mass divided by object density. For a submerged body, the upward force is fluid density × gravity × displaced volume. Wood can float and steel can sink even with the same visible outline. A 1 cm slice sets water particle mass. Volume controls use cross-sectional area per second in the planar view. Gravity, tank walls and flow can supply external momentum.

Eco, Standard and Fine target 138, 320 and 640 samples per full region, with a shared budget and additional capacity for pouring. Very narrow features can leak between samples. Very fast particles are speed-limited for stability. Separate water regions maintain separate particle sets. They do not exchange pressure or mix. Buoyancy near splashes and partially submerged corners is approximate. Graphs report the tracked rigid bodies. Fluid heat, detailed turbulence and all water energy are outside this model. Use this model for comparisons and school mechanics. Engineering design requires more detailed validation.