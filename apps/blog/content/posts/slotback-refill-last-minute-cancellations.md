---
title: "SlotBack: refilling last-minute cancellations"
description: "SlotBack offers a cancelled appointment to the waitlist and the first to claim it gets the slot. What I built, what worked and what is still open."
slug: slotback-refill-last-minute-cancellations
date: 2026-12-23
kicker: "Build log · Product"
category: build-log
tags:
  - product
  - clinics
  - open-source
service: custom-software-development-goa
draft: false
---
A cancelled appointment an hour before is money that walks out of a salon or clinic. SlotBack is my attempt to win it back: when a slot opens, people on the waitlist get a secure link, and the first one to claim it gets the appointment.

## What it is {#what}

An open-source app for appointment businesses, built India-first and piloted in Goa. It has a schedule, a waitlist with per-channel consent, a recovery screen that ranks who to offer the slot to, a claim page customers open from WhatsApp or SMS, and analytics that show recovered revenue. For clinics it also sends booking confirmations and reminders 24 hours and 2 hours before, with a one-tap confirm or cancel link. The code is on [GitHub](https://github.com/atreyakamat/slotback).

## What went right {#right}

- **One clear promise.** "Make every opening count" fits on a card and in a pitch.
- **The owner sees the money.** The Today screen shows revenue recovered in the last 30 days, which is the number an owner cares about.
- **Fair by design.** Expiring links and first-to-confirm-wins mean nobody gets double-booked.
- **Easy to demo.** One Docker command runs the whole thing with a fictional salon, so a demo works on any laptop.
- **Tested properly.** Unit tests, tests against a real Postgres database and end-to-end tests in the browser.

## What is still open {#open}

- **Messaging costs and approvals.** Real WhatsApp messages need a provider and approved templates before the first customer hears anything.
- **Selling a new habit.** Owners already have a booking book or an app. SlotBack has to sit next to that, not replace it.
- **A pilot is not a market.** It needs more businesses using it every week before I can say it works.

## What I learned {#learned}

Build the screen the owner looks at first, not last. The recovered-revenue number did more in demos than any feature list.

## Stack {#stack}

Next.js 16, TypeScript, Tailwind CSS 4, Motion, PostgreSQL (Supabase in production) with Prisma, signed session cookies, Vitest and Playwright, GitHub Actions, Netlify.
