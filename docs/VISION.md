# Vision

Status: draft v0.2 · 2026-12-26

> "Why go to the well when you can bring the well to the thirsty?"

People in Messina currently go to a Smart Pole to see a stop's timetable and next buses. This project puts that on their phone: choose a stop on a map and see the timetable and live arrivals.

## What it is
A stop-first web app for ATM Messina buses, built on ATM's published timetable and BusOne's live data. Its closest relative is BusOne's own map, which is vehicle-first. This app is what the pole shows, with more: the full day's timetable, a map, and "nearest stops".

## Who it is for
- Now: the owner and friends.
- Later: the public who use the poles, non-commercial and free.

## Version 1
- Pick a stop on the map, or find the nearest stops.
- Next arrivals (up to 8), each marked live or scheduled.
- Full-day timetable for a stop.
- Bus stops only.

## Not in version 1
- Trams (the UI should say so at tram stops).
- Trip planning between two places.
- Accounts, alerts, notifications.
- Any commercial use, ads or fees.
- Reading the ATM Smart Pole pages in the product.

## How it is run
Open source and best effort. There is one owner and no operations team, so the hosted instance carries no promise of support or uptime, and the design aims to keep working unattended. Anyone can run their own copy with their own accounts.

## What good looks like
- Scheduled times match the Smart Pole to the minute.
- A bus is shown as live only when a live source says so.
- It answers quickly on a phone at a bus stop, including right after a quiet period.
- It credits ATM, BusOne and OpenStreetMap.
