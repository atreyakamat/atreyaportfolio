---
title: "CutDesk: a cutting-machine design app for Linux"
description: "CutDesk is my own browser-based design studio for cutting machines: draw, trace and lay out cut-ready art, then export or send it. Why and how I built it."
slug: cutdesk-cutting-machine-design-app-linux
date: 2026-12-23
kicker: "Build log · Design tool"
category: build-log
tags:
  - linux
  - design
  - stickers
draft: false
---
I run a sticker brand and I work on Linux. The design apps that come with cutting machines don't run on Linux, so I built my own.

## What it is {#what}

A design studio for cutting machines in the spirit of Cricut Design Space, but not a clone and not tied to any brand. You draw, trace and lay out cut-ready artwork on a mat with rulers, layers and pages, weld shapes, add kiss-cut outlines and curved text, and export SVG, PNG, PDF or G-code, or send the job to an open-firmware cutter. It runs in the browser, as a desktop app on Windows, macOS and Linux, and in Docker. The code is on [GitHub](https://github.com/atreyakamat/cutdesk).

## What went right {#right}

- **Real units.** Every shape is stored in millimetres, so what you see is what gets cut.
- **A tested core.** The document model has no UI code in it and is covered by unit tests, so the editor can change without breaking the cut maths.
- **Useful as a plain design tool.** Even without a cutter it lays out sticker sheets.

## What went wrong {#wrong}

- **Cutters don't share one language.** Commercial machines use closed formats, so CutDesk only talks to open-firmware cutters and exported files.
- **Built for me first.** I haven't tested it on other people's machines and setups yet, so it is a personal tool more than a product.

## What I learned {#learned}

Keep the maths separate from the screen. When the document model is pure and tested, every new tool in the editor is much safer to add.

## Stack {#stack}

Next.js 16, React 19, TypeScript, Konva for the canvas, Zustand for state.
