# Holdfast

**Hurricane plans for marinas.** When a storm is coming, a marina has a day or two to reach every boat owner, find out who is leaving, check that the rest are secured, and move the most exposed boats somewhere safer. Holdfast puts that whole plan on one live map, in English, Spanish, Portuguese, French and Chinese.

Built by Ninetech for the AWS **Amplify Your Ideas** competition, Social Good category.

**Try it:** https://marina-storm-plan.amplify.app (no sign-up; the first visit after a quiet period can take a few seconds)

**Demo video (2:09):** https://youtu.be/4ytDZPtHdk8

**Short film (49 seconds):** https://youtu.be/G4G6heG9UGc. The scenes with people are AI-generated; the app screens are real.

## Two-minute tour

1. Select **Try the demo marina**. You get your own private marina with 128 slips and 84 fictional boats.
2. **Activate the plan.** Every boat gets a private page for its owner.
3. **Simulate owner replies** to see the map fill in. This calls the same function as the real owner page.
4. **Suggest moves**, then approve or reject each one. Nothing changes until a person approves.
5. See **when the moves must start** for your number of crews, and print the work sheet.
6. Select **Answer from your phone**, or any boat, and scan its **QR code**. Answer as the owner would and watch the board change.
7. **Create the crew link** and open it on a phone. Mark a boat as moved, even in airplane mode: it reaches the board when the signal returns.
8. Open **History** for the last storm: who was safe in time, how fast owners answered, who approved each move.

To use it for a real marina, select **Use it for your marina** and sign in with a code sent to your email. After that you can add a passkey and sign in with your fingerprint or face.

**User guides:** [marina manager](docs/manager.md), [boat owner](docs/owner.md) and [dock crew](docs/crew.md). También [en español](docs/es/README.md).

## What it does

- **Owners** open a private link in their language, choose to stay or leave, work through a checklist for that choice, and sign. No account needed. Without signal the page still opens, keeps the answers on the phone and sends them when the signal returns.
- **The marina** sees who is ready, in progress, silent or gone, who to call first, and which boats have no safer slip that fits. It can send each link by WhatsApp and keep photos from before and after the storm, which the owner can save for insurance.
- **Boats come from the list the marina already has.** It imports an Excel or CSV export from its marina system or CRM. Holdfast recognizes the columns in five languages, reads feet, inches or metres, and shows what will happen with every row before saving. Try it with the [sample file](public/sample-boats.csv).
- **The dock crew** opens one link with the approved moves in order, most exposed boats first, and marks each one. It works without signal, records who made each move and when it really happened, and can be installed on the phone. The crew sees no owner names or contact details.
- **Your own map.** Upload a plan of the marina, as an image or PDF, and draw each dock on top of it. Or describe the docks and Holdfast draws the map.
- **The planner** ([`relocation.ts`](src/lib/relocation.ts)) finds the best set of moves for the whole marina at once: open, less exposed slips that fit each boat's length, beam and draft. It is exact, not a guess: tests compare it with every possible answer on 300 random marinas. The same marina always gives the same plan.
- **Active storms** come from the US National Hurricane Center feed, with a link to the official advisory.

## How it is built

| Part | Choice |
|---|---|
| Web | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4 |
| Hosting, database, sign-in, data API | AWS Amplify Gen 3, on the free plan |
| Map | Hand-written SVG, drawn from slip and boat measurements in the database |

PDF plans are read in the browser with PDF.js; the file itself is never uploaded.

The rules live in Postgres, not in the browser:

- Row level security lets a member read only their own marina. Browsers get no direct write access to any table.
- Every change goes through a database function that checks it again: the boat fits, the slip is free and safer, the owner has not decided to leave, the storm is still active.
- An owner link carries a 64-character random token and opens one boat's plan only. Those pages are not indexed and send no referrer.
- Each visitor to the demo gets a separate marina, so nobody sees or changes another visitor's data.

[SECURITY.md](SECURITY.md) lists each risk with the test that covers it.

```
migrations/          tables, access rules, functions, demo marina
src/lib/             planner, board logic, data access (unit tests alongside)
src/components/      map, dashboard, owner page
src/i18n/            text in five languages, typed so none can miss a key
tests/db/            access and business rules, tested through the data API
```

## Built with the AWS Amplify skill

The project was developed in Claude Code with the `aws-amplify` skill from the AWS Agent Toolkit. The skill guided the project setup, the local stack, the migrations and access rules, the browser client and the preview deployments. A person chose the idea, the scope and the design direction, and approved the data model and permissions.

This extract from the Claude Code session log shows the install command and the skill guides read alongside the first commits:

![Install output of the aws-amplify skill, and a timeline of the skill guides read next to the first four commits](docs/images/amplify-skill.png)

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

- The Portuguese, French and Chinese texts have not been reviewed by native speakers yet.
- A marina's docks cannot be edited after it is created; delete it and draw it again.
- Sign-in codes are limited by the free plan to 100 emails a day. People with a passkey do not need one.
- The board refreshes every 15 seconds while it is open; it is not instant.
- Holdfast sends no messages. The marina calls owners or shares their links, by WhatsApp or any other way.
- A page works without signal only on a phone that opened it once with signal. The storm board itself needs a connection.
- All crews share one link and one list, so two crews should agree who takes which boat. The name on each move is the one typed on the phone, not a verified identity.
- Importing adds boats; it does not update the ones already there, and it is not a live connection to another system. A row without length, beam or draft is left out, because the planner needs them.
- Slip exposure is set by the marina, not calculated from a forecast.
- Holdfast helps organize preparation. Always follow official warnings and evacuation orders.

The marina, boats and people in the demo are fictional. The visual style follows another marina product by Ninetech; the code in this repository was written for this project.

## License

[MIT](LICENSE)
