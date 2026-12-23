---
title: "Polaroid galleries for weddings, as software"
description: "Guests get their wedding photos on WhatsApp in the couple's polaroid design, and studios pay monthly. A big build in a crowded market, and what I learned."
slug: wedding-polaroid-gallery-app
date: 2026-12-23
kicker: "Build log · SaaS"
category: build-log
tags:
  - weddings
  - saas
  - photography
draft: false
---
At a wedding, guests want the photo now, not in three months. This app gives it to them: photographed at a backdrop, link on WhatsApp, photos in the couple's own polaroid design.

## What it is {#what}

Software for photo studios. A studio runs a polaroid station at an event, guests get a private gallery link on WhatsApp, and every photo shows up in a design the couple picked. Studios pay a monthly plan, with a free 14-day trial. It grew to deliver photos from any shoot, with automatic looks and a PC uploader, and an Android wrapper. It is live, and sold through [Saltwater Studios](https://saltwater.atreyakamat.dev/polaroids/).

## What went right {#right}

- **A moment people feel.** Seeing yourself as a polaroid on your phone before dinner is served is the whole pitch.
- **Serious engineering.** About 30,000 lines of TypeScript, 18 database migrations and 33 test files, including tests on an in-memory Postgres database.
- **The brand can change in one setting.** The product name is a setting, not code.

## What went wrong {#wrong}

- **The scope kept growing.** Polaroids, then any shoot, then auto-edited galleries, then an album book. Each was a good idea, and together they delayed selling.
- **The market is crowded.** Face-recognition QR galleries already exist from several Indian companies, and one gives the first event free.
- **Payments went in and out.** I added online payments, then removed them, so payments are recorded by hand for now.
- **Printing isn't built.** The polaroid hard copies, the part couples ask about first, are still a plan.

## What I learned {#learned}

1. Look at what competitors charge, and give away, before building the second feature.
2. Ship the part people can hold. Physical prints would sell this better than any gallery feature.
3. A product can be a feature of a bigger offer. The galleries now sit inside the studio's wedding packages.

## Stack {#stack}

Next.js 16, TypeScript, Tailwind CSS 4, Motion, Supabase (Postgres, Auth, Storage), Vitest, a Python PC uploader, Capacitor for Android.
