# Development workflow

Run `pnpm verify` for changes to the extension, its packages or its tests. If the local environment cannot launch Chrome, check the GitHub Actions **Verify extension** result for the exact commit. Report failures and distinguish skipped live checks from passes.

Cover changes to user-facing behavior with Playwright and add a regression test when fixing a browser bug. Review the synthetic wallet and popup screenshots for UI changes. Use temporary profiles and simulated checkouts. Keep real wallet data, account credentials and payment actions out of tests.

See [docs/testing.md](docs/testing.md) for browser setup, the live storefront check and screenshot locations.
