# Jesus Film English Stream Error

Investigation date: 2026-10-07

## Summary

The English Jesus Film language lookup resolves to Arclight ID `529`. The ID is valid: its chapters endpoint returns metadata with a duration of 7,673,728 milliseconds. However, requesting the stream with only `arclight_id=529` returns HTTP 500.

This is not evidence that English should use ID `52900`. That ID returns HTTP 200 from the stream endpoint, but its chapters endpoint returns HTTP 404, and the language lookup does not map English to it.

## Observed Results

| Request | Result |
| --- | --- |
| Language lookup for `eng` | `529` |
| Language lookup for `prs` | `53400` |
| Chapters for ID `529` | HTTP 200; metadata returned |
| Stream for ID `529` without a chapter ID | HTTP 500 |
| Stream for ID `529` with chapter ID `1_jf6101-0-0` | HTTP 200; HLS content type |
| Stream for ID `53400` without a chapter ID | HTTP 200; HLS content type |
| Chapters for ID `52900` | HTTP 404 |
| Stream for ID `52900` without a chapter ID | HTTP 200; HLS content type |

All checks were made through the local API proxy. Credentials are intentionally omitted.

## Likely Cause

The app builds the player URL with only `arclight_id` in `pages/jesusFilm.js`. For English ID `529`, the upstream stream endpoint returns an error for that request shape but succeeds when a chapter ID is supplied. The `prs` stream succeeds without one. This points to differing upstream endpoint behavior for the English resource, rather than an incorrect English mapping.

The successful response for ID `52900` does not establish that it is the correct English resource: its chapter lookup fails and the language service does not select it.

## Follow-Up

Ask the DBP API team whether the English stream endpoint is expected to support a request with only `arclight_id=529`, and provide the failing request timestamp and any upstream request ID available in server logs. If a chapter ID is required for English, confirm the intended playlist/selection behavior before changing the app.

The shared retry helper does not retry HTTP 500 responses; it retries only selected network errors such as timeouts and connection resets.