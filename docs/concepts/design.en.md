# Turn a series into a Flow

[简体中文](design.md) · **English**

Pick two episodes you have made and list what they have in common. One explains lightning and the other floating ice. The topic, script and pictures change. You still want viewers to observe a phenomenon, understand its cause and recognize an everyday example. That sequence is worth reusing.

## Decide what the user will see

Start with a production process you would trust someone else to run. Both of these series can start with a single sentence, but the user makes different decisions.

| Question | Three-sentence science | A news brief with story selection |
| --- | --- | --- |
| What does the user provide? | A science question or a final script | A news topic |
| What does the director decide? | Which everyday example to use | Which stories and headlines to propose |
| Where does the user decide? | Review and approve the storyboard | Select stories, then approve the storyboard |
| What appears after approval? | A pending shot per sentence | Shots for each selected story |
| What carries into the next episode? | The explanatory structure, with a fresh script | The preferred byline and theme color, with a fresh story selection |

Write down one exception too. The science series calls for three sentences when the user asks for a draft. A two-sentence final script should keep both sentences. Seeing these inputs side by side tells you when the rule applies.

## Choose where to enforce each rule

| Rule | Where to implement it | How to check |
| --- | --- | --- |
| Use an everyday example | Define the audience, tone and a good example in the director instructions. Pass the same brief to a delegated writer. | Try two topics and judge whether viewers can follow each example. |
| Every original draft needs exactly three shots | Before showing the card, have the tool check the script source and shot count. Ask the director to revise an invalid original draft. | Simulate a two-shot draft and a two-shot final script. Only the draft should require a rewrite. |
| Wait for approval before narration | Give the plan an ID, persist the decision and check the latest decision on every path that starts production. | Clicking an old card after a revision must leave production idle. |
| Show progress shot by shot | Save each change, derive the snapshot from project data and notify Huasheng. | When the first shot completes, the second still appears pending. |

The [first tutorial](../tutorials/quickstart.en.md) uses a starter and instructions to try the idea. The stricter checks above are design choices you can add to your own project. Check the actual execution paths for actions that spend credits. A prompt alone cannot enforce a rule every time.

## Carry preferences across episodes and keep scripts separate

The [news brief example](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/news-brief/src/host.ts) can reuse a byline and theme color across projects. It also saves each episode's confirmed settings in that project. A user can carry preferences forward without changing old episodes when they choose a new default color.

Check [whether the user directory is available](project.en.md#runtime-directories). Open two fresh projects for the same user. Preferences should carry over, while story choices and approvals stay separate. Then simulate an unavailable user directory and verify the current episode can still proceed.

## Write acceptance criteria with three inputs

Fill this in for yourself or a coding assistant. Use simulated narration and visuals for the first checks where possible. Get permission before spending credits on a real video.

```text
The user supplies [input] and should be able to preview [outcome].
Every episode must [invariant]. The director may decide [what can vary].
Wait for approval at [step]. Until then, never [action].
Test the usual path with [first input]. Try [second input] to check that the rules carry over.
For [exceptional input], the expected behavior is [exception].
```

[Trace a storyboard confirmation](concepts.en.md) · [Build cards](../guides/gui.en.md) · [Show progressive output](../guides/snapshot.en.md) · [Developer guide](../README.en.md)
