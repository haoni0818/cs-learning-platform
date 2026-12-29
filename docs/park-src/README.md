# Class park

This directory builds the self-contained [park page](../class-park.html). With Node.js 22 or later run `npm ci --ignore-scripts` and `npm run build` here. The build bundles Three.js, the scene, a generated Solstice orrery and a small subset of [Kenney Nature Kit 2.1](https://kenney.nl/assets/nature-kit) under [CC0](KENNEY-LICENSE.txt). The original geometry for the greenhouse, footbridge, flower bed and orrery, the leaf textures and the stream shader are created locally. The Three.js licence is embedded in the output. No generator uses student data.

## Modes

- Signed-in students open **Class park** from the learning site. The host page supplies the authenticated course and a limited view of the class. The park script sends back only a built-in object key. Classmates can see the chosen nickname, illustration, optional GitHub handle and park object. Teachers can confirm GitHub ownership in **Community** after checking the student's account independently. The app does not use GitHub as a sign-in provider.
- The class site keeps the bench, flower bed and brass orrery in the original collection. A student's first new addition occupies a unique spot in that class. The profile and the spot are saved in one Firestore commit. A student can change their profile without losing the spot. Existing preview tabs have no persistent owner information. Students can recreate an earlier selection by choosing the same available object in their own class.
- Opening the sample file directly or using a preview account does not grant class access. GLB previews stay on the device.

- `python docs/park_preview.py` from the repository root serves a temporary seven-seat local demo at [port 18056](http://127.0.0.1:18056/). It recognises a small vocabulary of ready-made objects. The browser sends only the object key, seat and revision. No API key is involved. Opening the file directly runs the same demo without synchronisation.
- Start [the disposable home preview](../../HANDOFF.md) on port 18057 and open [the park](http://127.0.0.1:18057/park) or [the teacher queue](http://127.0.0.1:18057/park?view=teacher). This is a simulated identity environment with a temporary database. Anyone at that computer can switch roles. Never expose the home preview to a network.
- Add `?example=1` to the student view to see the original brass orrery through the actual asset loader. This does not claim a spot or record progress.

## Contribution flow

Thirty distinct passing Chapter 1 checks unlock one idea. The local teacher can decline it to reopen the opportunity. Students see only published models. A teacher can create a separate, anonymous art brief in [Park Studio](../MESHY.md) or supply an original static model. Publishing requires reviewing the model locally first. Hiding an exhibit removes the shared bytes and frees its display slot. It preserves the original reward claim. Republish a hidden idea by supplying the reviewed file again.

Use a single uncompressed GLB 2.0 with any PNG or JPEG images embedded in its buffer, no external references. Local inspection permits 40 MiB. The shared pilot caps each GLB at 12 MiB, with seven display positions. Aim for 25,000 triangles and 2K textures. Treat model metadata, visible markings and displayed text as part of the teacher review. The browser loader has additional geometry and texture limits. The server checks file structure but does not replace a content review or a production asset processing pipeline.

The separate GLB pilot has no production routes or permanent migration. Before a school rollout of uploaded models, establish staff identity, classroom scope, moderation, retention, per-device model budgets and approved asset processing. Complete the remaining chapter receipts before enabling additional rewards.
