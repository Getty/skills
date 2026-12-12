# Evaluation, authoring, and runtime licensing

Verified 2026-12-11 against the agreements dated **2026-11-14**. Recheck the live agreements before a purchase, distribution decision, or licensing answer. Separate facts about the license from project recommendations.

## Contents

- [Identify the activity](#identify-the-activity)
- [Build an evaluation](#build-an-evaluation)
- [Choose authoring capabilities](#choose-authoring-capabilities)
- [Record a production decision](#record-a-production-decision)
- [Sources](#sources)

## Identify the activity

| Activity | Practical reading of the current official terms | Evidence |
|---|---|---|
| Explore the editor | The trial is for testing/evaluation. It lacks save, texture packing, and export. | [L1], [L2] §1.4 |
| Test a runtime with the supplied exports | Officially supplied example JSON/atlases support evaluation before purchasing. | [L1] |
| Integrate/evaluate runtime code locally | The runtime agreement excludes people/entities only integrating or evaluating from its definition of a product user. Do not claim that every technical test requires buying the editor first. | [L3] |
| Distribute a normal game/app to unlicensed end users | Use the rights granted by a qualifying editor license and satisfy its product/distribution requirements. A trial does not grant those Section 2 rights. | [L2] §§1.4.1, 2 |
| Redistribute runtime code | Preserve the runtime license and copyright notice. Source availability does not make it MIT/BSD. | [L3], [L4] |
| Provide a skeleton/animation authoring product | Check the explicit restriction on products that substitute for the editor; do not assume a generic redistribution right covers a competing editor. | [L3] |

These are a compact reading of the cited terms, not a blanket permission for every public demo or development service. When the concrete case falls between integration, evaluation, and distribution, describe who receives what and ask Esoteric Software about that case. Do not invent a payment gate for a local technical experiment.

## Build an evaluation

Use this original, bounded experiment:

1. Select the intended runtime family and its official example exports from the **matching branch**.
2. Load the example skeleton, atlas, and every referenced page in a local application.
3. Verify playback, one transition, resize, a skin switch, and teardown.
4. Record what worked and which tests still require a custom rig or licensed export.
5. If the editor workflow is also under evaluation, test it separately in the trial. Do not promise to preserve unsaved trial authoring work.

Use the official examples as evaluation assets; do not silently incorporate their artwork into a shipping game. Check the asset-specific terms and attribution separately from the runtime license. Do not include an editor activation code, license-page URL, or licensed installer in a shared skill or project.

## Choose authoring capabilities

Essential and Professional both enable paid export workflows; Professional supplies the advanced authoring features. Check the **current feature comparison and installed editor** against the exact required rig features. The comparison contains legacy wording, so do not repeat an old blanket statement that Essential excludes every type of constraint. A Professional-authored mesh rig is not evidence that Essential can edit and re-export it. [L5]

Treat these as separate questions:

- Can this license holder use the runtime in the product?
- Can this editor edition author and export the required rig?
- Who is actually using the editor or creating/modifying the integrated product?
- What rights apply to the character artwork and audio?

The support FAQ says a company creating or modifying a runtime-containing application needs its own license even when working for a licensed customer; a distribution-only company is distinguished. Verify the current wording for the actual contracting arrangement. [L4]

## Record a production decision

Use a short internal note, not a copied license:

```text
Activity: local evaluation / internal development / public distribution
Product and recipients: ...
Editor license holder and edition: ...
Current agreement date reviewed: ...
Runtime notice location in distribution: ...
Source-art rights and attribution: ...
Any unresolved vendor question: ...
```

Do not hardcode prices into build instructions. They vary and are unnecessary for integration. For Essential/Professional eligibility, the current agreement uses a below-USD-500,000 aggregate threshold over the last 12 months and includes financing, not just sales revenue; read the current agreement when that boundary matters. [L2] §1.1.1

## Sources

[L1]: https://esotericsoftware.com/spine-download
[L2]: https://esotericsoftware.com/spine-editor-license
[L3]: https://esotericsoftware.com/spine-runtimes-license
[L4]: https://esotericsoftware.com/support
[L5]: https://esotericsoftware.com/spine-purchase
