---
title: "Pixi: building a retro camera app"
description: "Pixi is my retro, CCD-style camera app with 150 film looks, an editor, carousels and a photo booth. What worked, what broke and what I'd do again."
slug: pixi-retro-camera-app
date: 2026-12-23
kicker: "Build log · Android app"
category: build-log
tags:
  - android
  - camera
  - design
draft: false
---
I wanted a camera app that makes phone photos feel like an old digital camera, in the style of apps like NOMO CAM and ProCCD. Pixi is that app, and it taught me more about phones than anything else I've built.

## What it is {#what}

Pixi opens on four modes: a camera, an editor, carousels and a photo booth. The camera has around 150 GPU film looks and a layer-based builder for making your own. The editor does crop, straighten, curves, colour mix and sliders, and you can copy edits between photos or save them as a look. Carousels lay photos out as scrapbook or seamless Instagram posts, and can export as video. The code is on [GitHub](https://github.com/atreyakamat/pixi).

## What went right {#right}

- **A clear reference.** "Feels like a CCD camera" is a test anyone can do in one photo.
- **Shipping in phases.** Home screen and permissions, then the editor, then carousels, then the photo booth, then polish. Each phase was merged and tested before the next.
- **Ranking my own work.** I rated every look and moved the most natural ones to the front.

## What went wrong {#wrong}

- **It lagged on a real phone.** On my Galaxy S20 FE the camera stuttered. I had to merge shader passes and add a speed setting for cheaper phones.
- **Some looks were fake.** A few "golden hour" and sun-flare looks looked like filters, not film. I rebuilt them.
- **I lost the signing key.** I moved to a new Linux machine and the old Android signing key was gone. A new key means anyone with the old app has to uninstall it once.
- **One screen got too big.** The main screen grew to about 1,400 lines, which makes every change slower and riskier.

## What I learned {#learned}

1. Test on a mid-range phone every week, not at the end.
2. Back up the signing key the day you create it, somewhere that is not your laptop.
3. Natural beats dramatic. People keep the look they forget is a filter.

## Stack {#stack}

Next.js 16 and React 19 with WebGL shaders for the looks, Capacitor for the Android app, TypeScript, GitHub Actions for signed release builds.
