# Worked examples

Prices are symbols: `P` is the price per GPU hour of the offer in front of you.

## A. FLUX.1 LoRA, 30 images, 2000 steps, rank 16

**VRAM (exact arithmetic on stated assumptions)**

| Item | Size |
|---|---:|
| Base transformer weights stored as BF16 / FP8 / NF4, raw | 22.2 / 11.1 / 5.5 GiB |
| LoRA 18.68 M parameters: FP32 weights + gradients + AdamW | 0.28 GiB (0.17 with 8-bit Adam) |
| Latents + T5 embeddings, 30 images at 1024², if kept on the GPU | 135 MiB |

BF16 base plus activations does not fit 24 GB (documented: 26 GB at 512×768). With an NF4 base
the documented peak is about 9 GB at 512×768. At 1024² with 512 text tokens the sequence is
4608 tokens (4096 image) instead of 1613 (1536 image + 77 text), so activations grow up to about
2.9-fold (estimate): **do not** carry the 9 GB over, probe it.
Choice: 24 GB card with the base stored quantised; 48 GB if it must stay BF16. FP8 training
(`--do_fp8_training`) keeps BF16 weights, so it belongs to the second case (documented:
36.57 GB at 512×768).

A full finetune of the same transformer, for contrast: `11.9 B × (6 + 4 + 8)` = 214 GB with
AdamW, 143 GB with 8-bit Adam, before activations. The "flux-qlora" blog estimates about
120 GB for BF16 full finetuning without stating its breakdown; the figures here count an FP32
main copy and FP32 gradients.

**Time.** Using the documented 3.5 s per step (RTX 4090, rank 4, 512×768, accumulation 4):
`2000 × 3.51 s` = 1.95 h. This is an **estimate** for another rank, resolution or trainer;
replace it with the probe.

**Billed.** Download 33.7 GB (4.5 min at 1 Gbit/s). Assume 15 min setup, caching and probe,
10 min sampling and saving: about 2.4 h, cost `2.4 × P`, plus bandwidth, plus storage only if `P` does not include the disk.

**Checkpoints on an interruptible machine.** Assume save cost 20 s and an interruption every
4 h: `sqrt(2 × 20 × 14400)` = 759 s, about 216 steps; save every 200-250 steps.

**Disk.** 33.7 GB models + 15 GB environment (assumed) + dataset and caches under 1 GB +
a few checkpoints: rent 70 GB or more.

## B. 10,000 images in one batch job

Assumptions, to be replaced by a probe: 6 s per image, 10 min initial setup, on interruptible
one interruption per 4 h with 10 min restart, half an image lost each time, 1.5 MB per PNG.

```text
generation        10,000 × 6 s = 16.67 h
on-demand billed  16.67 h + 0.17 h = 16.83 h      -> 594 images per billed hour
interruptible T = (60,000 s + 600 s) / (1 − (600 s + 3 s) / 14,400 s) = 63,249 s = 17.57 h
                  about 4.4 interruptions           -> 569 images per billed hour
```

Images per money is `images per billed hour / P`. Interruptible pays off below
`P_int / P_od < 16.83 / 17.57 = 0.96`. Restart time is the lever: with a slow model download
on every restart the margin shrinks. Outputs: 15 GB, uploaded as they finish.
