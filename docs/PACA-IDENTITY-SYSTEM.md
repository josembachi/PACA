# PACA Identity System (PIS)

## Identity model

- One permanent PACA identity per existing Supabase Auth user.
- The public ID is a locator, never a password or bearer credential.
- Web and Mobile share the same Supabase Auth user and application data.
- Existing Web authentication methods remain unchanged.

## Pairing and recovery

1. Mobile creates a random device UUID and requests pairing with the user's PACA public ID.
2. The Edge Function creates a short-lived pending request and returns a high-entropy polling secret to that installation.
3. The authenticated Web account lists pending requests and explicitly approves the expected device.
4. Approval generates a Supabase Auth magic-link token hash without sending an email. The Web displays a one-time eight-digit approval code.
5. Mobile sends the request ID, polling secret, and code to the Edge Function.
6. The Edge Function validates all values, consumes the request once, and returns the token hash.
7. Mobile exchanges the token hash with auth.verifyOtp({ type: "magiclink" }), obtaining a normal Supabase session for the existing user.
8. Mobile registers its device under the same Auth user ID.

## Security requirements

- Never treat the public PACA ID as authentication.
- Never expose the Supabase service-role key to Web or Mobile.
- Pairing requests are server-only and have RLS enabled with no client table grants.
- Approval requires a valid Web Supabase session and matching auth.uid().
- Pairing codes expire after five minutes and are single-use.
- Polling secrets are generated server-side and stored only as SHA-256 hashes.
- Rate-limit new requests per identity.
- Revoke device records when a device is lost.
- Do not return or log magic-link token hashes except once to the paired Mobile client after approval.
- A lost Mobile session is recovered through an authenticated Web approval, not through the public ID alone.

## Current implementation boundary

The SQL migration creates identities for existing and future Auth users. The paca-identity Edge Function implements pairing requests, Web approval, one-time completion, and device registration. UI integration must call this function and must never access pairing secrets directly through PostgREST.
