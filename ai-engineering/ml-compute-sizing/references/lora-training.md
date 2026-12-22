# LoRA training

## Trainers

| Trainer | Memory levers |
|---|---|
| diffusers example scripts | `--gradient_checkpointing`, `--cache_latents`, `--use_8bit_adam`; FLUX.2 and Z-Image scripts also `--offload`, `--bnb_quantization_config_path` (stores the base quantised) or `--do_fp8_training` (speed, see below). `train_dreambooth_lora_flux.py` (FLUX.1) has none of these three |
| kohya sd-scripts | `--cache_latents(_to_disk)`, `--cache_text_encoder_outputs`, `--gradient_checkpointing`, `--mixed_precision`, `--fp8_base`, `--blocks_to_swap` |
| ostris ai-toolkit | YAML: `quantize`, `low_vram`, `cache_latents_to_disk`, `gradient_checkpointing`, `adamw8bit`, `resolution` list |

Flags differ per script and model family; read the README of the script you run. In
sd-scripts, SDXL with cached text-encoder outputs requires `--network_train_unet_only`; FLUX.1
can cache them while CLIP-L is trained, only T5 training is refused.

## Documented memory figures

| Setup | Figure | Source |
|---|---|---|
| FLUX.1-dev LoRA, rank 16, all components trained | can exceed 40 GB | diffusers Flux DreamBooth README |
| FLUX.1-dev QLoRA: NF4 base, 8-bit Adam, checkpointing, cached latents, embeddings precomputed at `--max_sequence_length 77` (default 512), rank 4, 512×768, batch 1, RTX 4090 | about 9 GB peak | Hugging Face blog "flux-qlora", script based on `train_dreambooth_lora_flux_miniature.py` (diffusers `examples/research_projects/flux_lora_quantization`) |
| Same, base not quantised (FP16) | 26 GB | same |
| FLUX.1-dev LoRA, torchao FP8 training (weights stay BF16), 8-bit Adam, checkpointing, no `--cache_latents`, rank 4, 512×768, batch 1, H100 | 36.57 GB peak | Hugging Face blog "flux-qlora", modified script |
| FLUX.1 with sd-scripts and `--fp8_base` | 24 GB: defaults, batch 2; 16 GB: batch 1 + swap; 12/10/8 GB: swap 16/22/28 blocks | sd-scripts FLUX guide |
| HiDream LoRA, BF16 vs NF4 base | about 60 GB vs 37 GB | Hugging Face blog "flux-qlora" |

The ai-toolkit FLUX example config is named for 24 GB and sets `quantize: true`. No measured
SDXL LoRA peak was confirmed at a primary source; SDXL fitting on 24 GB is an estimate, and
the sd-scripts SDXL guide (`docs/sdxl_train_network.md`) advises mixed precision, checkpointing
and both caches.

## FP8: speed or storage

- **FP8 training** (torchao, diffusers `--do_fp8_training`) needs CUDA compute capability 8.9
  or higher. The transformer is still loaded in BF16/FP16 and the weights are cast to FP8 on
  each forward pass, so budget the base at 2 bytes per parameter. The diffusers READMEs
  present it as saving memory; the script and torchao do not shrink the base, and the
  "flux-qlora" blog presents it as a speed gain.
- **FP8/INT8/NF4 weight storage** (sd-scripts `--fp8_base`, ai-toolkit `quantize`, diffusers
  `--bnb_quantization_config_path`) is what shrinks the base; check it in the trainer.

## Rank, resolution, batch

- **Rank** changes output file and adapter capacity, barely the VRAM. FLUX.1 reference point:
  4,669,440 trainable parameters at rank 4 (blog); linear scaling gives about 18.7 M at rank 16
  for the same target modules.
- **Resolution** drives activations and step time with pixel count. Aspect buckets mean the
  largest bucket sets the peak.
- **Batch** multiplies activations. Accumulation keeps memory flat and costs time.

## Run time

`run_time = steps × s_per_step`. Check what a "step" is: with gradient accumulation 4, one
diffusers step contains four forward/backward passes.

Documented: 700 steps in about 41 minutes (3.5 s per step, accumulation 4) on an RTX 4090 for
the QLoRA setup above; 700 steps in about 20 minutes on an H100 SXM for the FP8 training setup
(accumulation 1, so not a like-for-like card comparison). Use your own probe.

## Resume

Save checkpoints and resume from them: diffusers scripts have `--checkpointing_steps` and
`--resume_from_checkpoint`; ai-toolkit resumes from the last save (interrupting during a save
can corrupt it). Test one resume in the probe and copy checkpoints off the machine.
