# Team panel for Claude Code

[Français](README.fr.md)

A mod for the Code tab of the Claude app. It opens a "Teamwork" panel showing Claude and its subagents, each at their desk, with their model, effort, task and what they're doing right now. The room's window follows the time of day and the weather where you are.

> The code was written by Claude (Claude Code). The ideas, choices and testing are mine. I'm sharing it for anyone who's interested.

![The panel beside a conversation (blurred)](docs/app-en.png)

## Install

In a terminal:

```
claude plugin marketplace add Lilian-Clabecq/claude-team-panel
claude plugin install equipe-agents@claude-team-panel
```

The panel shows up with your next message, even in a conversation that's already open.

Update:

```
claude plugin marketplace update claude-team-panel
claude plugin update equipe-agents@claude-team-panel
```

## What it shows

- At the top, Claude: model, effort, current action, and a gauge of the context used ("time to /compact" from 70%).
- Below, the subagents in a grid (1 to 3 desks a row depending on the panel's width), workflow agents included, then past ones, which go away at the 5th message after they were launched.
- For each: a little Claude drawn at its desk, one scene per action (reading, writing, coding, searching, testing…), its type, model and effort, its task, what it's doing and thinking, a progress bar, its actions and its time.
- The drawing's size follows the model, its halo the effort's color (blue, yellow, orange, red, rainbow at Max).

## Screenshots

**Six subagents at work, in 3 columns**: from Haiku to Fable, each in its room, and Opus at Max effort has a rainbow halo.

![Six subagents at work in 3 columns](docs/three-columns-en.png)

**In 2 columns when the panel is narrower**: the subagents are done.

![Subagents that are done, in 2 columns](docs/two-columns-en.png)

**The window follows the time of day**: night, blue hour, sunrise, day, sunset.

![The room at night, at the blue hour, at sunrise, by day and at sunset](docs/time-of-day.png)

**And the weather**: clear, clouds, fog, rain, snow, storm.

![The room under a clear sky, clouds, fog, rain, snow and a storm](docs/weather.png)

**One scene per action**:

![One scene per action](docs/scenes-en.png)

## Good to know

- The text is in English or in French: the language set for Claude (`language` in your settings) if there is one, else your computer's.
- The panel opens when a conversation starts, then again with every new message, even if you closed it. You can also open it with `/equipe`.
- The code is yours, change it as you like. For example, to open the panel only once per conversation, remove the `void $.ui.open(...)` line from the `turn.start` hook in `hooks/register.tsx`. Remove the one in `session.start` too and it never opens by itself (`/equipe` still opens it).

## What leaves your computer

The mod sends your IP address to [ipwho.is](https://ipwho.is) once a day to find your town roughly (the server's town behind a VPN), then asks [Open-Meteo](https://open-meteo.com) for the weather every 30 minutes. No account, no key. Until a town is found, the window follows Paris.

To keep your IP to yourself: set `FIND_TOWN = false` in `hooks/register.tsx` and your coordinates in `LAT` / `LON` in `hooks/sky.ts`.

## License

MIT
