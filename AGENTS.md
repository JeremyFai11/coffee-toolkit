# Codex project instructions

## Product goal
Build a privacy-first Traditional Chinese coffee toolkit for home brewers. Keep it useful to skilled coffee users without making unsupported claims about one universally correct recipe.

## Non-negotiable constraints
- No backend or account. Full coffee records remain on-device unless the user explicitly exports or shares a file.
- Beta analytics must be separately opt-in, use only the central analytics service, and stay disabled in development by default.
- Never send free text, names, emails, form contents, URL query parameters, API request/response content, full recipes, precise brew values, tasting notes, or other personal data to analytics.
- Session Replay and standalone brew-data sharing are hard-disabled for the initial Beta. Only allowlisted anonymous product events may be sent after explicit analytics consent.
- Do not add tracking pixels, ad technology, or third-party APIs beyond the approved privacy-controlled PostHog Web SDK.
- Keep the interface mobile-first and accessible.
- Use Traditional Chinese UI copy.
- Never label the cupping score as an official SCA score; it is a personal reference scale.
- Preserve JSON import/export compatibility when changing the data model; add migrations if needed.
- Avoid collecting names, email addresses, phone numbers, location, or other personal information.

## Engineering
- Prefer vanilla HTML/CSS/JavaScript unless a framework provides clear value.
- Put pure calculations in `logic.js` and cover them with Node tests.
- Run `pnpm check` before completing a task.
- Keep offline PWA assets current through the production service-worker generation in `vite.config.js`.

## Design
- Calm editorial coffee aesthetic.
- Clear typography, large touch targets, and strong contrast.
- Do not add stock photography or external fonts that require network access.

## Saved profile behavior
- Treat coffee-bean profiles and equipment profiles as first-class local data.
- Grinder identity and its scale system must take priority over bean metadata in grind recommendations. Changing to another grinder must never retain the previous grinder's numeric setting.
- Unknown or calibration-unsafe grinders must not receive a guessed numeric recommendation, even when matching bean history exists.
- Coffee profiles should support country/origin, bean or lot name, variety, processing method, roaster, and roast date.
- Equipment profiles should support grinder, dripper, filter paper, kettle, scale/timer, and optional other equipment.
- Preserve the opt-in "remember last brew" behavior and keep all remembered values on-device.
- Any future profile editing must avoid creating accidental duplicates and must retain export/import compatibility.
