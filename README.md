# VerseCue

[Try VerseCue](https://versecue.travellerentity.chatgpt.site) · An intuitive, configurable browser-based karaoke editor for syncing lyrics to audio on desktop and mobile with support for a variety of lyric formats.

## Sync your first song

Open **New project** and choose an audio file, or select **Open demo** to try the editor. Paste your lyrics or import a lyrics file. Choose **Line** or **Word** mode, press Play, and tap the sync button as each line or word begins.

Replay a section in **Edit mode** to correct the timing. Switch to **View mode** to sing along with highlighted lyrics and instrumental countdowns.

## Save and export

VerseCue saves projects in your browser. Download a `.versecue` file to back up your work or move it to another device. It includes your lyrics, timing, and any attached audio and artwork.

Export synced lyrics as LRC, Enhanced LRC, TTML, SRT, WebVTT, or Lyricsfile YAML. Choose TXT for plain lyrics.

## Run locally

From the repository root, serve the `dist` folder with Python 3. No build step is required.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [localhost](http://127.0.0.1:8000) in your browser.

## Run tests

With Node.js 24 installed, run the following from the repository root.

```sh
node --test tests/*.test.js
```
