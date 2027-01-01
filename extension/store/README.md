# For the Chrome Web Store

Everything the form asks for. The file to upload is `well-spotted-extension.zip` from the [latest release](https://github.com/rickthegreatest/well-spotted/releases/latest), or `extension/dist.zip` after `node extension/build.mjs`.

## Store listing

**Title** Well Spotted

**Summary** See where to look. Opens any pull request on GitHub or GitLab as a landscape: what stands out needs a close look.

**Category** Developer Tools. **Language** English.

**Description**

> See where to look.
>
> Well Spotted puts a button on every pull request on GitHub and GitLab. It says how many places need a close look. Press it, and the change opens as a landscape: high places need you, flat places show fewer warning signs.
>
> • It tells you why. The reason stands next to the line.
> • It knows what broke before. You see it when a change takes out an old fix.
> • It keeps track. Hills turn green when you have read them, and after new work you only see what changed.
> • Finish, and you see exactly what the author gets before you send it.
>
> Fixed rules decide, not an AI, and you can read every one of them. Rules don't see everything, so it never says that a change is safe.
>
> No account and no tracking. It works with the login your browser already has, also for private projects. A key is only needed if you want to send your review from here.
>
> Free and open source: https://github.com/rickthegreatest/well-spotted

**Pictures** `1.png` to `5.png` in this folder, and `tile.png` for the small tile.

**Website** https://github.com/rickthegreatest/well-spotted. **Support** https://github.com/rickthegreatest/well-spotted/issues

## Privacy

**Single purpose** Shows which parts of a pull request need a close look.

| permission | why |
|---|---|
| `storage` | Remembers in the browser what was read, comments that are not sent yet, and a key if the user gives one. |
| `scripting` | Puts the button on a company's own GitHub or GitLab, after the user allowed that site. |
| `activeTab` | Sees which pull request is open when the user presses the button in the toolbar. |
| `github.com`, `api.github.com`, `gitlab.com` | Reads the pull request that is open, and sends the review when the user presses Send. |
| `patch-diff.githubusercontent.com`, `raw.githubusercontent.com` | GitHub sends the browser there for the changed lines and for files. |
| all other sites, only when asked | A company's own GitHub or GitLab can have any address. Nothing is allowed until the user presses the button there and says yes. |

**Remote code** No.

**Data** It handles *website content* (the pull request that is open) and *authentication information* (a key, if the user gives one). Both stay in the browser, or go to the site they belong to. Nothing is sold, used for anything else, or used to judge creditworthiness.

**Privacy policy** https://github.com/rickthegreatest/well-spotted/blob/main/PRIVACY.md
