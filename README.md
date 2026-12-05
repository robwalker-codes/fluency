# Fluency

Fluency is an offline-first multiplication trainer for adults. Practise all 144 ordered facts from 1 × 1 to 12 × 12, inspect the evidence behind each score and transfer your history with a local JSON backup.

## Run locally

Use Node.js 24 and npm. Run these commands in the repository root.

```sh
npm ci
npm run dev
```

For the installable, offline-capable application, use the production build.

```sh
npm run build
npm run preview -- --port 3000
```

The development server provides hot reload. The production preview serves the versioned service worker and precached assets. The application runs in the browser and stores learning data on the current origin.

## Verify

```sh
npm run format
npm run lint
npm run typecheck
npm test
npm run coverage
npm run build
npx playwright install --with-deps chromium firefox webkit
npm run e2e
npm run bench
npm audit --audit-level=moderate
```

To run only the Chromium suite using a system installation, use `FLUENCY_CHROMIUM=/usr/bin/chromium npm run e2e -- --project=chromium`. The suite starts its own production preview on port 4173. Format source changes with `npx prettier --write .`.

## Deploy

Build once and publish the entire contents of `dist/` to an HTTPS static host. The manifest, icon paths, assets and service worker are relative to the deployment directory. Keep its URL stable so returning browsers use the same origin and storage. For an existing host with SSH file access, substitute your deployment destination below.

```sh
npm ci
npm run build
rsync -av dist/ deploy@example.org:/var/www/fluency/
```

Serve JavaScript and CSS with their proper MIME types. Serve `index.html`, `manifest.webmanifest` and `sw.js` with revalidation. Hashed assets may use immutable caching. Upload new assets before replacing the entry page and worker. On the deployed origin, wait for **Offline ready**, reload offline and answer a question. Desktop Safari and iOS can use Add to Dock or Add to Home Screen.

## Documentation

- [User guide](docs/guide.md)
- [Architecture and decisions](docs/architecture.md)
- [Scoring, scheduling and reporting](docs/learning.md)
- [Storage and backup format](docs/data.md)
- [Verification report and requirements traceability](docs/verification.md)
- [Manual acceptance checklist](docs/manual.md)

The application uses locally bundled DM Sans, React, Lucide icons and Zod. Third-party notices accompany the static build.
