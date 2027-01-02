# Performance log

How it is measured: `npm run perf`. The built game runs in Chrome at 1920x1080. For each
style and quality, a race is driven to four places on the lap and 90 frames are drawn at each.
Every frame waits for the graphics card to finish, so the time covers both processor and card.
That makes it a little pessimistic: in normal play the two overlap. Triangles and draw calls
include shadow and reflection passes. 60 fps needs 16.7 ms.

### Baseline, before the upgrade

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 259 | 291k | 4.0 | 5.0 |
| realistic | medium | 259 | 291k | 3.5 | 4.2 |
| realistic | low | 204 | 175k | 4.2 | 5.3 |
| neon | high | 207 | 175k | 3.8 | 4.8 |
| neon | medium | 207 | 175k | 3.6 | 4.9 |
| neon | low | 207 | 175k | 3.4 | 4.3 |
| retro | high | 192 | 175k | 1.7 | 2.3 |
| retro | medium | 192 | 175k | 2.1 | 2.8 |
| retro | low | 192 | 175k | 2.6 | 4.2 |

### Step 2: noise and normal maps

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 259 | 291k | 4.1 | 5.4 |
| realistic | medium | 259 | 291k | 3.8 | 5.0 |
| realistic | low | 204 | 175k | 4.8 | 8.2 |
| neon | high | 207 | 175k | 4.5 | 6.3 |
| neon | medium | 207 | 175k | 3.9 | 5.3 |
| neon | low | 207 | 175k | 4.5 | 8.9 |
| retro | high | 192 | 175k | 1.9 | 2.6 |
| retro | medium | 192 | 175k | 2.0 | 2.8 |
| retro | low | 192 | 175k | 2.0 | 2.6 |

### Step 3: packed roughness, occlusion and metalness

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 259 | 291k | 6.9 | 8.5 |
| realistic | medium | 259 | 291k | 5.1 | 6.2 |
| realistic | low | 204 | 175k | 5.2 | 8.5 |
| neon | high | 207 | 175k | 5.4 | 6.9 |
| neon | medium | 207 | 175k | 5.0 | 6.1 |
| neon | low | 207 | 175k | 4.9 | 5.9 |

### Step 4: contact-hardening shadows, two cascades

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 307 | 391k | 6.4 | 8.3 |
| realistic | medium | 258 | 285k | 5.5 | 6.7 |
| realistic | low | 204 | 175k | 4.4 | 5.6 |
| neon | high | 304 | 387k | 6.6 | 8.3 |
| neon | medium | 259 | 284k | 6.7 | 8.2 |
| neon | low | 207 | 175k | 4.9 | 6.2 |

### Step 5: ambient occlusion

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 334 | 393k | 11.0 | 13.0 |
| neon | high | 333 | 389k | 7.2 | 8.7 |

### Step 6: rim light

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 334 | 393k | 6.9 | 8.1 |
| neon | high | 333 | 389k | 7.1 | 8.5 |

### Step 7: light through leaves, awnings and lenses

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 341 | 405k | 6.9 | 8.4 |
| neon | high | 340 | 402k | 7.1 | 8.7 |

### Step 8: planar reflections

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 490 | 546k | 7.1 | 9.6 |
| neon | high | 490 | 543k | 7.8 | 10.5 |

### Step 9: caustics

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 490 | 546k | 7.4 | 9.8 |
| neon | high | 490 | 543k | 7.4 | 9.6 |

### Step 10: volumetric fog

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 494 | 546k | 8.0 | 10.5 |
| neon | high | 494 | 543k | 8.1 | 9.9 |

### Step 11: bloom from light sources only

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 494 | 546k | 8.4 | 11.1 |
| neon | high | 494 | 543k | 8.1 | 10.2 |

