# Home Cinema

A Windows and Mac app that controls a Marantz CINEMA 50 on the home network. Two people use it with the same receiver. The people asking for changes may not be programmers: explain things in plain words, and do the technical steps for them.

## Rules that always apply

1. **Never send anything to the real receiver while working on the app.** Someone may be watching a film. Use `npm run practice` and `npm test`, which only reach a pretend receiver on this computer.
2. **Speaker Preset 2 is protected.** Nothing may change its sound unless the person has unlocked it in the app. Keep the lock on by default and keep its tests.
3. **Keep the volume limit** (75 unless changed in Settings), and never send a volume jump the person didn't ask for.
4. **This repository is public.** The owner chose to include the five original presets (`src/originals.json`); don't rename or change them unless asked. Never commit other presets, room measurements, `.avr` or `.ady` files, addresses, names or emails. Tests use the made-up room in `test/sample.js`.
5. **Preset sharing never overwrites or deletes** the other person's presets. The rules are in `src/merge.js`.
6. Don't weaken the window's security settings, the content policy in `ui/index.html`, or the lists of allowed commands in `main.js` and `receiver.js`.
7. Words in the app are short and plain, with no audio jargon. The look is dark with amber highlights, and blue-green for bass.

## Making a change

Needs Node 24 and Git, plus the GitHub command line (`gh`), signed in to the person's own account.

1. First time: `gh repo fork Tanish-o/home-cinema --clone`, then `npm ci` inside it. Later: `gh repo sync --source Tanish-o/home-cinema` and `git pull` on `main` before starting.
2. Make a branch, then make the change.
3. Try it with `npm run practice`, and look at the screen you changed.
4. Run `npm test`. Add a check for new behaviour in `test/controls.js` or `test/sharing.js`. Screenshots land in `test/output/`.
5. Raise `version` with `npm version patch --no-git-tag-version` (`minor` for a new feature). Without a new version number, nobody gets the update.
6. Commit using GitHub's private email address, not a real one, then push the branch and open a pull request: `gh pr create --repo Tanish-o/home-cinema`. Describe what will look or sound different.
7. GitHub tests it on Windows. If a check fails, fix it. The owner then approves by merging. Don't publish releases by hand.

After merging, GitHub builds the installer and publishes it. Windows copies update themselves when the app closes. The Mac copy is built with `npm run mac` on the owner's Mac.

If the person only wants a different **sound**, they don't need code: they can change it in the app and save a preset, which is shared automatically at home.

## Where things are

- `main.js`: window, files, updates, and the only door between the screen and the computer (`preload.js` lists what passes through)
- `receiver.js`: the live line to the receiver (port 23) and its web pages (port 11080)
- `sync.js`: finds the other computer at home and swaps presets. The Mac answers and the PC calls, because Windows blocks incoming connections.
- `src/store.js`: the app's state, every sound change, undo, presets
- `src/originals.json`: the presets every new install starts with
- `src/models.js`: speakers, receiver message format. Levels are 50 for 0 dB, and `535` means 53.5.
- `src/theatre.jsx` and `src/scene.js`: the 3D room. `src/tabs.jsx`: the other tabs. `src/parts.jsx`: sliders, faders, buttons.
- `ui/style.css`: the look. `ui/app.js` is generated, so don't edit it.
- `test/receiver.js`: the pretend receiver
