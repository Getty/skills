---
name: ml-compute-sizing
description: "Use when deciding how much VRAM, host RAM, disk or which NVIDIA GPU an ML job needs, or how long it runs and what it costs: LoRA training for SDXL, FLUX or similar, CUDA out of memory in training or diffusion, batch image, audio or 3D generation, 24/32/48/80 GB card choice. Not for renting (vast-ai-operator), LLM serving (vllm-operator) or AMD (rocm-engineering)."
---

# ML Compute Sizing

Derive a budget on paper, confirm it with a short probe, then start the long run. Label every
number **exact** (arithmetic), **documented** (measured by a named source) or **estimate**.

## Procedure

1. Fix the job: model and revision, what is trained (LoRA, text encoder, full), resolution,
   batch, rank, precision, number of steps or items, trainer. Check the model licence allows
   the intended use (FLUX.1-dev is non-commercial; FLUX.1-schnell, Qwen-Image and FLUX.2
   klein 4B are Apache-2.0).
2. Budget VRAM with the formulas below; detail in [memory.md](references/memory.md).
3. Pick the card: table below and [gpus-and-disk.md](references/gpus-and-disk.md).
4. Probe: run 20-50 real steps (or a handful of items) at the largest resolution and batch
   of the job, including one sample/validation pass and one checkpoint save. Record
   `torch.cuda.max_memory_allocated()`, `torch.cuda.max_memory_reserved()`, the `nvidia-smi`
   peak, host RAM peak and seconds per step after warm-up.
5. Extrapolate, then scale up:
   `billed_time = setup + download + caching + steps × s_per_step + sampling + checkpoints`
   and `cost = billed_time × price_per_hour + storage + transfer`. Take prices from the live
   offer; an hourly quote that includes the searched disk size (vast.ai `dph_total`) already
   covers its storage, so do not add it twice.

## Formulas

```text
weights        = parameters × bytes_per_parameter   # as stored: FP32 4, BF16/FP16 2, FP8/INT8 1, NF4 0.5 + overhead
full training  = parameters × (2 BF16 + 4 FP32 copy + 4 grads + 8 AdamW or 2 8-bit Adam) + activations
LoRA training  = frozen base weights + trainable_LoRA × ~10-16 bytes + activations + reserve
VRAM needed    = weights + trainable state + activations + encoders/VAE still loaded
                 + CUDA context and allocator slack
LLM KV cache   = 2 × layers × kv_heads × head_dim × bytes × resident tokens
```

The KV line holds for full attention only. For LLM serving, where it does not apply and the
calculator: skill `vllm-operator`.

In LoRA training the base model and the activations decide, not the rank: FLUX.1 rank 16 is
about 19 million trainable parameters against 11.9 billion frozen ones.

## LoRA out of memory: levers in this order

1. Cache latents and text-encoder outputs, then unload VAE and text encoders.
2. Gradient checkpointing (slower steps).
3. Batch 1; use gradient accumulation for a larger effective batch.
4. 8-bit Adam.
5. Store the frozen base quantised (NF4, INT8 or FP8 weights); compare quality on fixed
   prompts. FP8 *training* such as diffusers `--do_fp8_training` is for speed: the base stays
   loaded in BF16/FP16.
6. Lower the resolution (changes the product).
7. Block swapping to host RAM (much slower).

Trainer flags, documented memory figures and run times: [lora-training.md](references/lora-training.md).

## Which card

Fit is an estimate from documented peaks; the probe decides.

| VRAM | Cards | Usual fit | Watch |
|---|---|---|---|
| 24 GB | RTX 4090 | SDXL LoRA; FLUX.1 LoRA with base stored quantised; SDXL generation; FLUX.1 generation with offload or quantisation | FLUX.1 base in BF16 alone is 22.2 GiB |
| 32 GB | RTX 5090 | As above with more resolution/batch headroom; BF16 FLUX.1 LoRA only if the probe fits | Needs a recent driver and PyTorch build |
| 48 GB | RTX 6000 Ada, L40S, RTX A6000 | BF16 FLUX.1 LoRA, larger batches, full pipeline resident | A6000 has no FP8 tensor cores, so no torchao FP8 training |
| 80 GB | A100 80GB, H100 | Full finetunes of mid-size models, large batches, very large transformers | Pays off only if the job uses memory or speed |

Choose the card with the lowest **cost per finished result** that passes the probe, not the
lowest hourly price.

## Generation at volume

Throughput, interruptible machines, resumable jobs, audio and 3D:
[generation-jobs.md](references/generation-jobs.md). Two computed examples (FLUX LoRA run,
batch image job): [worked-examples.md](references/worked-examples.md).

Sources were checked on **2026-12-22**; model files, trainer flags and GPU support move, so
re-read the trainer's README for the installed revision.
