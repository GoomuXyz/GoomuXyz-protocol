# GOOMU

**Hook into Elysium. Trade beyond limits.**

[![Live site](https://img.shields.io/website?url=https%3A%2F%2Fgoomu.xyz&label=live%20site)](https://goomu.xyz)

- **Chain:** Elysium (chain id 99901, `0x1863d`), currency HYPE, explorer https://explorer.elysium.kinetiq.xyz
- **Contract address:** `TBA` (not stated yet)

## Overview

GOOMU is a one-page site with a live market board for Elysium. The ten busiest pools stream in ranked by day volume, and seat one is reserved for GOOMU itself. Until a contract address is stated, seat one shows the brand tile as a placeholder.

## Features

- Contract strip pinned to the top of the page, full address, tap to copy. Inert until an address is stated.
- Live board from GeckoTerminal with a matching ticker, 60 second refresh, exponential backoff on failure, last good numbers kept, paused while the tab is hidden.
- Seat one follows DexScreener once the address is stated, and is removed from the lower rows if it also trends.
- Register pattern: every external fact is a record that is stated, absent or unconfirmed. Unstated records render inert and carry no link.
- Spring-physics reveals, hero parallax, animated gradient mesh, spotlight hover, count-up with flash. Everything falls back to instant under reduced motion.

## Links

- Site: https://goomu.xyz
- X: not stated yet
- GitHub: not stated yet

## Build

```
npm run build
```

Output goes to `dist/`. To state a fact, edit `register.config.json` and rebuild.
