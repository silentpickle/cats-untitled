# Asset credits

Everything here is our own, made for the game or generated, except the two cats, which are adapted from a licensed model.
No attribution is required, but it is recorded so we know where each file came from.

| File                                     | Source                                                                                                                                                                                      | Author                          | Licence                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------- |
| `public/assets/aragorn.glb`, `arwen.glb` | [Domestic cat, rigged](https://www.blendkit.com/asset-gallery-detail/6b3bbcc7-db99-4424-9436-8e6678ee9354/) (BlenderKit), reshaped, re-rigged and animated by script (Codex, gpt-6.3-astra) | Paweł Wałasiewicz; changes ours | BlenderKit Royalty Free: commercial use in a finished work, no reselling the model |
| `public/assets/house/*.glb`              | One Blender script each (sight-sommelier `blender_agent`, Codex gpt-6.3-astra); same warehouse                                                                                              | generated, ours                 | own                                                                                |
| `public/assets/sounds/*.wav`             | sound-sommelier library, generated with MOSS-SoundEffect v2.0 (see below)                                                                                                                   | generated                       | generated-moss (commercial use and redistribution allowed)                         |

The house pieces were shrunk with `gltf-transform optimize`: textures to WebP, shapes to meshopt. The cats are packed
with meshopt too, but without rounding any numbers, because the fur shader measures in the model's own metres.

## Cat sounds

Generated locally with `sommelier generate` (backend moss, model
`mlx-community/MOSS-SoundEffect-v2.0-4bit@51d53e8b`, 100 steps, cfg 4.0, seed 0, 2026-11-28), then
trimmed to mono, faded and normalised to -6 dBFS peak.

| File               | Library clip (`sounds/curated/generated/moss/`)                | Edit                                                |
| ------------------ | -------------------------------------------------------------- | --------------------------------------------------- |
| `meow_brother.wav` | `a_house_cat_meowing_once_2s_seed0_3d018f06.wav`               | first 1.0 s, 150 ms fade-out                        |
| `meow_sister.wav`  | `a_kitten_mewing_short_and_high_pitched_2s_seed0_989087fb.wav` | first 0.4 s, 120 ms fade-out, low-passed at 2.5 kHz |
| `hiss.wav`         | `an_angry_cat_hissing_2s_seed0_e0d435f3.wav`                   | first 1.0 s, 250 ms fade-out                        |
| `purr_loop.wav`    | `a_cat_purring_contentedly_3s_seed0_3738f5d1.wav`              | 0–1.42 s (one breath), looped                       |
