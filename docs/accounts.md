# Topdeck account setup

The extension works on its own. To try Google sign-in, deploy the small Next.js app in this repository. You can complete the hosted setup from your Mac without building the backend locally. Allow about 10–15 minutes if you already have the database and Google client.

**Scope** • The backend stores one owner's name, verified email, Google account identifier, short-lived login grants and revocable sessions. Checkout, cards, point values and preferences stay local. Spending and Credits still use sample data. There is no Plaid connection or banking secret in this release.

## 1. Get the extension ID

If you use an unpacked build, back up the folder and replace its contents with the extension build from this release. Keep the same Chrome profile and the same folder containing `manifest.json`. Reload the existing entry on `chrome://extensions`. Removing it can lose your wallet. For a source build, follow [Updating an existing installation](../README.md#updating-an-existing-installation).

In **Topdeck → Settings → Account → Set up sign-in**, copy the 32-letter **Extension ID**. Leave the server field blank until step 5. The ID can also be found in Chrome's extensions page with Developer mode on.

## 2. Deploy the development backend

1. On [Vercel](https://vercel.com/new), import `ericz23/dynamic-card-router` from GitHub. Use your existing Neon team's Vercel workspace. Give this development project a distinct name, such as `topdeck-dev`.
2. Set **Root Directory** to `apps/web`, **Framework** to Next.js and **Node.js** to 24.x. Leave **Include source files outside of the Root Directory** enabled. The web pages share the extension's logo, fonts and landscape.
3. Use the default commands. The checked-in Vercel settings run the web build. Set `ENABLE_EXPERIMENTAL_COREPACK=1` for the pinned pnpm version. Deploy from `main`. The first build works without credentials. Sign-in stays disabled.
4. Copy the stable project domain from **Settings → Domains**, including `https://`, without a trailing slash. Use this same address everywhere. Avoid a commit-specific deployment URL.

**Environment names** • Vercel calls the stable deployment of any project **Production**. In this guide that means the stable deployment of your **development** project. It will use the development database and Google client only. When ready for real bank data, create a separate Vercel project, independent Neon project and Google client with new secrets. Keep previews isolated from both databases.

## 3. Connect your existing Neon database

In Vercel, choose **Storage → topdeck-development → Connect to Project**. Pick the development project from step 2. Select only its **Production** environment. Deselect Preview and leave automatic database branching off. If you connected it earlier, use **Projects → ⋯ → Update Project Connection** on the database.

Use the password-based Neon integration with the default names. Check that the Vercel project has `DATABASE_URL` for the pooled runtime and `DATABASE_URL_UNPOOLED` for migrations. If needed, set the direct connection as `DIRECT_URL`. The runtime expects the connection string to contain a database password. An OIDC-only Neon connection needs separate configuration.

## 4. Register Google and add server settings

In [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients), edit the **Topdeck Development** web client. Keep your localhost callback and add a second **Authorized redirect URI**, replacing the example host with the stable domain.

```text
https://YOUR-PROJECT.vercel.app/api/auth/callback/google
```

Save. Leave Authorized JavaScript origins empty for this server flow. If the app is in testing, include your email under **Audience → Test users**. Keep the downloaded credentials outside the repo. The client ID and client secret are the `web.client_id` and `web.client_secret` values in Google's JSON download.

In the Vercel development project's **Settings → Environment Variables**, add these to its **Production** environment only.

| Name | Value |
| --- | --- |
| `AUTH_URL` | Stable HTTPS origin from step 2, no callback path |
| `AUTH_GOOGLE_ID` | Google web client ID |
| `AUTH_GOOGLE_SECRET` | Google web client secret, stored as a Secret |
| `AUTH_SECRET` | Fresh random secret, stored as a Secret |
| `TOPDECK_OWNER_EMAIL` | Exact email of the Google account you will use |
| `TOPDECK_EXTENSION_ID` | Extension ID from step 1, without a URL or slash |

To generate and copy a fresh secret privately on macOS, run this in Terminal, then paste directly into the `AUTH_SECRET` field.

```sh
openssl rand -base64 32 | tr -d '\n' | pbcopy
```

Keep these values out of Chrome, chat, screenshots and Git. Never apply a `NEXT_PUBLIC_` or `WXT_PUBLIC_` prefix.

## 5. Redeploy and test

1. In **Deployments**, redeploy the latest `main` build after connecting Neon and saving the variables. A stable Vercel deployment with `DATABASE_URL` set runs `prisma migrate deploy` before building. It applies committed migrations without resetting the database. Future pushes to the connected branch use the same setup.
2. Visit the stable domain followed by `/api/health`. Expect `{"ready":true}`. This checks configuration and database tables. The Google sign-in below checks the credentials.
3. Open the stable domain and copy its address. In **Topdeck → Settings → Account → Set up sign-in**, paste it into **Topdeck server URL**. Use only a deployment you control.
4. Click **Sign in with Google**, allow access to the chosen server if prompted, then click **Continue with Google**. Choose the owner account. Chrome should close the sign-in window and show your email in Settings.
5. Reload Chrome, verify the account is still signed in, and confirm the wallet and point values are unchanged. **Sign out** should leave the wallet working and remember the server for next time. **Reset all local data** removes the wallet and forgets the server too.

### Troubleshooting

- **Health returns 503 or sign-in unavailable.** Check the domain matches `AUTH_URL`, the variable names and environment, and the migration step in the latest deployment. Redeploy after changes. If the application is behind Vercel team authentication, use the stable project domain reachable by Chrome.
- **Google reports redirect_uri_mismatch.** Compare scheme, domain and the exact callback path in step 4. Allow time for Google to apply the change. Check that the web client belongs to the correct project.
- **Wrong extension ID.** Copy the ID from the actual unpacked extension and update the Vercel setting. Redeploy. Moving the unpacked folder can change this ID.
- **Wrong Google user.** Only the configured verified email is accepted. On first sign-in Topdeck records its permanent Google subject. Another identity cannot inherit that user's rows.
- **Offline.** Retry when back online. Signing out offline clears the device token immediately but cannot confirm server revocation. Lost or inaccessible sessions expire after 30 days. To invalidate every session on this single-user server, run `DELETE FROM "ExtensionSession";` in the correct Neon SQL editor.

## Optional local backend

Use Node 24 and the repository's pinned pnpm version. Use a separate development database with a direct migration URL. Keep the original Google redirect `http://localhost:3000/api/auth/callback/google`.

```sh
pnpm install --frozen-lockfile
cp -n apps/web/.env.example apps/web/.env.local
```

Fill in the ignored file using the table above and your development database URLs, with `AUTH_URL=http://localhost:3000`. Run `pnpm web:migrate` and `pnpm web:dev` from the repo root. In Settings use `http://localhost:3000`. No local server is required when using Vercel.

## Implementation and checks

- Chrome launches a user-initiated web flow. Auth.js checks Google OpenID Connect, state, nonce and PKCE. A separate state and PKCE challenge bind the extension to the resulting one-minute, single-use grant. The return destination is fixed by the configured extension ID.
- The server stores only hashes of extension grants and session tokens. The extension keeps its opaque token in trusted local extension storage, separate from the wallet. It omits cookies and rejects redirects on API requests. The host and extension ID checks supplement bearer authentication. A valid extension ID alone grants no account access.
- The schema includes empty tables for later bank connections, account mappings, transactions, credit periods, credit events and sync history. No Google access or refresh tokens are stored.
- `pnpm verify` covers the extension. The backend CI job uses an isolated PostgreSQL service with the database name `topdeck_test`. For local integration checks, set `TOPDECK_TEST_DATABASE_URL` to a disposable loopback database named `topdeck_test`, migrate that database, then run `pnpm web:verify` with port 3000 free. The smoke test starts the built server with a test-only OpenID provider. It checks rejected and approved sign-in, token exchange, replay protection, session lookup and revocation. No external credentials are needed.

See [Neon's Vercel integration](https://neon.com/docs/guides/vercel-managed-integration), [Vercel monorepos](https://vercel.com/docs/monorepos), [Google web authentication](https://developers.google.com/identity/protocols/oauth2/web-server) and [Auth.js for Google](https://authjs.dev/getting-started/providers/google).
