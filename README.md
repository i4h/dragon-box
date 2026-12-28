# Dragon box

A treasure box for a child, guarded by a dragon that opens it when it hears the
right secret words in the right voice. It is a toy, not a safe: nothing is
encrypted, so keep truly private things out of it.

So far there is only the voice test, at `/dragon-box/trial/`. It measures whether
the dragon can tell a child from a grown-up well enough.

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
