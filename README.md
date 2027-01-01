# Well Spotted

**See where to look.**

Well Spotted shows which parts of a pull request need you, and why.

![Reading a change, sped up](docs/well-spotted.gif)

```sh
npx github:rickthegreatest/well-spotted
```

Run it in any git folder, or give it a link:

```sh
npx github:rickthegreatest/well-spotted https://github.com/honojs/hono/pull/4000   # one change
npx github:rickthegreatest/well-spotted https://github.com/honojs/hono             # everything that waits
```

No account, no upload. It opens in your browser. Or have it [on GitHub and GitLab itself](#a-button-on-github-and-gitlab), or [on every pull request](#on-every-pull-request).

Needs [Node](https://nodejs.org) 22.13 or newer. For private code, being signed in with [`gh`](https://cli.github.com) is enough, or set `GITHUB_TOKEN` or `GITLAB_TOKEN`.

## How it works

1. **You get an answer first.** "12 places need a close look." The rest shows fewer warning signs.
2. **Press Start.** One place at a time, the highest hill first. Every reason stands next to its line. The hill turns green once you had time to read it. Clicking through doesn't count.
3. **Finish.** You see exactly what the author will get, and only then you send it.

That is all you need. And there is more when you want it:

- **What changed since you last looked.** Come back after new work, and you only see what is new. Your earlier comments stand on top of it.
- **What others said.** Open conversations from GitHub and GitLab, at the line they are about, and whether the build fails.
- **What no test runs.** Well Spotted finds the report of your tests by itself, and marks the lines no test touched.
- **What broke before.** Pink cracks: this line was put there after a bug or an incident. If the change takes it out, you know before it's gone.
- **Suggest other code.** The author can accept it with one click.
- **An AI that asks.** It leaves one question at the line it is about. One click makes it your comment. It never approves, and can't make a place look less important.
- **Together.** Share the link. You see who reads what, and what nobody has read yet.
- **How it was built,** commit by commit.
- **Who uses this,** also outside the change.
- **More of the file,** when a few lines are not enough.

Keys: `→` next, `←` back, `space` scroll, `f` finish, `Esc` overview. Light or dark, on a phone too, and without 3D if your computer can't or you use a screen reader.

## A button on GitHub and GitLab

With the browser extension, every pull request gets a button that says how many places need a close look. Press it, and the landscape opens right there.

![The button on a pull request, and the landscape on top of it](docs/extension.png)

1. Download `well-spotted-extension.zip` from the [latest release](https://github.com/rickthegreatest/well-spotted/releases/latest) and unpack it.
2. Open `chrome://extensions` and switch on **Developer mode**.
3. Press **Load unpacked** and choose the folder.

It works in Chrome, Edge, Brave and other browsers made from Chromium. It reads with the login your browser already has, so private projects work without a key. Give it a key if you also want to send your review from there, see open conversations, and know whether the build fails. Your own GitHub Enterprise or GitLab? Open a pull request there and press Well Spotted in the toolbar once.

[What it reads, and what it never does](PRIVACY.md).

## On every pull request

**GitHub.** Add this file to your project as `.github/workflows/well-spotted.yml`. Every pull request then gets one comment that says where to look, and that stays up to date. In the "Files changed" tab, the reason stands right under the line, for the first ten places.

```yaml
on: pull_request
permissions: { contents: read, pull-requests: write }
jobs:
  well-spotted:
    runs-on: ubuntu-latest
    steps:
      - uses: rickthegreatest/well-spotted@v1
```

Do your tests make a report? Put this step after them, in the same job, and the comment also says what no test runs. Check out the version of the author, not the merged one: `with: { ref: '${{ github.event.pull_request.head.sha }}' }`. Pull requests from a fork get the answer in the summary of the run, because GitHub doesn't let them write. `with: { marks: false }` leaves out the marks on the lines.

**GitLab.** The same, with a `GITLAB_TOKEN` that may use the `api`:

```yaml
well-spotted:
  image: node:24
  rules: [{ if: $CI_MERGE_REQUEST_IID }]
  script: npx -y github:rickthegreatest/well-spotted --comment "$CI_MERGE_REQUEST_PROJECT_URL/-/merge_requests/$CI_MERGE_REQUEST_IID"
```

We tried this on GitHub for real, and on GitLab only with a pretend server so far. Something not working? [Tell us](https://github.com/rickthegreatest/well-spotted/issues).

## Let your AI wait for you

Tell Claude Code, Codex or any other agent:

> When you are done, run `npx github:rickthegreatest/well-spotted --wait` and do what my review says. Repeat until I approve.

Well Spotted opens, you read, you press Send. Your AI gets the review, fixes it, and asks you again. The second time you only see what changed.

## Can I trust it?

- **Fixed rules decide, not an AI.** They are all in [`read.js`](site/lib/read.js).
- **Nothing is sent until you press Send.** Until then Well Spotted only reads.
- **Your code stays with you.** It runs on your computer or your server. No tracking. Lines that look like a password are never shown to an AI.
- **The review is honest.** It says what was read, and what was not.
- **It can miss things.** Rules don't see everything, so Well Spotted never says a change is safe.

## Does it point at the right place?

We took 220 old changes that later needed a fix, from projects Well Spotted had never seen. In **70%** the trouble was in the first three places Well Spotted shows. From A to Z, as most tools show it: 35%. But three in ten troubled places were outside "Read closely", so look at the rest too. [How we measured it, and what it doesn't say](docs/proof.md).

## Bring your own AI

Without settings, Well Spotted uses Claude Code or opencode if you have it. Name another in `well-spotted.json`:

```json
{ "agents": ["gemini", { "use": "http://localhost:11434/v1", "model": "qwen3", "name": "Ollama" }] }
```

| `use` | what | can it touch the computer? |
|---|---|---|
| `claude`, `opencode` | the programs you already have | no, all tools off |
| `anthropic` | Claude through its API | no |
| `openai`, or any `https://…/v1` | OpenAI, Azure, Mistral, OpenRouter, vLLM, Ollama, your own gateway | no |
| `codex` `gemini` `copilot` `cursor` `goose` `kiro` `qwen` `kimi` `vibe` `droid` `auggie` | through the [Agent Client Protocol](https://agentclientprotocol.com) | up to that agent |
| `acp` or `command`, with `"run": [...]` | anything else | up to you |

Tested for real with Claude Code. The others use the same code as [Wonderwall](https://github.com/rickthegreatest/wonderwall), where most were tested with a pretend agent. Something not working? [Tell us](https://github.com/rickthegreatest/well-spotted/issues).

`"agents": false` switches it off. `anthropic` needs one package: `npx -p @anthropic-ai/sdk -p github:rickthegreatest/well-spotted well-spotted`. The Docker image has it. It uses Claude Opus 5.6 unless you name another `model`. Anthropic keeps requests to that model for 30 days. If a safety check declines a request, another Claude model answers instead.

## For a team

```sh
docker run -p 3600:3600 -v well-spotted:/data -v ./well-spotted.json:/app/well-spotted.json ghcr.io/rickthegreatest/well-spotted
```

```json
{
  "url": "https://spotted.example.com",
  "login": { "with": "github", "client": "…", "secret": "$GITHUB_SECRET", "allow": ["acme"] },
  "forges": [{ "at": "https://github.acme.com" }],
  "only": ["github.acme.com/*"],
  "incidents": "OPS-\\d+"
}
```

- **Sign in** with GitHub, GitLab, or the address of Okta, Entra, Google, Auth0, Keycloak or any other OpenID Connect service. The address to send people back to is `https://spotted.example.com/sign-in/back`.
- With GitHub or GitLab, everybody sees exactly what they may see there. With another service, give each of `forges` a `token`; then everybody who signs in sees what that key can see.
- **`incidents`** is how your company writes the number of an incident. Labels such as `bug` and `incident` on a pull request count too.
- **`buildKey`** lets your build send the report of its tests, so everybody sees what no test runs: `curl -H "Authorization: Bearer $WELL_SPOTTED_BUILD_KEY" --data-binary @coverage/lcov.info "https://spotted.example.com/api/coverage?link=<pull request>&version=<commit>"`. It reads LCOV, Cobertura, JaCoCo, Clover, Go, Istanbul, coverage.py and SimpleCov.
- **`well-spotted log`** prints who looked at what, and at which version, as a table for whoever has to prove it.

[`deploy/compose.yaml`](deploy/compose.yaml) has https and safe defaults. The `site` folder also works by itself on any web host, for public code.

<details><summary>All settings</summary>

Every setting also works from the environment: `forges` is `WELL_SPOTTED_FORGES`. `"$NAME"` takes a value from the environment, so secrets stay out of the file.

| setting | without it | |
|---|---|---|
| `port`, `host` | `3600` or the next free one, this computer only | with `serve`: the whole network |
| `url` | | the public address, needed for signing in |
| `proxy` | `false` | `true` behind a proxy such as Caddy or nginx |
| `data` | `~/.well-spotted` | where it remembers what was read and said |
| `forges` | github.com, gitlab.com | list of `{ "at", "kind": "github" or "gitlab", "token" }` |
| `only` | everything | such as `["github.com/acme/*"]` |
| `incidents` | | pattern for incident numbers |
| `login` | | `{ "with", "client", "secret", "allow" }`, or a list of them |
| `sessionHours` | `12` | sign in again after this |
| `open` | `false` | `true`: private code without signing in, on purpose |
| `agents` | what is installed | list, or `false` |
| `buildKey` | | a secret of 16 characters or more, for the reports of your tests |
| `aiPerHour` | `300` | places an AI may look at per hour |
| `keepDays` | `0` (forever) | forget notes and progress after this. The record stays |
| `log` | `text` | or `json` |

</details>

## How it is made

Plain JavaScript, no framework, no build step. `node extension/build.mjs` puts the browser extension together from the same files. [three.js](https://threejs.org) draws the land. `site/lib/read.js` decides the heat, and is a good place to start reading. `npm test` runs the tests, `npm run demo` rebuilds the example.

Ideas and changes are welcome. MIT, free, and it stays that way.
