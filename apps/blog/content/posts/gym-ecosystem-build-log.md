---
title: "Building a gym ecosystem, then pausing it"
description: "Gym billing, a member app, personal fitness and trainers on one platform. What I built in a few weeks, what went wrong, and why it waits for a co-founder."
slug: gym-ecosystem-build-log
date: 2026-12-23
kicker: "Build log · SaaS"
category: build-log
tags:
  - saas
  - fitness
  - goa
service: custom-software-development-goa
draft: false
---
It started as "billing software for gyms". By the end it was one platform where a gym runs its members and trainers, and anyone can track their own fitness and connect to a gym or a coach.

## What it is {#what}

A gym gets billing, members and a member app. A member logs workouts and progress, and can also use the app on their own, without a gym. Freelance trainers can coach people from any gym, and gyms keep their own trainers. Sign-in works by email link or phone code. Everything is free while it is being tested.

## What went right {#right}

- **Research before pricing.** A market study of Goa showed the cheap tier, around ₹300 to ₹500 a month, is already crowded. The gap is a linked member app with WhatsApp reminders and UPI autopay, set up in person.
- **Tests from the start.** Over 200 unit tests and over 160 database tests by the time the main features were in.
- **A database I can rebuild.** Setup is scripted, so moving it to a new project takes one run, not a weekend.

## What went wrong {#wrong}

- **Stacked pull requests went to the wrong place.** I built features as a chain of pull requests on top of each other, then merged them back to back. Some landed on a branch instead of main and had to be moved again. Now every pull request is based on main.
- **The database lived in the wrong account.** I set it up in an account that wasn't mine to keep, then had to delete it and plan a fresh one.
- **Too much for one person.** A gym product needs someone selling to gyms every day. I have client work and a full-time job.

## Where it stands {#status}

Paused on purpose. The code, tests and a handoff document are ready, and I'll pick it up again with a co-founder who wants to run the gym side.

## Stack {#stack}

Next.js 16, TypeScript, Tailwind CSS, Supabase (Postgres, Auth, row-level security), installable web app for phones.
