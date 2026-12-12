# CodeQuest // C# Data Structures (V2.0)

Uncluttered, Discovery-First Top-Down 2D Pixel-Art RPG & Dynamic Memory Visualizer for Offline LMS Distribution (macOS & Windows).

## Running Offline (Zero Server Required)

1. Extract this folder anywhere on macOS or Windows.
2. Double-click `index.html` directly in Chrome, Edge, Safari, or Firefox over `file://`.
3. Zero backend, zero local server, zero external CDNs, and zero external image assets.

## V2.0 Highlights

- **Discovery-First Templates (No Spoilers)**: All 4 modules (`[1] Arrays`, `[2] Linked Lists`, `[3] Stacks`, `[4] Queues`) start with clean class skeletons and empty `TODO` method bodies so students invent the loops, shifts, and pointer rewires themselves.
- **Progressive Clues (`Need a Hint? (0/3)`)**: Collapsed by default; reveals one clue at a time only when clicked.
- **Dynamic Structure Experimentation**: `Game.SyncInventory(target)` and `Game.Inspect(target)` introspect runtime types automatically. Students can rewrite Module 1 with their own `Node` + `LinkedList` class, pass `head` to `Game.SyncInventory(head)`, and watch the Memory Visualizer and Big O analyzer switch dynamically to pointer chains!
- **Decluttered 3-Column Dark-Mode UI**: 65% dominant 2D pixel-art dungeon viewport with interactive treasure chest and semi-transparent `[0]..[5]` inventory pouch HUD, paired with a 35% Memory Visualizer featuring a **Show Memory Addresses** toggle (hex addresses hidden by default).
- **Safety & Diagnostics**: Cycle and infinite-loop protection halts execution gracefully after 500 steps with line-numbered diagnostics in the Output Console.
