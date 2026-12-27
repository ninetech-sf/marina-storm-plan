# Security

To report a problem, use **Security → Report a vulnerability** on this repository. Please do not open a public issue. Test against your own demo marina or a local copy.

## What protects the data

| Risk | Control | Test |
|---|---|---|
| One marina reads another's boats | Row level security on every table | `storm-plan.test.ts`, `own-marina.test.ts` |
| A browser writes data directly | No write grants. Every change goes through a database function that checks membership and the rules again | `storm-plan.test.ts` |
| Someone guesses an owner link | 64 random hex characters; the page shows one boat, never contact details | `storm-plan.test.ts` |
| An owner link reaches the wrong person | The marina can replace it, which stops the old one at once. Every link ends 30 days after the storm closes | `owner-links.test.ts` |
| The marina answers in an owner's name | An answer given by signed-in staff keeps that person's name, and the owner sees that the marina recorded it | `owner-links.test.ts` |
| A crew link reaches the wrong person | 64 random hex characters. It shows approved moves and boat sizes, never people, and can only mark those moves as done, with the name typed on the phone, which only the marina sees. The marina can turn it off or replace it | `crew.test.ts` |
| A phone sends an old or repeated change | Every rule is checked again when it arrives; repeating it changes nothing, and the time cannot be in the future or before the approval | `crew.test.ts`, `outbox.test.ts` |
| Someone opens an account with an email that is not theirs | The code sent to that email is the only way to open one. There are no passwords | `own-marina.test.ts` |
| Someone opens another visitor's demo | A demo opens with a 64-character key that stays in the visitor's browser. The database keeps only its hash, and ignores the key for anyone signed in | `demo-access.test.ts` |
| Guessing a sign-in code | The code dies after three misses | `own-marina.test.ts` |
| A passkey on a lost device | The owner removes it. Nobody else can see or remove it | `passkeys.test.ts` |
| Script inside a photo or plan | Only JPEG is stored, redrawn in the browser and checked by the database | `photos.test.ts`, `marina-plan.test.ts` |
| Names that hide or disguise text | Control and direction characters are refused | `security.test.ts` |
| An imported file brings bad or repeated data | The file is read in the browser and never uploaded. The database checks every boat again with the same rules as one added by hand, and saves all of them or none | `import.test.ts`, `importBoats.test.ts` |
| Filling the free database | Limits per link, plan, photo, marina and database. Demos have their own space, expire after 14 days, and the oldest make room when it is full. One network can open 20 an hour; its address is kept only for that count | `security.test.ts`, `photos.test.ts`, `demo-space.test.ts`, `demo-access.test.ts` |
| One reader slows the database for everyone | A read touches at most two related tables | `limits.test.ts` |
| Someone takes over the web server | Its AWS role can only write logs and refresh its own cache, with no admin access to the backend | `infra/app-role.json` |
| A script injected into a page | Only scripts with that visit's one-time code run | `proxy.test.ts` |
| Stolen data leaving the page | Content security policy allows connections only to this app and its own backend | `proxy.ts` |

Redrawing photos also drops the location that phones store in them.

## Known limits

- Someone could use up the 100 sign-in emails of the day. People with a passkey can still get in; new people have to wait for the next day.
- Clearing the browser's data loses its demo: nothing else holds the key.
- Whoever holds an owner link can answer for that boat, as with a paper form. That includes staff who open it signed out. The marina sees every answer and can call the owner.
- Owner and crew pages keep a copy of their own plan on the phone that opened them, so whoever unlocks that phone can read it.
- Earlier versions of the app stay reachable at their own addresses. They use the same backend, so the same rules apply.
- The data API describes its functions to anyone who asks. It reveals names, not data.
- Holdfast has not had an outside security review.
