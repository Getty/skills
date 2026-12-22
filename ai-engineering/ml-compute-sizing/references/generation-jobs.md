# Generation at volume

## Throughput per money

```text
results_per_money = accepted_results / (billed_hours × price_per_hour + storage + transfer)
billed_hours      = setup + download + load + Σ generation + retries + upload
```

Count accepted results, not attempts. Compare cards on the same model, resolution, step count,
precision and batch size. Distilled models change the count: Z-Image-Turbo uses 8 function
evaluations. Raise batch size until s/item stops improving or memory runs short.

To fit generation: quantise, or use diffusers model offloading (sequential offloading saves
more and is very slow), VAE tiling/slicing, or compute prompt embeddings first and unload the
text encoder. Documented model-card figures: FLUX.2 klein 4B about 13 GB, Z-Image-Turbo
within 16 GB.

## Interruptible machines

Renting and preemption behaviour: skill `vast-ai-operator`. The job must assume it can die at
any instant:

- One manifest of work items with stable IDs; seed, prompt and model revision stored per item.
- Skip items whose final output exists and passes a check; rerunning the whole job is safe.
- Write to a temporary name on the same filesystem, then rename.
- Upload finished results continuously to storage that outlives the instance.
- Restart is one command, from an image or script that fetches models itself.
- Several workers: claim items or split the ID range, so two never do the same work.

**Checkpoint interval (long training).** With save cost `C` and mean time between
interruptions `M`, Young's first-order approximation is `interval ≈ sqrt(2 × C × M)` (J. W.
Young, CACM 1974; treat the result as an estimate). An interruption then loses about half an interval plus restart time.
`M` is a guess until observed. For batches of short items the item is the checkpoint.

Interruptible is cheaper only if
`price_interruptible / price_on_demand < billed_hours_on_demand / billed_hours_interruptible`.

## Audio and 3D (documented minimums, not throughput)

- AudioCraft / MusicGen: README requires at least 16 GB for inference with medium-sized
  (about 1.5 B) models; smaller cards manage short clips or the small model.
- Hunyuan3D 2.0: 6 GB for shape generation, 16 GB for shape and texture together.

Other audio and 3D models: read the model card and probe. Check each licence.
