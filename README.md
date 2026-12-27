# Galefall

An original 3D battle royale that runs in a browser. Up to 40 fighters drop from the airship *Windrunner* onto an island, loot, build and fight while a storm called the Gale closes in. The last one standing wins. Your opponents are computer-controlled; there is no online multiplayer.

## Play

Open `dist/galefall.html` in Chrome, Edge or another current browser. It is one file and needs no install, server or internet connection.

On first launch choose **PC Mode** (high quality) or **Chromebook Mode** (lighter graphics, adaptive resolution). You can change this in Settings.

## Controls

Every keyboard and controller action except a few fixed ones can be changed in Settings.

| Action | Keyboard and mouse | Xbox controller |
| --- | --- | --- |
| Move, look | WASD, mouse | Left stick, right stick |
| Jump, leave ship, glide | Space | A |
| Sprint, crouch | Shift, C | L3, R3 |
| Fire, aim | Left click, right click | RT, LT |
| Reload | R | X |
| Pick up, open (hold) | E | X |
| Breaker (gathering tool) | F | Y |
| Weapon slots | 1–5, wheel | LB, RB |
| Quick heal | H | D-pad down |
| Build mode | Q | B |
| Wall, floor, ramp, roof | 1–4, then click | RT, RB, LT, LB |
| Edit a wall | G | X |
| Map, inventory, pause | M, Tab, Esc | View, D-pad up, Menu |

## Development

The game is plain JavaScript modules with no build step.

```bash
npm start
```

serves it at http://127.0.0.1:8080/.

```bash
npm test
```

runs the rules tests and full bot matches in Node. `tests/browser.mjs` plays the game in Chromium with keyboard, mouse and an emulated controller (needs Playwright; see the top of the file).

```bash
npm run build
```

writes `dist/galefall.html` (needs `esbuild` at build time only).

| Folder | Contents |
| --- | --- |
| `src/sim` | Rules: terrain, map, movement, combat, building, loot, storm, bots. No browser code. |
| `src/view` | Rendering: island, characters, weapons, sky, effects, quality levels |
| `src/audio` | Synthesised sound effects, ambience and music |
| `src/ui` | HUD and menus |
| `src/main.js`, `src/input.js`, `src/player.js`, `src/progress.js` | Game loop, input, player control, saves |

## Known limitations

- Tested in headless Chromium with software rendering only. Frame rate on real graphics hardware and on a real Chromebook has not been measured.
- Controller support was tested with an emulated standard gamepad, not a physical one.
- Firefox and Safari have not been tested.
- Solo play against bots only. Editing applies to walls: they can become a window, a door or solid again.
- Progress is stored in the browser. Clearing site data erases it, and the same save is not shared between browsers or devices.
- If the page is embedded where mouse capture is blocked, looking around works by moving the cursor and holding it near the screen edge.
