# Player weapons

Kyle's Tripo swords, processed Dec 16, 2026: origin at grip center, blade along +Y,
texture 512 WebP, Draco, material metallic 0.35 / roughness 0.45 (Tripo default
metalness 1 rendered black in-game). Already low-poly (411-739 tris), no decimation.

| File | Length | Tris | Size |
|---|---|---|---|
| rapier.glb | 0.90 m | 440 | 25 KB |
| fencing.glb | 0.90 m | 411 | 18 KB |
| shortsword.glb | 0.70 m | 739 | 24 KB |

## Equip spec (verified in-hand on player_kyle, grip fingers)

Attach a holder Group to the RightHand bone:

```js
holder.position.set(0, 0.02, 0.01);
holder.rotation.set(Math.PI / 2, 0, 0); // blade +Y -> hand local axis
holder.add(weaponScene);
rightHandBone.add(holder);
// hand-bone world scale varies per rig: measure world bbox, rescale holder
// so total weapon length = target (rapier/fencing 0.90 m, shortsword 0.70 m
// at character height ~1.7 m; freeroam's 1.15 m rescale also works).
```

Weapon switch: keys 1/2/3 + buttons Rapier / Fencing / Short sword, one holder
per character with three weapon children toggled visible, grip finger mode on
the right hand while equipped, rest fingers otherwise.
