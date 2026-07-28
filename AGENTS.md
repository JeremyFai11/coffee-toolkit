# Codex project instructions

## Product goal
Build a privacy-first Traditional Chinese coffee toolkit for home brewers. Keep it useful to skilled coffee users without making unsupported claims about one universally correct recipe.

## Non-negotiable constraints
- No backend, account, analytics, cookies, tracking pixels, or third-party API.
- All user records remain on-device unless the user explicitly exports a file.
- Keep the interface mobile-first and accessible.
- Use Traditional Chinese UI copy.
- Never label the cupping score as an official SCA score; it is a personal reference scale.
- Preserve JSON import/export compatibility when changing the data model; add migrations if needed.
- Avoid collecting names, email addresses, phone numbers, location, or other personal information.

## Engineering
- Prefer vanilla HTML/CSS/JavaScript unless a framework provides clear value.
- Put pure calculations in `logic.js` and cover them with Node tests.
- Run `npm test` before completing a task.
- Keep offline PWA assets current in `service-worker.js`.

## Design
- Calm editorial coffee aesthetic.
- Clear typography, large touch targets, and strong contrast.
- Do not add stock photography or external fonts that require network access.

## Saved profile behavior
- Treat coffee-bean profiles and equipment profiles as first-class local data.
- Coffee profiles should support country/origin, bean or lot name, variety, processing method, roaster, and roast date.
- Equipment profiles should support grinder, dripper, filter paper, kettle, scale/timer, and optional other equipment.
- Preserve the opt-in "remember last brew" behavior and keep all remembered values on-device.
- Any future profile editing must avoid creating accidental duplicates and must retain export/import compatibility.
