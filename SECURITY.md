# Security

Found a hole? Please use [private reporting](https://github.com/rickthegreatest/well-spotted/security/advisories/new), not a public issue.

What Well Spotted promises:

- **On your own computer** it listens to that computer only. Your code goes nowhere. It borrows the key of the `gh` program if you have it, and never writes it down.
- **On a server** it refuses to start when private code would be open to everybody: with a key for GitHub or GitLab you need `login`, or you say `"open": true` yourself.
- **Signed in with GitHub or GitLab, you see what you may see there.** Well Spotted uses your own key, keeps it in memory, and forgets it when you sign out.
- **It only talks to the places you named**, and to github.com and gitlab.com. A link to anywhere else is refused.
- **Code in a change cannot start a program.** Settings and attributes of a project that would make git run something are ignored.
- **The browser extension reads only the pull request you have open**, with the login your browser already has. A key you give it stays in the extension: websites can't read it, and it only goes to the host it is for. Another website can't open your work in a frame.
- **AI only when you ask.** Nothing is sent to an AI until somebody presses the button. Then the changed lines and why they are hot go to the agent you chose.
- **Code cannot give the AI hands.** A change may hold text that tries to talk an AI into something. Claude Code and opencode run with every tool off, in an empty folder. Models behind an API have no computer to touch. An agent you name yourself is refused everything it asks for and stopped at its first tool call, but what it does before it asks is up to that agent.
- **An AI can make a hill higher, never lower.** So nothing in the code can talk a place into looking safe that way.

What it does not promise: that a flat place is safe. Heat says where to look first. It is not a scanner, and it does not replace one.
