# Rootline Claude plugin (planned)

Not built yet. The plan: a Claude plugin that wraps `rootline validate`,
`rootline build --target artifact` and publishing, so a family site can be
rebuilt and republished as a Claude artifact from a conversation.

Until then, `rootline build --target artifact --out <dir>` produces a folder
that already fits the artifact rules (relative assets, no network, plain
`#name` routing, size budget enforced).
