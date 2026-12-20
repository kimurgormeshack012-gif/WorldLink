# WorldLink

WorldLink is an Android-focused social networking application built with React Native and Expo. The project aims to bring social discovery, profiles, posts, stories, short-form media, and messaging into one mobile experience.

> **Project status: Active development / demo.** Several features are still previews or incomplete integrations. A successful APK build confirms packaging, not production readiness.

## Project goals

- Help people discover and connect with communities.
- Provide a mobile-first social experience.
- Support profiles, posts, stories, and media experiences.
- Build reliable messaging and notifications.
- Prioritize privacy, account security, and user safety.

## Technology

- React Native and Expo
- JavaScript
- Expo Application Services (EAS) for cloud builds
- Supabase-related backend starter assets

See `package.json`, `app.json`, and `eas.json` for the exact versions and build configuration.

## Getting started

1. Install a supported Node.js LTS release.
2. Clone this repository.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Start Expo:

   ```bash
   npx expo start
   ```

Follow the Expo CLI instructions to open the app on a development device or emulator.

## Android builds

The repository includes EAS configuration and a GitHub Actions workflow. Review the workflow in `.github/workflows/` before running it.

A workflow using EAS may require an Expo account and a repository secret named `EXPO_TOKEN`. Add secrets only through GitHub repository settings; never commit them to source control.

## Current limitations

Existing project notes identify registration/login, posts, messages, and reporting as incomplete or demo/local-only in the current implementation. Verify each feature before relying on it.

- A successful APK build only verifies packaging.
- Backend authentication and data persistence must be implemented and tested.
- Reporting and blocking must be enforced by trusted backend services.
- Privacy, moderation, and security reviews are required before public release.

## Project documentation

- [Contributing guide](CONTRIBUTING.md)
- [Development roadmap](ROADMAP.md)
- [Security policy](SECURITY.md)
- [Funding status](.github/FUNDING.yml)

## Security

Never commit API keys, access tokens, service-role keys, passwords, signing credentials, or personal user data. Use local environment files excluded from Git and GitHub Actions secrets where appropriate. See [SECURITY.md](SECURITY.md) for reporting security concerns.

## Funding

Funding links are not enabled at this time. GitHub Sponsors does not offer direct M-Pesa payouts. No personal M-Pesa number or unverified payment link is published here. Any future funding channel will be added only after eligibility and payout arrangements are verified.

## Contributing

Contributions, bug reports, and constructive suggestions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting changes.
