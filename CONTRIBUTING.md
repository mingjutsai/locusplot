# Contributing

Bug reports and pull requests are welcome on [GitHub](https://github.com/mingjutsai/locusplot).

- Report a bug with the smallest props that show it (a spec JSON for `locusplot render` is ideal) and the browser or
  Node version.
- Keep the component free of runtime dependencies (React and React DOM are peers); static rendering may use optional
  dependencies.
- Keep drawing deterministic: no random ids, no measured text, a defined order for every list that is drawn.
- Run before a pull request (Node 20 or later):

  ```bash
  npm test
  npm run build
  npm run dev -- --port 5181 &
  BROWSER=chromium npm run test:browser && BROWSER=firefox npm run test:browser
  node test/browser/features.test.mjs
  ```

- Add a unit test for any new pure function and a browser check for any new prop, and note the change in
  CHANGELOG.md.

By contributing you agree that your contribution is released under the MIT licence of this repository.