### Part A finished

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 494 | 546k | 7.4 | 9.5 |
| realistic | medium | 263 | 294k | 3.8 | 4.8 |
| realistic | low | 195 | 179k | 2.8 | 3.9 |
| neon | high | 494 | 543k | 7.7 | 9.2 |
| neon | medium | 264 | 292k | 4.3 | 7.8 |
| neon | low | 198 | 180k | 3.0 | 4.2 |
| retro | high | 195 | 179k | 1.6 | 2.3 |
| retro | medium | 195 | 179k | 1.9 | 2.6 |
| retro | low | 195 | 179k | 1.9 | 2.4 |

### Part B: 24 cars

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 484 | 560k | 7.4 | 9.0 |
| neon | high | 480 | 549k | 7.6 | 9.4 |
| retro | high | 189 | 188k | 1.7 | 2.4 |

### Part C2, Lantern Hill

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 347 | 600k | 7.0 | 8.1 |
| neon | high | 342 | 592k | 7.2 | 8.1 |
| retro | high | 164 | 232k | 1.6 | 2.4 |

### Final, Quay Loop

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 503 | 655k | 8.6 | 12.1 |
| realistic | medium | 266 | 354k | 4.5 | 6.9 |
| realistic | low | 192 | 191k | 3.2 | 5.8 |
| neon | high | 506 | 648k | 8.8 | 12.1 |
| neon | medium | 265 | 351k | 5.2 | 8.1 |
| neon | low | 195 | 191k | 3.5 | 5.5 |
| retro | high | 192 | 217k | 2.1 | 3.1 |
| retro | medium | 192 | 204k | 2.3 | 3.0 |
| retro | low | 192 | 191k | 2.2 | 3.5 |

### Final, integrated graphics

ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | low | 192 | 191k | 8.1 | 9.7 |
| neon | low | 195 | 191k | 9.8 | 11.5 |
| retro | low | 192 | 191k | 4.5 | 5.5 |

### Final, Lantern Hill

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 368 | 675k | 7.7 | 9.1 |
| neon | high | 369 | 670k | 8.0 | 9.7 |
| retro | high | 178 | 266k | 2.0 | 2.7 |

### Final, integrated graphics, Lantern Hill

ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | low | 178 | 239k | 7.1 | 8.1 |
| neon | low | 181 | 239k | 8.6 | 9.8 |

### Open world, London

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 600 | 561k | 9.2 | 11.4 |
| realistic | medium | 234 | 197k | 4.4 | 5.3 |
| realistic | low | 151 | 108k | 3.1 | 4.4 |
| neon | high | 601 | 561k | 8.9 | 11.1 |
| neon | medium | 231 | 195k | 4.7 | 5.6 |
| neon | low | 153 | 108k | 3.6 | 5.1 |
| retro | high | 241 | 163k | 2.5 | 3.4 |
| retro | medium | 179 | 122k | 2.5 | 3.3 |
| retro | low | 151 | 100k | 2.4 | 3.1 |

### Open world, Tokyo

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 577 | 668k | 8.9 | 10.7 |
| neon | high | 577 | 666k | 8.9 | 11.0 |

### Open world, Lisbon

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 436 | 517k | 8.2 | 9.5 |
| neon | high | 430 | 513k | 8.4 | 9.5 |

### Open world, London, integrated graphics

ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | low | 151 | 108k | 8.6 | 9.3 |
| neon | low | 153 | 108k | 10.9 | 12.0 |
| retro | low | 151 | 100k | 4.8 | 5.8 |

### london, after smoke and bumper fixes

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 600 | 561k | 9.8 | 12.3 |
| neon | high | 601 | 561k | 9.7 | 11.9 |

### singapore, after smoke and bumper fixes

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 587 | 554k | 9.5 | 11.9 |
| neon | high | 595 | 555k | 10.0 | 12.2 |

### goa, after smoke and bumper fixes

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 306 | 245k | 8.2 | 9.4 |
| neon | high | 304 | 244k | 8.8 | 10.3 |

### bali, after smoke and bumper fixes

ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002544) Direct3D11 vs_5_0 ps_5_0, D3D11), 1920x1080

| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |
| --- | --- | --- | --- | --- | --- |
| realistic | high | 268 | 243k | 8.8 | 10.5 |
| neon | high | 269 | 243k | 8.6 | 9.9 |
