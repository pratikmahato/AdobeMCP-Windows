# Contributing

Thanks for helping. Bug reports, fixes and new tools are all welcome.

## How changes get in

1. Fork the repository, or create a branch if you have been added as a collaborator.
2. Make one focused change, with a test for it.
3. Run `npm test`. It needs Node 20 or newer and no Adobe app.
4. Open a pull request into `main` and say what you tested, and on which system and app version.

The offline tests run on Windows and macOS for every pull request. The maintainer reviews and merges.

## Rules that keep it safe

- No runtime dependencies. The server uses only Node's standard library.
- Never commit passwords, tokens, client files, fonts or licensed artwork. Use the generated placeholders in tests.
- Code in `jsx/` runs inside Illustrator, Photoshop or InDesign, so it must be ES3. The tests check this.
- Tools must not overwrite a file unless the caller passes `overwrite: true`.
- Anything that starts a process, runs a script or writes a file needs extra care in review. Say so in the pull request.

## Live tests

`npm run test:live` and the similar commands create documents in the real apps. Save and close your own work first.
Read a stranger's branch before you run it on your computer.
