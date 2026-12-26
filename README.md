# ABC Club — homepage banner update

This is a standalone snapshot of the publicly deployed frontend from https://www.abcclub.in/, prepared for the requested client change. It contains the compiled browser bundle and public assets, not the original React/Vite source project, original server or database.

## Requested change
Removed the complete homepage badge reading **EXCLUSIVELY FOR ENTREPRENEURS UNDER 35** from the compiled React component, preserving the heading, membership and meeting buttons, layout, and surrounding content.

Other age-related copy, eligibility logic and SEO metadata are unchanged. The request was to remove only the highlighted banner.

## Preview
Run `python -m http.server 8000` from this directory and open http://localhost:8000/. Local resource paths are relative to support hosting the files under a repository subpath. External web fonts and services remain external.

## Important
Keep this client snapshot in a private repository unless public publication is explicitly authorized. The existing live domain is not modified. The original deployed bundle retains its external membership submission API endpoint; do not submit test memberships or publish this snapshot until production API ownership, permissions and environment settings have been reviewed. Use the original source repository for long-term maintenance if the owner can provide it.

## Validation
JavaScript syntax and an exact-difference check passed. The local Chromium binary was unavailable, so a rendered browser preview and membership submission test were not performed.
