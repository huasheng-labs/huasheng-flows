# Learn from working Flows

[简体中文](README.md) · **English**

Choose a behavior, then follow the code that saves, validates and displays the result. Each example runs independently. Review its inputs, dependencies and costs before trying it. Creating projects and chatting cost credits.

## Two kinds of memory in a news brief

[Run the news brief](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/news-brief/README.en.md). Pick a news topic, select stories, approve a storyboard and produce a vertical brief.

1. **This episode’s decision.** Approve on a card or reply in chat. [Both entry points](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/news-brief/src/storyboard-card.ts#L102-L147) check the plan state. [Approval builds scenes](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/news-brief/src/flow.ts#L248-L271) in the current project. [The editor reads a snapshot](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/news-brief/src/provider.ts#L10-L15).
2. **Next episode’s preferences.** [Presenter credit and theme color](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/news-brief/src/host.ts) can carry over if the Runtime provides a user directory. Otherwise only this project stores them.
3. **Try a change.** Add a sports section. Make two episodes as the same user. A saved presenter credit should carry over when supported, while story choices and approvals stay separate. Reopen the first episode and check its original script.

[Project directories](../concepts/project.en.md) · [Cards](../guides/gui.en.md) · [Progressive output](../guides/snapshot.en.md)

## Choices in a tier list

[Run the tier list](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/tier-list/README.en.md). Start with a topic, text or narration and follow the ranking, image selection and voice choices.

Read the [voice picker integration](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/tier-list/src/flow.ts#L588-L605). Adapt that step to your own Flow. Test inputs with and without recorded samples. Auditioning alone should never trigger paid synthesis. Only confirmation changes the saved selection.

[Reuse a component](../guides/shared-components.en.md) · [Voices and narration](../guides/narration.en.md) · [Media](../guides/media.en.md)
