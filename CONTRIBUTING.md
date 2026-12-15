# Contributing

Thanks for helping. Most contributions are a changed row in `data/directories.csv`.

## Set up

You need Node 22.18 or newer. The data scripts need nothing installed; lint, typecheck and build need `npm install`.

```sh
npm install
npm run validate       # every rule the data must meet
npm run format         # sorts the CSV, regenerates lists/ and the tables in README.md and SOURCES.md
npm test               # all tests
npm run lint && npm run typecheck
```

## Add a place

1. Add a line to `data/directories.csv`. Any position is fine; `npm run format` sorts it.
2. Fill in what you saw on the site, and `unknown` for what you did not see:
   - `id`: the host name with dots turned into hyphens (`example.com` becomes `example-com`). If the host already has a row, add the path (`reddit-com-r-startups`).
   - `method`, `cost`, `captcha`: only what the submit page shows. Put a price in `cost_note` only if it was on the page ("from $29"). Never estimate.
   - `status`, `http_status`, `checked_at`: enter `alive`, `200` and today's date, then run `node scripts/check-links.ts --id your-row-id`, which checks that one row and writes what it found.
   - `sources`: `own` for something you found yourself. For a public list, its key from `data/sources.json`.
   - `reach`: leave empty. It is Listaify's figure and only their rows carry it.
3. Run `npm run format` and `npm run validate`, and commit the CSV together with the regenerated files.
4. In the pull request, say how you know what you entered, and whether you run the place or are paid by it.

## Rules for the data

- **No copying from unlicensed lists.** A new source needs a licence that allows reuse (CC0, CC BY, MIT, the Unlicense and similar). Add it to `data/sources.json` with its licence and the notice it asks for, and link the licence in the pull request.
- **No personal data.** No email addresses anywhere (link the contact page), no names of private people.
- **No referral or tracking parameters** in addresses (`ref=`, `utm_...`, `via=`). The validator refuses them.
- **No invented numbers.** No prices, traffic or ranking figures that are not on the page or in a credited source.
- **Dead places move, they are not deleted.** Move the row to `data/dead.csv` with a short reason and the date you checked, so it is not added again.

## The monthly link check

The workflow in `.github/workflows/link-check.yml` opens a pull request on the first of each month. Reviewing it means opening each newly failing place in a browser. If it is really gone, move the row to `data/dead.csv` in the same pull request. Pull requests opened by the workflow do not start the CI workflow (a GitHub rule for its built-in token), so the link-check job runs the validator itself before it pushes.

## Code

- TypeScript, strict, run directly by Node with no build step for scripts. Only syntax that Node can strip: no enums, no parameter properties.
- No runtime dependencies, in the scripts or in the package.
- The link check may only ever send GET requests. A change that makes it submit, sign in or post will not be merged.
- Add a test for what you change. `test/check.test.ts` runs the checker against a local server; no test may call a real site.

## Licence of contributions

By contributing you agree that your changes to the data are licensed under CC BY 4.0 and your changes to the code under the MIT licence.

## Response times

This project is maintained by a small team. We read every issue and pull request, but replies are best effort and can take a few days. Small, focused pull requests with a test are the quickest to review and merge. For a security problem, follow [SECURITY.md](SECURITY.md) instead of opening an issue.
