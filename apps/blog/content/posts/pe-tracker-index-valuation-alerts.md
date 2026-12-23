---
title: "A PE tracker that tells me when the market is cheap"
description: "A tool that compares Indian index PE ratios to their own 10-year history, plots them and flags when an index looks cheap. Why I built it and what changed."
slug: pe-tracker-index-valuation-alerts
date: 2026-12-23
kicker: "Build log · Personal tool"
category: build-log
tags:
  - python
  - data
  - investing
draft: false
---
I invest through a monthly SIP and wanted a calm way to know when to add a little extra. Not a stock tip, just one question: is the market cheap or expensive compared to its own past?

## What it is {#what}

A daily job fetches the PE, PB and dividend yield for eight NSE indices, from the Nifty 50 to midcaps, banks and IT, and compares each to its last 10 years. If today's PE sits in the bottom quarter of its history, the index is in the buy zone. A dashboard plots every index with buy and expensive bands, and a Compare page ranks the indices and shows which ones actually move differently. The code is on [GitHub](https://github.com/atreyakamat/pe-tracker).

This is a personal tool and not investment advice.

## What went right {#right}

- **One simple rule.** A percentile of PE against 10 years is easy to explain and hard to fool yourself with.
- **Comparison, not just alerts.** Seeing the Nifty 50 next to midcaps and smallcaps tells me more than any single number.
- **Runs itself.** A scheduled GitHub Action does the daily work; the dashboard is a static site.

## What went wrong {#wrong}

- **Telegram alerts were more trouble than they were worth.** Setting up a bot for local testing kept getting in the way, so I moved alerts to GitHub issues, which I already check every day.
- **Not every index has clean data.** Sensex has no stable PE history to fetch, so it is left out.
- **Index PE methods differ.** Cross-index comparisons are approximate, and the page says so.

## What I learned {#learned}

Send alerts to the place you already look. A notification you have to set up a new app for is one you will stop reading.

## Stack {#stack}

Python for the data job, GitHub Actions on a schedule, Next.js static dashboard on Netlify.
