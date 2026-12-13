# VamiGuard Browser Extension

VamiGuard helps users review and redact sensitive text and supported attachments before sending them to AI chat services.

## Build and test

Install Node.js and npm, then run:

```sh
npm ci
npm test
npm run build
```

In Chrome or Edge, open the extensions page, enable Developer mode, and choose **Load unpacked**. Select the generated `build/chrome-mv3-prod` folder. Use `npm run dev` for local development.

Open a pull request for contributions. Include a short description and the test results.

Flag assets are covered by the license in `assets/flags/LICENSE`.
