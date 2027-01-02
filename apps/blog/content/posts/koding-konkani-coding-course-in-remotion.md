---
title: "Koding Konkani: a coding course made in code"
description: "How I made a full C programming course for students where every video is animated in Remotion with an AI narrator, and what I'm changing for C++."
slug: koding-konkani-coding-course-in-remotion
date: 2026-12-23
kicker: "Build log · Video course"
category: build-log
tags:
  - remotion
  - teaching
  - video
draft: false
---
I teach computer science to school and college students in Goa. Koding Konkani is the channel where that teaching becomes a free course, and every frame of it is written in code.

## What it is {#what}

A YouTube and Instagram channel teaching C, with C++ and Python next. Each episode is a 5 to 8 minute video built entirely in Remotion, a React framework for video, with a neo-brutalist pastel look and a crab mascot called Xecxec (say "Sheck Sheck"). An AI voice narrates, and each long episode is cut into five Shorts. The C course is done.

## What went right {#right}

- **Video as code.** Scenes, code highlights and captions are components, so fixing a typo in episode 40 is one edit and one render.
- **A plan before the first frame.** A full episode list, a pilot first, then one module at a time once the pilot was approved.
- **A free, consistent voice.** After testing several open-source voices I settled on one narrator for the whole course.

## What went wrong {#wrong}

- **The name and the language drifted apart.** I started in Konkani, but the course ended up fully in English so more students can follow it. The channel name stayed.
- **Rendering is heavy.** 4K renders eat time and compute, so I moved rendering to my own PC and render one video at a time.
- **Pacing took tuning.** I settled on a slower narration pace and added an early tip to switch to 1.5x for anyone who wants it faster.

## What I'm changing for C++ {#next}

The C++ and Python courses reuse everything that worked, and start with the fixes: a slower narration pace, the final language decided up front, and a render setup on my own machine from day one.

## Stack {#stack}

Remotion (React and TypeScript), an open-source text-to-speech voice, YouTube and Instagram.
