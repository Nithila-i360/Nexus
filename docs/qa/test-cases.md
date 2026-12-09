# Core browser QA

## Automated checks

- Cursor round-trip and malformed-cursor rejection.
- Mixed MongoDB reference normalization.
- Safe defaults for absent optional fields and metadata.
- Rejection of relationship records missing required parents.
- Connection-string validation.
- TypeScript, ESLint, unit tests, and production build.

## Manual smoke test

1. Open `/connect`, verify invalid and unreachable URIs show credential-safe errors, then connect with a read-only URI.
2. Confirm `/dashboard` shows organisation, site, gate, and device counts.
3. Expand every sidebar level, follow links, collapse nodes, and load more than one branch page.
4. Follow Organisation → Site → Gate → Device using tables and breadcrumbs.
5. Verify organisation fields/sites/groups, site fields/features/gates, gate fields/devices/pairs, and device pair/partner/provisioning data.
6. Search devices from the header by name, serial number, and brand; load another result page.
7. Open malformed and missing entity IDs and confirm the not-found UI.
8. Disconnect and confirm dashboard pages and stale load-more requests return to `/connect`.
9. Repeat the main flow with keyboard navigation and a narrow viewport.

## API failures

- Invalid resource, ObjectId, cursor, missing parent, or oversized query returns `400`.
- A browse request without an active connection returns `409 { "error": "connection_required" }`.
- Unexpected database errors return a generic `500` without credentials or topology.
