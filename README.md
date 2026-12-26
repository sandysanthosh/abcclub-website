# ABC Club — STARWALT membership intake

Standalone snapshot of the public ABC Club frontend, with the homepage age badge removed and a consent-based membership enquiry flow. This is compiled frontend code, not the original React/Vite source.

## Submission flow

- User enters details and explicitly consents to STARWALT processing the enquiry.
- The form validates required fields, adult eligibility (18–34), Indian mobile format and email. The under-35 eligibility rule was retained.
- It calls the deployed Supabase Edge Function using the project **public anon key only**. Server credentials are read from environment variables on the server; never expose a service-role key in this repository.
- Database RLS blocks public reads and writes. The server-only RPC saves one record per request UUID and applies group and per-contact rate limits.
- An hourly condition-watch automation uses the connected STARWALT Gmail account to deliver new consented submissions only to starwaltcompany@gmail.com. Delivery status is recorded; duplicate emails are checked by submission UUID.
- The site shows success only after storage succeeds; email notification may arrive up to roughly one hour later, subject to task availability.

## Deployment and privacy

The original live domain is untouched. GitHub Pages must be enabled for this separate repository before its browser version goes live. The updated Android APK can use a bundled website snapshot and the same backend. Do not send test enquiries from real applicant accounts. The public repository contains application code and public assets, never submission records. Do not publish database dumps or applicant information.

Backend implementation for maintenance is in `backend/schema.sql` and `backend/index.ts`. The migration was applied and the function is deployed in the existing STARWALT Business project. Do not rerun the schema blindly.

Verified with a synthetic submission: missing consent rejected, accepted submission stored once despite duplicate retry, and a test notification reached the STARWALT inbox. Physical device testing and GitHub Pages browser deployment remain pending.
