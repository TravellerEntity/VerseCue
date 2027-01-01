# Verspin

[Try Verspin](https://verspin.app/) · An intuitive, configurable browser-based karaoke editor for syncing lyrics to audio on desktop and mobile with support for a variety of lyric formats.

## Sync your first song

Open **New project** and choose an audio file, or select **Open demo** to try the editor. Paste your lyrics or import a lyrics file. Choose **Line** or **Word** mode, press Play, and tap the sync button as each line or word begins.

Replay a section in **Edit mode** to correct the timing. Switch to **View mode** to sing along with highlighted lyrics and instrumental countdowns.

## Save and export

Verspin saves projects in your browser. Download a `.verspin` file to back up your work or move it to another device. It includes your lyrics, timing, and any attached audio and artwork. Upload project also accepts older `.versecue` files.

Export synced lyrics as LRC, Enhanced LRC, TTML, SRT, WebVTT, or Lyricsfile YAML. Choose TXT for plain lyrics.

## Configure Google Drive

1. In [Google Cloud](https://console.cloud.google.com/apis/library/drive.googleapis.com), enable Google Drive API for your project. Configure Google Auth Platform branding, audience and data access. Request only `https://www.googleapis.com/auth/drive.appdata`. Add test users if the app is in testing.
2. Reuse the existing production client when moving domains. For a new deployment, create an OAuth client of type **Web application**. Add `https://verspin.app` as an authorized JavaScript origin. Leave off the project path. For local testing, also add `http://localhost:8000` and open the site at that origin.
3. Paste the public client ID ending in `.apps.googleusercontent.com` between the quotes in [dist/google-client.js](dist/google-client.js). Keep the client secret out of the repository. Push to main and let GitHub Pages deploy.
4. Open **Cloud sync** and sign in. Under **Load project → Cloud projects**, upload from **This device**. On a second device, sign in with the same account, select **Google Drive** and download the project. Test replacing and keeping separate copies with a disposable project.

Transfers are manual. The [private app folder](https://developers.google.com/workspace/drive/api/guides/appdata) is hidden from the Drive file browser. Keep the same Google Cloud project across deployments so users can reach their backups. Deleting Verspin’s hidden app data in Drive removes those backups. The [Google access token](https://developers.google.com/identity/oauth2/web/guides/use-token-model) lasts until Google expires or rejects it. Browser tabs use session storage. The installed app can restore a valid token after closing and reopening using encrypted data in local storage and a non-exportable key in IndexedDB. Both are accessible to scripts running on the same origin. Restricted storage may limit sign-in to the current window. Sign in again after expiration. Signing out clears the local session and leaves the Drive files intact.

## Run locally

From the repository root, serve the `dist` folder with Python 3. Generate the standalone legal pages first, as the Pages workflow does.

```sh
node scripts/legal-pages.cjs
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [localhost](http://localhost:8000) in your browser.

## Run tests

With Node.js 24 installed, run the following from the repository root.

```sh
node --test tests/*.test.js
```

With Playwright and Chrome installed, run `node scripts/test-cloud.cjs` for the two-device browser test. It intercepts Google sign-in and Drive requests and needs no credentials.
