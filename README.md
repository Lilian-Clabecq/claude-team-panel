# Team panel for Claude Code

[Français](README.fr.md)

A mod for the Code tab of the Claude app. It opens a "Travail d'équipe" (teamwork) panel showing Claude and its subagents, each at their desk, with their model, effort, task and what they're doing right now. The room's window follows the time of day and the weather where you are.

> The code was written by Claude (Claude Code). The ideas, choices and testing are mine. I'm sharing it for anyone who's interested.

![The panel while Claude waits for its subagents](docs/screenshot.png)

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

- At the top, Claude as "Chef d'équipe" (team lead): model, effort, current action, and a gauge of the context used ("pense à /compact", time to compact, from 70%).
- Below, the subagents at work, workflow agents included, then past ones.
- For each: a little Claude drawn at its desk, one scene per action (reading, writing, coding, searching, testing…), a bubble with what it's thinking, the step of its task list and a progress bar.
- The drawing's size follows the model, its halo the effort's color (blue, yellow, orange, red, rainbow at Max).

## Screenshots

**Claude at rest, three subagents at work in the background**: Opus at Max effort has a rainbow halo.

![Claude at rest while three subagents work](docs/max-effort.png)

**The window follows the time of day**: night, blue hour, sunrise, day, sunset.

![The room at night, at the blue hour, at sunrise, by day and at sunset](docs/time-of-day.png)

**And the weather**: clear, clouds, fog, rain, snow, storm.

![The room under a clear sky, clouds, fog, rain, snow and a storm](docs/weather.png)

**One scene per action**:

![One scene per action](docs/scenes-en.png)

## Good to know

- The text is in French.
- The panel reopens at the start of every message. You can also open it with `/equipe`.

## What leaves your computer

The mod sends your IP address to [ipwho.is](https://ipwho.is) once a day to find your town roughly (the server's town behind a VPN), then asks [Open-Meteo](https://open-meteo.com) for the weather every 30 minutes. No account, no key. Until a town is found, the window follows Paris.

To keep your IP to yourself: set `FIND_TOWN = false` in `hooks/register.tsx` and your coordinates in `LAT` / `LON` in `hooks/sky.ts`.

## License

MIT
