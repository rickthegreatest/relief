# Does the heat point at the trouble?

We asked the past. In open source you can see which change was repaired later, and which lines that repair had to replace. So for hundreds of old changes we know afterwards where the trouble was.

1. Find repairs by their title (`site/lib/fix.js`).
2. For each line a repair replaced, ask git which older change had put it there. This is known as the SZZ method.
3. Draw the map of that older change, as it was on the day. Only repairs from before that day are known to the map.
4. Look whether the trouble was in one of the first three places.

We tuned the heat on four projects (caddy, hono, httpx, sidekiq), and then took the exam on four others.

| 245 changes from fastify, gin, flask and trpc | trouble in the first three places | trouble found after a fifth of the lines |
|---|---|---|
| **Hottest first** | **70%** | **47%** |
| Biggest first | 45% | 10% |
| Any order | 30% | 23% |
| A to Z | 29% | 33% |

Per project, hottest first: fastify 71% (79 changes), gin 65% (37), flask 77% (31), trpc 67% (98). The numbers are the average of the four projects.

On the four projects we tuned on it was 65% and 40%.

## What this does not say

- It says where trouble was *in changes that had trouble*. It does not say that a change is good or bad.
- It measures the heat without AI. We did not measure what the questions of an AI add.
- It does not show that people find more bugs with Relief. That needs a test with people, and nobody has done one.
- Repairs are recognised by their title, so some are missed and some are not really repairs. A repair can also replace a line that was fine. This is a known weakness of the method.
- Only changes with at least two files and five places count. With fewer, the order hardly matters.
- After the first exam we made small changes to the signals (access, stored data, old repairs, hidden characters) and took it again. The result was the same, but strictly speaking the second time is not a blind test.
- Eight open source projects are not your company.

## What we learned

- Code with many decisions in it (`if`, loops, waiting for something) predicts trouble best.
- Alarming words such as "password" predict little by themselves. They are there because the damage is bigger, not because the chance is.
- Knowing what broke before hardly makes the order better: 68% without it, 70% with it. We show it for another reason: whoever removes a line should know why it was there.

## Do it yourself

```sh
mkdir past && cd past
for p in fastify/fastify gin-gonic/gin pallets/flask trpc/trpc; do git clone --bare --single-branch https://github.com/$p.git; done
cd .. && for p in fastify gin flask trpc; do node proof/trace.mjs past/$p.git 260; done
node proof/exam.mjs past fastify gin flask trpc
```

Newer commits give slightly other numbers. Ours were made at fastify `cacaf30e2d`, gin `151065a00e`, flask `49943b5a94` and trpc `a2e9af9e10`.
