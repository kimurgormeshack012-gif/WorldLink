# WorldLink Roadmap

This roadmap describes development priorities. Items are goals, not claims that features are complete or promises of delivery dates. Priorities may change as the project is tested.

## 1. Stabilize the current app

- [ ] Keep Expo configuration and dependencies consistent.
- [ ] Verify navigation and screen imports.
- [ ] Test Android builds on supported devices.
- [ ] Resolve crashes, accessibility issues, and high-priority UI defects.
- [ ] Document known limitations.

## 2. Backend and account security

- [ ] Connect authentication to the intended backend.
- [ ] Implement secure session handling and account recovery.
- [ ] Apply database access controls and row-level security.
- [ ] Keep service-role keys and private credentials server-side.
- [ ] Add safe account deletion and data-management flows.

## 3. Core social features

- [ ] Implement persistent profiles and profile settings.
- [ ] Implement posts, comments, reactions, and feeds using the backend.
- [ ] Implement follow and unfollow relationships.
- [ ] Implement reliable messaging and notifications.
- [ ] Implement media upload, storage permissions, and cleanup.

## 4. Trust, safety, and privacy

- [ ] Make blocking and reporting work server-side.
- [ ] Establish a moderation review process.
- [ ] Add rate limits and abuse prevention.
- [ ] Publish accurate privacy and terms documents.
- [ ] Test privacy controls and data access boundaries.

## 5. Quality and release readiness

- [ ] Add automated checks and meaningful tests.
- [ ] Test slow networks, offline behavior, and error recovery.
- [ ] Complete accessibility and performance reviews.
- [ ] Prepare store listing assets and support contact details.
- [ ] Complete a privacy, security, and release-readiness review.

## Current status

The existing README describes the app as a demo. A successful APK build confirms packaging only; it does not confirm that authentication, messaging, moderation, or other backend-dependent features are production-ready.
