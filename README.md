# Idle Heroes Defense

Playable responsive tower-defense webgame prototype using Canvas 2D and ES modules.

## Run

```bash
npm run dev
```

Open `http://localhost:4173`.

## Gameplay

- Start waves and defend the gate.
- Heroes automatically target enemies in range.
- Select a hero to inspect and upgrade it.
- Use Meteor and Divine Shield abilities.
- Pause or change simulation speed.
- Progress is saved in `localStorage`.

## Structure

```text
assets/
  css/       Responsive HUD and game layout
  icons/     Standalone SVG interface assets
  js/        Configuration, entities, game loop
index.html   Game shell
server.mjs   Dependency-free local server
```

This first slice intentionally excludes accounts, multiplayer, backend persistence, audio, and a full content pipeline.
