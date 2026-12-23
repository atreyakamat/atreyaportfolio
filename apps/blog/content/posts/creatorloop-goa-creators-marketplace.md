---
title: "CreatorLoop: a marketplace for Goa creators"
description: "CreatorLoop connects Goa cafés, hotels and shops with local creators, with AI briefs and monthly reports. What I built and what the market check showed."
slug: creatorloop-goa-creators-marketplace
date: 2026-12-23
kicker: "Build log · Platform"
category: build-log
tags:
  - product
  - creators
  - ai
draft: false
---
Goa businesses need reels. Goa has plenty of people who can make them. CreatorLoop was meant to put the two together, with AI doing the paperwork and people doing the creative work.

## What it is {#what}

An installable web app with three roles. A business answers five questions and gets an AI-written brief, sends it to creators, reviews each reel, gets a four-week content plan and a monthly report. A creator builds a profile, applies to briefs, uploads reels and tracks payouts. An admin assigns creators, verifies them and closes the loop. Payments are invoiced and marked paid; the app records money but never moves it. The code is on [GitHub](https://github.com/atreyakamat/creatorloop).

## What went right {#right}

- **Security from the start.** Access rules live in the database. Nobody can make themselves an admin, businesses only see their own data, and videos are private behind one-hour links. Each build phase had its own security audit, and 86 automated checks test the access rules.
- **AI where it saves time.** Briefs, creator shortlists, calendars and monthly summaries. Not the reels themselves.
- **A brief can't skip steps.** The database moves a brief from draft to open to assigned to review to approved, so nobody jumps ahead.

## What went wrong {#wrong}

- **I built the whole platform before lining up users.** A marketplace needs businesses and creators on day one, and I started with the software instead of the people.
- **The market check came last.** When I looked properly, creator-economy startups in India had been shutting down, and Instagram keeps adding the same features for free.

## What I learned {#learned}

1. For a two-sided marketplace, run the first ten matches by hand, on WhatsApp, before writing code.
2. Do the market research before the build, not after.
3. The security and database work carries over. I reuse those patterns in every project now.

## Stack {#stack}

Next.js 16, TypeScript, Tailwind CSS 4, Framer Motion, Supabase (Postgres, Auth, Storage), the Claude API, Netlify.
