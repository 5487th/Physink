# Physink · AIGen Hackathon 2026, Ethiopia

**Draw it. Simulate it. Understand it.**

## Project description

A teacher draws a hillside and two marbles. A student wonders whether the smaller one will catch the larger one. Testing that prediction in class takes a ramp, marbles, enough space and time to repeat the experiment. Physink lets a class start with the drawing they already have.

Students sketch with a mouse, pen or finger, import a notebook diagram or describe an experiment. Physink traces outlines and connects them into an editable world of moving and fixed bodies. An offline notebook reader can recover shapes and some handwritten measurements. Optional AI can suggest a layout and answer follow-up questions. Students check those assumptions, then a local physics engine calculates collisions, rotation, forces and energy. Change a single variable and watch two versions on the same clock.

English and Amharic controls, bundled fonts, local saving, an offline guide and fifteen ready-to-open experiments make a lesson possible without internet or an account. The class can test a prediction on screen, then compare the result with a real experiment when equipment is available.

## 90-second demonstration

Launch Physink, choose **Start drawing**. Start with a blank canvas and the drawing guide visible. The timing below works offline. To show the installed model, choose **Local AI → Connect and continue** before the timer and choose **Review now without AI** if needed.

| Time | Action and spoken words |
| --- | --- |
| 0–12 s | **Choose Open marble sketch.** “How many blocks can two marbles knock down? In a classroom with limited lab equipment, we can start with something every physics teacher uses. A drawing.” |
| 12–24 s | **Draw a circle above the hillside. Point to Live trace.** “These are editable strokes. Watch the count change when I draw one more marble. Every closed shape can become a body.” |
| 24–37 s | **Click Simulate and select the new disc.** “Physink traces the shapes. AI can read labels and suggest a layout. We check the masses, fix the ramp in place and decide what can move.” |
| 37–50 s | **Set a mass, press Enter, then Run experiment.** “The solver calculates gravity, friction and collisions. The marbles roll, hit each other and push the blocks. The hanging shape stretches a spring.” |
| 50–63 s | **Pause. Open Graphs, then Equations.** “Here is the measured speed. A sudden change tells us when a collision happened. We can check the force from the change in velocity.” |
| 63–78 s | **Close Graphs. Select What if? and press Play.** “Let’s repeat the same experiment on the Moon. Which set of blocks falls first? The clock is shared, so we can compare the timing directly.” |
| 78–90 s | **Switch to Amharic. Show Examples → Saved.** “The class can revisit the experiment in Amharic, change one assumption and test another prediction. The drawing and its measurements stay available offline.” |

The demo uses a set of rough strokes recorded during testing. The starting scene has two discs, five upright blocks, a spring-mounted polygon, a rail and a ramp. A spring is a connection. Drawing one extra disc makes eleven bodies. Avoid overlapping the new circle with an existing body. Use **Restart** to reposition it. **Examples → Import JSON** can also reopen the reviewed [ten-body scene](Marble%20cascade.json) or [original sketch](Marble%20cascade%20sketch.json).

### Show the notebook reader

Stay offline. Create a new drawing and import [the notebook PNG](Notebook%20ramp.png) with the image tool. Select **Simulate**. Toggle **Original**, magnify the handwritten labels and return to **Traced outlines**. Review the proposed 5 kg and 30° labels, correct any estimates and run the experiment. In Split view, point out that the photograph stays beside the physical scene.

### Optional AI check

In a separate run, connect the installed Qwen model and analyze the same diagram again. The handwritten target values are 5 kg and 30°. Compare the proposed values and estimated geometry with the original. Correct any omissions before running. Acknowledge recognition uncertainty. The personal and school online connections were tested with development fixtures only. For a group demonstration, use the calculated guide or the installed on-device model.


### A second demonstration for judges

If a judge asks whether Physink chooses from a list, start a new drawing. Draw an uneven triangle, two circles and a rectangle. Press **Live**. Add another obstacle while the balls are moving. Erase it and undo. Show the shape names and actual positions in **Objects & layers**. The solver uses the new geometry and its measured state.

1. Select a disc. Press Ctrl+K and ask `Set its mass to 4 kg`. Review and apply. Ask `Calculate its weight`. With Earth gravity and a gravity scale of one, the weight is 39.24 N.
2. Ask for a prediction. Enter `What if we use Moon gravity?` and review the change to B. The mass stays 4 kg. The weight becomes 6.48 N. Watch the time to first floor contact.
3. Undo to return to the original. In **Advanced**, add water. Choose a wood block and a steel block, or change one block's material and restart. Watch the free surface and compare the fraction immersed. Mention that the 2D fluid solver approximates pressure and displacement.
4. Save the current state as a new start. Reopen the experiment from **Examples → Saved**. No internet connection is needed for the calculation or for these local commands.


### Three quick experiments without internet

Open **Examples → Labs**. Use **Lab sheet · PDF** to show the [English and Amharic activities](Physink-Classroom.pdf). Print the student pages separately from the teacher key. Ask students to predict the outcome before pressing **Play**. Each card opens a working scene they can change in **Live**.

- **Float or sink?** Show the two equal-volume blocks. Once the aluminium settles, select it and change **Density** to 500 kg/m³. Its mass stays fixed as its effective displaced volume increases. Compare the resulting motion with **Equations**.
- **Two ropes, one load** Pause after both supports tighten. Compare the ideal static tension with the measured tension. In Live, select the left rope, choose **Cut rope** and watch the swing. Undo to restore the connection.
- **Which settles first?** Choose **Graphs → Height**. Point out the matching masses and spring stiffnesses. Ask why the curves settle at different rates and whether the final heights should agree.
