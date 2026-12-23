---
title: "A staff attendance app for a Goa villa company"
description: "How I built a staff attendance, duties and task app for a luxury villa company in North Goa: what worked, what went wrong and what I'd change."
slug: staff-attendance-app-goa-villa-company
date: 2026-12-23
kicker: "Build log · Mobile app"
category: build-log
tags:
  - software
  - mobile
  - hospitality
service: custom-software-development-goa
draft: false
---
A luxury villa company in North Goa asked me for one thing: know who is working, where, and what got done, without phoning around. This is how that became a phone app, a dashboard and a lot of lessons in one month.

## What it is {#what}

Staff check in and out on an Android app, and the app checks they are at the right workplace. Each person has their own daily checklist. Managers hand out one-time tasks with a deadline, and everyone gets reminders only during their working hours. Managers see daily, weekly and monthly reports of who came in, what was done and what slipped. The full write-up is in the [case study](https://atreyakamat.dev/work/staff-attendance-task-app-goa-villa-company/).

## What went right {#right}

- **A written scope before any code.** A short statement of work listed the features, the dates and what was out of scope. Every later decision went back to it.
- **Rules in the database, not just the app.** Staff use their own phones, so I assumed someone would try to cheat. Row-level security means a tampered app still cannot tick a duty or move a check-in.
- **Tests from every side.** Each action is tested with good and bad cases from the phone, the dashboard and the database.
- **Built for cheap phones.** Smooth on a budget Android was a requirement, not a nice-to-have.

## What went wrong {#wrong}

- **The scope kept growing.** Most of the late requests were good ideas, and I said yes to them inside the same timeline. That squeezed the time left for testing.
- **The launch date moved earlier, not later.** Plan for that.
- **Free tiers ran out mid-project.** Hosting credits finished and free database slots were full, so I had to move hosting and shuffle projects in the middle of delivery.

## What I'd change {#change}

1. Put a change-request clause in the scope: new features get a quote and a date, even small ones.
2. Pick paid hosting for anything a client depends on from day one, and put it in the quote.
3. Keep a demo data set from the start so every demo is one click.

## Stack {#stack}

React web dashboard, Expo (React Native) Android app, TypeScript, Supabase (Postgres, Auth, row-level security), Firebase Cloud Messaging for push, GitHub Actions.

If your team still runs attendance and duties on WhatsApp and a spreadsheet, [this is the kind of system I build](https://atreyakamat.dev/services/custom-software-development-goa/).
