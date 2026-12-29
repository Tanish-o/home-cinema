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

Both people work directly on `main`. There is no approval step, so the tests matter: a change with a new version number goes to everyone.

1. First time: `gh repo clone Tanish-o/home-cinema`, then `npm ci` inside it. If the account can't push, the person needs to accept the invitation at https://github.com/Tanish-o/home-cinema/invitations. Set this folder's Git email to the account's private one: `git config user.email "<id>+<login>@users.noreply.github.com"` (`gh api user` shows both).
2. Before every change: `git pull --rebase`, so you start from the other person's latest work.
3. Make the change. Try it with `npm run practice`, and look at the screen you changed.
4. Run `npm test`. Add a check for new behaviour in `test/controls.js` or `test/sharing.js`. Screenshots land in `test/output/`. Don't send a change that fails.
5. Raise `version` with `npm version patch --no-git-tag-version` (`minor` for a new feature). Without a new version number, nobody gets the update.
6. Commit with a message that says in plain words what will look or sound different, because the other person reads it when they pull. Then `git pull --rebase` and `git push`. If both people changed the same thing, keep both intentions or ask. Never force-push, and never undo the other person's work without asking.
7. GitHub tests it on Windows, then publishes it if the version is new. If the tests fail, nothing is published: fix it and push again. Don't publish releases by hand.

Every installed copy, Windows and Mac, looks for a new version when it opens and every hour, and installs it when the app closes. So both people get every published change, whoever made it.

If the person only wants a different **sound**, they don't need code: they can change it in the app and save a preset, which is shared automatically at home.

## Where things are

- `main.js`: window, files, updates, and the only door between the screen and the computer (`preload.js` lists what passes through)
- `receiver.js`: the live line to the receiver (port 23) and its web pages (port 11080)
- `update-mac.js`: the Mac's own updater, because the usual one needs a paid Apple account. Windows uses `electron-updater`.
- `sync.js`: finds the other computer at home and swaps presets. The Mac answers and the PC calls, because Windows blocks incoming connections.
- `src/store.js`: the app's state, every sound change, undo, presets
- `src/originals.json`: the presets every new install starts with
- `src/models.js`: speakers, receiver message format. Levels are 50 for 0 dB, and `535` means 53.5.
- `src/theatre.jsx` and `src/scene.js`: the 3D room. `src/tabs.jsx`: the other tabs. `src/parts.jsx`: sliders, faders, buttons.
- `src/seats.js` and `src/seats.jsx`: balance for the seats in use. `src/clarity.jsx` and `src/eq.jsx`: tone. `audyssey.js`: reads `.ady` files.
- `ui/style.css`: the look. `ui/app.js` is generated, so don't edit it.
- `test/receiver.js`: the pretend receiver
