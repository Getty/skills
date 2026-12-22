# GPUs, disk and transfer

## NVIDIA cards (vendor figures)

| Card | VRAM | Memory bandwidth | Compute capability | FP8 tensor cores |
|---|---:|---:|---:|---|
| RTX 4090 | 24 GB GDDR6X | 1008 GB/s | 8.9 | yes |
| RTX 5090 | 32 GB GDDR7 | 1792 GB/s | 12.0 | yes (also FP4) |
| RTX A6000 | 48 GB GDDR6 | 768 GB/s | 8.6 | no |
| RTX 6000 Ada | 48 GB GDDR6 | 960 GB/s | 8.9 | yes |
| L40S | 48 GB GDDR6 | 864 GB/s | 8.9 | yes |
| A100 80GB | 80 GB HBM2e | 1935 GB/s PCIe, 2039 GB/s SXM | 8.0 | no |
| H100 | 80 GB SXM; 80 GB PCIe; 94 GB NVL | 3.35 TB/s; about 2 TB/s; 3.9 TB/s | 9.0 | yes |

All of them compute BF16. A 40 GB A100 and a slower 80 GB PCIe H100 also exist, so check the
variant in an offer.
Bandwidth and peak TFLOPS do not give s/step; only a probe on the same job does. Rented
"same GPU" machines differ in CPU, disk, network, PCIe and power limit. Multiple GPUs do not
pool VRAM unless the trainer shards the model. AMD cards: skill `rocm-engineering`.

## Disk

`disk = image and environment + model downloads + download cache + dataset + caches
+ checkpoints × kept + outputs + margin`

Model downloads (exact, diffusers layout): SDXL FP16 parts 6.9 GB; FLUX.1 transformer, both
text encoders and VAE 33.7 GB. A repository may also carry single-file copies of the same
weights (FLUX.1-dev: 23.8 GB more), so download only the needed files. LoRA weight files are
tens of MB; full-finetune states are many GB each. Environment image 10-20 GB is an estimate.

## Transfer

`seconds = bytes × 8 / (bits_per_second)`. 33.7 GB takes 4.5 minutes at a sustained 1 Gbit/s
and 45 minutes at 100 Mbit/s, billed either way. Keep models and caches on persistent storage
when its cost is below repeated download time; cache text embeddings elsewhere and the T5
encoder need not be downloaded at all, if the trainer accepts precomputed embeddings.
