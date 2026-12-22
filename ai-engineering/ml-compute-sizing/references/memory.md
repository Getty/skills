# Memory budget

## Bytes per parameter (exact)

| Format | Bytes | Note |
|---|---:|---|
| FP32 | 4 | |
| BF16 / FP16 | 2 | |
| FP8 / INT8 | 1 | stored size, plus scales; FP8 training can keep BF16 weights |
| NF4 | 0.5 | plus block scales and unquantised layers; real footprint is higher |

`GB = 10^9 bytes`, `GiB = 2^30`. A "24 GB" card offers 24 GiB at most, and not all of it is free.

## Parameter counts (from the Hugging Face files)

| Component | Parameters | BF16 size |
|---|---:|---:|
| SDXL UNet | 2.57 B | 5.1 GB |
| SDXL text encoders (CLIP-L + bigG) | 0.12 B + 0.69 B | 1.6 GB |
| FLUX.1 transformer (dev, schnell) | 11.9 B | 23.8 GB (22.2 GiB) |
| FLUX.1 T5-XXL encoder + CLIP-L | about 4.76 B + 0.12 B | 9.8 GB |
| FLUX.2 klein 4B transformer | 3.88 B | 7.8 GB |
| FLUX.2 dev transformer (separate large text encoder) | 32.2 B | 64.4 GB |
| Z-Image-Turbo transformer (published as FP32) | 6.15 B | 12.3 GB |
| Qwen-Image transformer (separate 16.6 GB text encoder) | 20.4 B | 40.9 GB |

For another model, read the parameter count from the model page, or for `transformers` and
`timm` models run `accelerate estimate-memory <model>`. That estimates loading only; Hugging
Face notes inference can add up to about 20 %.

## Training state (documented: transformers, "model memory anatomy")

| Item | Bytes per parameter |
|---|---:|
| Weights in mixed precision (FP16 copy + FP32 main copy) | 2 + 4 |
| Gradients (FP32) | 4 |
| Adam/AdamW states (two FP32 moments) | 8 |
| 8-bit Adam states | 2 |

This applies to **trainable** parameters. LoRA freezes the base, so the base costs only its
storage format. bitsandbytes keeps tensors under 4096 elements at 32 bit, so 8-bit savings on
small tensors are smaller than the table says.

## Activations

Kept for the backward pass, and usually the deciding term in LoRA training. They grow with:

- batch size (linear);
- tokens, which grow with pixel count: FLUX.1 has `(height/16) × (width/16)` image tokens,
  so 512² is 1024 and 1024² is 4096;
- depth and hidden size of the model, and attention matrices where the backend materialises them.

Gradient checkpointing stores only some activations and recomputes the rest: less memory,
slower backward pass. Inference has no backward pass; there the peak is often the VAE decode
(diffusers offers VAE slicing and tiling) or a text encoder loaded beside the transformer.

No formula gives activation size reliably. Measure it.

## CUDA context and allocator

- Every process using the GPU holds a CUDA context outside PyTorch's counters. Reserving
  0.5-1 GB for it is an **estimate**; more if a desktop uses the card.
- PyTorch's caching allocator keeps freed blocks, so `nvidia-smi` shows more than the live
  tensors. `max_memory_allocated` is the tensor peak, `max_memory_reserved` the allocator
  peak; budget with reserved plus context.
- Varying shapes can fragment memory. `PYTORCH_ALLOC_CONF=expandable_segments:True`
  (experimental in PyTorch) is a cheap test.

Keep about 10 % of the card free (estimate) so a larger bucket or a sample pass does not end
a run near its end.

## Host RAM and disk cache

Host RAM must hold what is loaded or converted on the CPU, offloaded or swapped weights,
data-loader workers and in-memory caches. Sharded checkpoints load one shard at a time.
Estimate: at least the largest model in its load format plus everything offloaded, with 16 GB
on top; measure the peak in the probe.

Cached FLUX.1 inputs are small (exact, BF16): a 1024² latent is 0.5 MiB, a 512-token T5
embedding 4 MiB.
