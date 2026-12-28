# Kanban Board Lite

A three-column task board built with HTML5, CSS3 and vanilla JavaScript.

## Run locally

Open `index.html` in a browser. No package installation or build step is required.

## Features

- Drag and drop cards
- Keyboard controls
- Card editor with checklist
- Labels, filtering and search
- Due dates and board statistics
- Doing-column work-in-progress limit
- Browser `localStorage` persistence

## Project structure

```text
kanban-board-lite/
├── index.html
├── netlify.toml
├── vercel.json
├── DEPLOYMENT.md
├── css/
│   └── style.css
└── js/
    └── app.js
```

## Deploy

See [DEPLOYMENT.md](DEPLOYMENT.md) for Netlify and Vercel instructions.

**Important:** When deploying, select the `kanban-board-lite` folder (the folder containing `index.html`) as the project/root directory. This is a static site; do not set a build command.

## Note

Native drag and drop can be unreliable on touch screens. On a phone, tap a card and change its Column.
