# Dead-code candidates

## Exports with only same-file callers

| Export                                | Current use and evidence                                                                                                       | Next step                                                                                        |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| [`clampAll`](../src/audio/noise.ts)   | The brown-noise generator calls it in the same file. The audio barrel exports the sound board and sound names.                 | Consider making the helper private after checking for external deep imports.                     |
| [`assetUrl`](../src/render/models.ts) | `loadGltf` calls it in the same file. The cat and furniture renderers call the model loaders.                                  | Consider making the helper private. Keep the base-relative URL calculation used by both loaders. |
| [`clockText`](../src/ui/hud.ts)       | The HUD calls it directly to format the round clock. The game imports the HUD, and the console helpers expose game operations. | Consider making the formatter private after checking for external deep imports.                  |

TypeScript reference results and tracked-text searches showed zero cross-file references to these
exports, including tests, barrel exports, docs, and workflow configuration. The browser entry
point is [`src/main.ts`](../src/main.ts), reached through [`index.html`](../index.html). Workflows
invoke the project checks and build. The Vite project is a private browser app, which limits
the expected export surface. A downstream checkout could still import files directly.
