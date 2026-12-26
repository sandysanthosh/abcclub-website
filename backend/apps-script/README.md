# ABC Club direct Gmail delivery

The signed Google Apps Script relay sends only to starwaltcompany@gmail.com. MailApp is used instead of broad Gmail inbox access. The current hourly automation remains the retry backup.

## One-time setup (STARWALT Google account)
1. Open https://script.google.com/new while signed into starwaltcompany@gmail.com. Paste the contents of Code.gs into the editor and save.
2. In Apps Script project settings, add the script property `ABC_MAIL_HMAC`. The value is the secret named `abcclub_gmail_hmac` in the STARWALT Business Supabase Vault. Copy between authorized dashboards; do not paste the signing key into GitHub, app source, or chat.
3. Select and run `verifySetup` to approve MailApp sending and verify the authorized account.
4. Deploy → New deployment → Web app. Execute as Me (STARWALT account); Who has access: Anyone (the POST handler requires a valid timestamped HMAC signature and fixed recipient). Copy the /exec deployment URL.
5. Provide the deployment URL for secure Vault configuration, backend activation and a synthetic end-to-end verification. No applicant data should be sent to the relay until setup is verified.

## Security
No signing key is present in this repository. Requests require an HMAC-SHA256 signature over timestamp + '.' + payload, expire after five minutes, and are limited to a fixed recipient and consented record. The dispatch claim is server-role only; the hourly backup is retained. The Supabase migration and signing key were prepared, while the revised edge function requires deployment verification after Google authorization. The old application-to-database intake is not replaced by the setup files.
