# cron-helper

A small web page: paste a cron line, see what it means in plain English and when it will run next.

Live page: https://adviklall.github.io/cron-helper-b2/

- Logic lives in `src/cron.js` (an ES module): `nextRuns(expression, from, count)` and `describe(expression)`. It follows the five-field format in crontab(5).
- Tests: `npm test` (Node's built-in test runner, no dependencies).
- `index.html` is the page. It imports `src/cron.js`.
- Every push to `main` runs the tests; if they pass, the site is published to GitHub Pages (see `.github/workflows/ci.yml`).
