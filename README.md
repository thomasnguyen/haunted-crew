# Haunted Crew

A Kiro Crew app: Haunted Crew

## Installation

```bash
kirocrew app install /path/to/haunted-crew
kirocrew app enable haunted-crew
```

## Development

Edit agents, skills, and backend code. Changes to agents and skills
take effect on next agent invocation. Backend changes require restart.

## Structure

```
haunted-crew/
├── app.json              ← manifest
├── assets/
│   └── icon.png          ← store icon; replace this placeholder
├── agents/               ← agent definitions
│   └── sample-agent.json
├── skills/               ← skill files
│   └── sample-skill/
│       └── SKILL.md
├── backend/              ← optional backend (--backend)
│   └── server.py
├── ui/                   ← optional UI frontend (--ui)
│   ├── package.json
│   ├── vite.config.ts
│   └── src/
│       └── App.tsx
└── README.md
```
