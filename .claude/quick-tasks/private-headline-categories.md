# Private headline categories

**Type:** bug fix
**Component:** TenK GitSite
**Status:** published

## Summary

Add the Tactical Permanent headlines and New headlines sections to private live meetings.

## Approach

- [x] Split private headlines by permanent status.
- [x] Add separate create forms for permanent and new headlines.
- [x] Keep saves scoped to the private meeting and date.
- [x] Keep read, edit, sort, detail, and source-link controls.
- [x] Build and publish the SPA.

## Verification

The production build and TypeScript check pass. Private headlines will be checked on the live meeting page after deployment.
