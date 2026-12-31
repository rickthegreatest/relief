# relief

**See where to look.**

Every pull request as a landscape. High and hot needs you. Flat and cool doesn't.

![Flying through a change, sped up](docs/relief.gif)

```sh
npx github:rickthegreatest/relief
```

Run it in any git folder, or give it a link:

```sh
npx github:rickthegreatest/relief https://github.com/honojs/hono/pull/4000   # one change
npx github:rickthegreatest/relief https://github.com/honojs/hono             # everything that waits
```

No account, no upload. Needs [Node](https://nodejs.org) 22.13 or newer. For private code, being signed in with [`gh`](https://cli.github.com) is enough, or set `GITHUB_TOKEN` or `GITLAB_TOKEN`.

## What you can do

- **Fly.** One key takes you through a change in the best order, one place at a time. A place cools down while you read it. Clicking through is not reading, so then it stays hot.
- **See what broke before.** Pink cracks: this line was put there after a bug or an incident. If the change takes it out, you know before it's gone.
- **Send an AI ahead.** It leaves one question on every hill. It can make a hill higher, never lower, and it never approves.
- **Go together.** Share the link. You see where everybody is, what has been read, and what nobody looked at yet.
- **Watch it grow,** commit by commit.
- **See what leans on it.** Lines of light run to the places that use this code.
- **Skim what is safe to skim.** Moved, renamed, tidied up and machine-written code lies flat.
- **Finish** with a review that goes back to GitHub or GitLab, and says honestly what was looked at.

`→` next, `←` back, `space` scroll and then next, `l` list, `b` broke before, `f` finish, `Esc` map. Everything also works as a plain list, without 3D.

## Is the heat right?

We took 245 old changes that later needed a repair. In **70%** the trouble was in the three hottest places. From A to Z, as most tools show it: 29%. [How we measured it, and what it doesn't say](docs/proof.md).

The heat needs no AI. It is a set of plain rules, and every hill says why it is hot.

## Bring your own AI

Without settings, Relief uses Claude Code or opencode if you have it. Name another in `relief.json`:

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

Tested for real with Claude Code. The others use the same code as [Wonderwall](https://github.com/rickthegreatest/wonderwall), where most were tested with a pretend agent. Something not working? [Tell us](https://github.com/rickthegreatest/relief/issues).

`"agents": false` switches it off. `anthropic` needs one package: `npx -p @anthropic-ai/sdk -p github:rickthegreatest/relief relief`. The Docker image has it. It uses Claude Opus 5.6 unless you name another `model`. Anthropic keeps requests to that model for 30 days. If a safety check declines a request, another Claude model answers instead.

## For a team

```sh
docker run -p 3600:3600 -v relief:/data -v ./relief.json:/app/relief.json ghcr.io/rickthegreatest/relief
```

```json
{
  "url": "https://relief.example.com",
  "login": { "with": "github", "client": "…", "secret": "$GITHUB_SECRET", "allow": ["acme"] },
  "forges": [{ "at": "https://github.acme.com" }],
  "only": ["github.acme.com/*"],
  "incidents": "OPS-\\d+"
}
```

- **Sign in** with GitHub, GitLab, or the address of Okta, Entra, Google, Auth0, Keycloak or any other OpenID Connect service. The address to send people back to is `https://relief.example.com/sign-in/back`.
- With GitHub or GitLab, everybody sees exactly what they may see there. With another service, give each of `forges` a `token`; then everybody who signs in sees what that key can see.
- **`incidents`** is how your company writes the number of an incident. Labels such as `bug` and `incident` on a pull request count too.
- **`relief log`** prints who looked at what, and at which version, as a table for whoever has to prove it.

[`deploy/compose.yaml`](deploy/compose.yaml) has https and safe defaults. The `site` folder also works by itself on any web host, for public code.

<details><summary>All settings</summary>

Every setting also works from the environment: `forges` is `RELIEF_FORGES`. `"$NAME"` takes a value from the environment, so secrets stay out of the file.

| setting | without it | |
|---|---|---|
| `port`, `host` | `3600`, this computer only | with `serve`: the whole network |
| `url` | | the public address, needed for signing in |
| `proxy` | `false` | `true` behind a proxy such as Caddy or nginx |
| `data` | `~/.relief` | where it remembers what was read and said |
| `forges` | github.com, gitlab.com | list of `{ "at", "kind": "github" or "gitlab", "token" }` |
| `only` | everything | such as `["github.com/acme/*"]` |
| `incidents` | | pattern for incident numbers |
| `login` | | `{ "with", "client", "secret", "allow" }`, or a list of them |
| `sessionHours` | `12` | sign in again after this |
| `open` | `false` | `true`: private code without signing in, on purpose |
| `agents` | what is installed | list, or `false` |
| `aiPerHour` | `300` | places an AI may look at per hour |
| `keepDays` | `0` (forever) | forget notes and progress after this. The record stays |
| `log` | `text` | or `json` |

</details>

## How it is made

Plain JavaScript, no framework, no build step. [three.js](https://threejs.org) draws the land. `site/lib/read.js` decides the heat, and is a good place to start reading. `npm test` runs the tests, `npm run demo` rebuilds the example.

Ideas and changes are welcome. MIT, free, and it stays that way.
