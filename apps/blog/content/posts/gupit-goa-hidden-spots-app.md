---
title: "Gupit Goa: why I stopped a hidden-spots app"
description: "Gupit Goa was a crowd-aware app for finding Goa's quiet spots. Here is what I planned, why I stopped before launch, and what I'd do first next time."
slug: gupit-goa-hidden-spots-app
date: 2026-12-23
kicker: "Build log · Mobile app"
category: build-log
tags:
  - goa
  - travel
  - mobile
draft: false
---
"Gupit" means hidden in Konkani. The idea: a map that shows tourists the quiet beaches and places near them, and how crowded each one is right now.

## What it is {#what}

A native Android and iOS app, not a website, with place content sourced from blogs, Google Maps and Reddit instead of scraped Instagram posts. Supabase on the back end, and a test-first build with unit and integration tests. The code is on [GitHub](https://github.com/atreyakamat/gupit-goa).

## What went right {#right}

- **A clean data rule.** I decided early not to scrape Instagram. Public sources only.
- **Tests first.** The app was built with tests from the first screen.

## What went wrong {#wrong}

- **I didn't test demand.** An app like this lives or dies on whether tourists will open it on holiday. I never had time to find out, because I work full time.
- **Someone already does it.** I found an existing app offering the feature I was building.

## Why I stopped {#why}

Without time to test demand, and with an existing app doing the job, finishing it would have been building for myself. I stopped it before launch and kept the notes.

## What I'd do first next time {#next}

1. One landing page and a short reel, before any app.
2. Ask 20 tourists in Anjuna or Palolem whether they'd use it.
3. Search the app stores for the exact feature, not just the idea.
