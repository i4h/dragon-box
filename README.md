# Dragon box

A treasure box for a child, guarded by a dragon that opens it when it hears the
right secret words in the right voice. It is a toy, not a safe: nothing is
encrypted, so keep truly private things out of it.

- The app: https://i4h.github.io/dragon-box/
- The voice test: https://i4h.github.io/dragon-box/trial/

Put the app on the phone's home screen before setting it up. It works without
internet. Treasures, voice samples and the PIN stay in the phone's browser storage;
nothing is sent anywhere. If the phone is lost, only a backup brings the treasures
back. A backup file holds pictures and texts unencrypted.

**The grown-up area:** hold the shield in the corner for a second, then enter the PIN.

## How it is built

- `src/voice/`: recording and comparing voices, without any page code
- `src/box/`: treasures, bin, backup, PIN and lock
- `src/dragon/`: the dragon, its lines and the reading voice
- `src/app/`: one file per screen
- `src/trial/`: the voice test page

A new version reaches the phone the next time the app is closed and opened again.

## The voice test

1. The child says the secret words four times, always the same way.
2. Practice, then tap "Set the dragon".
3. Do the check on another day, in short rounds. The page then shows the result.

Recordings stay in the phone's browser. Clearing the browser's data deletes them.
"Save to a file" writes them to a file **that contains real voices**. Put it in
`recordings/`, which git ignores, and never commit or publish it.

## Working on it

    npm install
    npm run dev                               # microphones work on localhost
    npm test                                  # sound engine and scoring
    npm run test:e2e -- --trace off           # the page, in a browser
    npm run score -- recordings/<file>.json   # score an exported file again

Every push to `main` is tested and published by GitHub Pages.
