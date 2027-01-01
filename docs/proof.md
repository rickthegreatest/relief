# Does Well Spotted point at the trouble?

We asked the past. In open source you can see which change was repaired later, and which lines that repair had to replace. So for hundreds of old changes we know afterwards where the trouble was.

1. Find repairs by their title (`site/lib/fix.js`).
2. For each line a repair replaced, ask git which older change had put it there. This is known as the SZZ method.
3. Draw the map of that older change, as it was on the day. Only repairs from before that day are known to the map.
4. Walk through it the way Well Spotted does, and look whether the trouble was in one of the first three places.

## The blind test

We learned from eight projects, compared on four more, and then froze the rules. Only after that we fetched four projects that Well Spotted had never seen, and took the test once.

| 220 changes from chi, requests, express and hyper | trouble in the first three places | trouble found after a fifth of the lines |
|---|---|---|
| **As Well Spotted walks** | **70%** | **40%** |
| Biggest first | 49% | 11% |
| A to Z | 35% | 28% |
| Any order | 30% | 20% |

Per project, as Well Spotted walks: chi 69% (16 changes), requests 63% (8), express 82% (60), hyper 66% (136). The numbers are the average of the four projects.

After this test we corrected two signs: one took searching in text for running it, the other took a project's own version number for a new package. We measured again after each, and the result was 70% and 40% again (hyper went from 66% to 65%). Strictly speaking only the first time was blind.

**Code against code.** Trouble is only known in code, so an order that puts tests and settings last looks clever for free. That is why we also took the test with code places only (157 changes): 68% as Well Spotted walks, 58% biggest first, 30% in any order, 25% from A to Z. So part of the lead over "biggest first" is simply knowing what is code.

## The other twelve projects

Well Spotted has learned from these or was compared on them, so they prove less.

| | changes | first three places | after a fifth of the lines |
|---|---|---|---|
| fastify, gin, flask, trpc (learned from) | 245 | 75% | 46% |
| caddy, hono, httpx, sidekiq (learned from) | 221 | 67% | 41% |
| echo, starlette, axios, axum (compared on) | 323 | 70% | 43% |

The rules before these scored 71%, 64% and 64% there, and 64% on the four projects of the blind test.

## The three words

How much is under each word, and how much of the trouble? The 220 changes of the blind test:

| | of all places | of all changed lines | of all trouble |
|---|---|---|---|
| **Read closely** | 38% | 68% | 71% |
| **Look over** | 20% | 6% | 18% |
| **Skim** | 42% | 26% | 11% |

These four projects have large changes in code, so a lot is under "Read closely". On the other twelve it was 32% to 54% of the lines, with 51% to 69% of the trouble.

So "Read closely" is where to start, not where to stop. Three in ten troubled places were somewhere else, and one in nine was even under "Skim". That is why Well Spotted never says that a change is safe.

## What this does not say

- It says where trouble was *in changes that had trouble*. It does not say that a change is good or bad.
- It measures the heat without AI and without a test report. We did not measure what those add.
- It does not show that people find more bugs with Well Spotted. That needs a test with people, and nobody has done one.
- Repairs are recognised by their title, so some are missed and some are not really repairs. A repair can also replace a line that was fine. This is a known weakness of the method.
- Only changes with at least two files and five places count. With fewer, the order hardly matters.
- chi and requests had few changes that count, so their own percentages say little.
- Sixteen open source projects are not your company.

## What we learned

- How much code there is, how deep it is nested and how much it calls predict trouble best. Twice as long is not twice as risky.
- Alarming words such as "password" do not predict trouble at all. Without them the blind test would even give 74%. They are there because the damage is bigger, not because the chance is.
- Knowing what broke before hardly makes the order better: 70% with it and 70% without it in the blind test. We show it for another reason: whoever removes a line should know why it was there.

## Do it yourself

```sh
mkdir past && cd past
for p in go-chi/chi psf/requests expressjs/express hyperium/hyper; do git clone --bare --single-branch https://github.com/$p.git; done
cd .. && for p in chi requests express hyper; do node proof/trace.mjs past/$p.git 260; done
node proof/exam.mjs past chi requests express hyper
```

Newer commits give slightly other numbers. Ours were made at chi `7a71d40988`, requests `c184a0aa73`, express `2b40687138` and hyper `600df4ee23`. The others: fastify `cacaf30e2d`, gin `151065a00e`, flask `49943b5a94`, trpc `a2e9af9e10`, echo `207d69645f`, starlette `a82d635405`, axios `e9c14fc86c` and axum `1332785350`.
