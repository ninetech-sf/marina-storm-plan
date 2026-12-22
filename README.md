# Holdfast

**Hurricane plans for marinas.** When a storm is coming, a marina has a day or two to reach every boat owner, find out who is leaving, check that the rest are secured, and move the most exposed boats somewhere safer. Holdfast puts that whole plan on one live map, in English and Spanish.

Built by Ninetech for the AWS **Amplify Your Ideas** competition, Social Good category.

**Try it:** https://preview-au4u--marina-storm-plan.amplify.app (no sign-up; the first visit after a quiet period can take a few seconds)

## Two-minute tour

1. Select **Try the demo marina**. You get your own private marina with 24 slips and 16 fictional boats.
2. **Activate the plan.** Every boat gets a private page for its owner.
3. **Simulate owner replies** to see the map fill in. This calls the same function as the real owner page.
4. **Suggest moves**, then approve or reject each one. Nothing changes until a person approves.
5. Select a boat and **open its owner page**. Answer it as the owner would, on a phone if you like, then return to the board.

## What it does

- **Owners** open a private link, choose to stay or leave, work through a checklist for that choice, and sign. No account needed. If the connection drops, the page says the change was not saved.
- **The marina** sees who is ready, in progress, silent or gone, who to call first, and which boats have no safer slip that fits.
- **The planner** ([`relocation.ts`](src/lib/relocation.ts)) looks for an open, less exposed slip that fits each boat's length, beam and draft. The most exposed boats choose first, then the longest, because they have the fewest options. It picks the most protected slip, then the tightest fit, so large slips stay free. It is a plain, predictable rule: the same marina always gives the same answer.

## How it is built

| Part | Choice |
|---|---|
| Web | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4 |
| Hosting, database, sign-in, data API | AWS Amplify Gen 3, on the free plan |
| Map | Hand-written SVG, drawn from slip and boat measurements in the database |

The rules live in Postgres, not in the browser:

- Row level security lets a member read only their own marina. Browsers get no direct write access to any table.
- Every change goes through a database function that checks it again: the boat fits, the slip is free and safer, the owner has not decided to leave, the storm is still active.
- An owner link carries a 64-character random token and opens one boat's plan only. Those pages are not indexed and send no referrer.
- Each visitor to the demo gets a separate marina, so nobody sees or changes another visitor's data.

```
migrations/          tables, access rules, functions, demo marina
src/lib/             planner, board logic, data access (unit tests alongside)
src/components/      map, dashboard, owner page
src/i18n/            English and Spanish text, typed so neither can miss a key
tests/db/            access and business rules, tested through the data API
```

## Built with the AWS Amplify skill

The project was developed in Claude Code with the `aws-amplify` skill from the AWS Agent Toolkit. The skill guided the project setup, the local stack, the migrations and access rules, the browser client and the preview deployments. A person chose the idea, the scope and the design direction, and approved the data model and permissions.

## Run it locally

You need Node.js 24, Docker, and the AWS CLI with the `amplifygen3` commands.

```bash
npm ci
aws amplifygen3 local run
```

This starts the database, sign-in, data API and web app. Then, in another terminal:

```bash
npm test             # planner, board logic, translations
npm run test:db      # access and business rules (needs the local stack)
npm run typecheck
npm run lint
```

To deploy to a preview environment: `aws amplifygen3 deploy -e preview`.

## Limits

- Only demo marinas exist today. Registering a real marina is not built yet.
- The board refreshes every 15 seconds while it is open; it is not instant.
- Holdfast sends no messages. The marina calls owners or shares their links.
- Slip exposure is set by the marina, not calculated from a forecast.
- Holdfast helps organize preparation. Always follow official warnings and evacuation orders.

The marina, boats and people in the demo are fictional. The visual style follows another marina product by Ninetech; the code in this repository was written for this project.

## License

[MIT](LICENSE)
