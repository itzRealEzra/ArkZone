# Original Live2D lobby character

## Art direction
Use the red-and-black costume sheet as mood reference, not as a game asset. Create an original Tidewatch harbor officer with a distinct silhouette, face, costume and iconography. Keep the unapproved reference and work-in-progress artwork out of the public build.

## Genuine Cubism workflow
1. Approve a neutral pose concept before cutting production parts. Prepare a layered PSD with separate face and underpainted ears, front/back hair, independent brows, iris, white and lids, mouth forms, torso and mantle sections.
2. Import the PSD into Cubism Editor. Mesh the layers, set up warp/rotation deformers and rig blink, eye tracking, head turn, breathing and mantle motion; retain the editable CMO3.
3. Export MOC3, MODEL3 JSON and a texture atlas, plus physics and idle animation as needed. Validate in Cubism Viewer and confirm the intended runtime redistribution terms before putting any Cubism Core on the public site.
4. Mount an official Cubism Web canvas within the logical landscape scene, verify transparent compositing, iPhone viewport changes, and reduced-motion behavior. The active game view must fall back to the background without a fake rig if the model is unavailable.

The concept artwork is not a rig. Neither the old Three.js portrait nor a static image is shipped as Live2D.

References: [Cubism export](https://docs.live2d.com/en/cubism-editor-manual/export-moc3-motion3-files/) · [Cubism Web models](https://docs.live2d.com/en/cubism-sdk-manual/model-web/) · [Cubism SDK licensing](https://www.live2d.com/en/sdk/license/).
