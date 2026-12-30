# easyPaint

A lightweight Paint in the browser: paste a screenshot, mark something in red, add a note, cut it and paste it into Discord.

## Getting started

```bash
npm install
npm run dev
```

`npm run build` creates a static version in `dist/` that can be hosted anywhere. The clipboard only works on `https` or `localhost`.

The built version can be installed as an app: in Chrome with the install icon in the address bar, in Safari with File > Add to Dock. It then also works offline.

## How it works

- Every image, drawing, shape and text is a separate object that can be moved at any time. The panel on the right shows them as layers.
- Pencil strokes drawn quickly next to each other become one object.
- Erasing and cutting never destroy pixels: the holes are stored with the object (`erase`).
- The last canvas is saved in IndexedDB, so reloading the page loses nothing.
- The desk behind the canvas picks up a blurred tint of its colors (`src/lib/ambient.ts`).

Saving opens the system "Save as" window in Chrome and Edge. Safari and Firefox do not offer it to web pages, so there the app asks for a name and downloads the file.

Press `?` in the app for the list of shortcuts.

## Code

| Folder | Contents |
| --- | --- |
| `src/store` | state (Zustand), history, actions, view |
| `src/stage` | canvas, pointer gestures, handles, text editing |
| `src/lib` | rendering, shapes, clipboard, flood fill, storage |
| `src/components` | toolbars, layers, menu, color picker |

Made by Jakub Błaszczyk, 2026
