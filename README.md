# CodeQuest // C# Data Structures (V2.0)

Uncluttered, Discovery-First Top-Down 2D Pixel-Art RPG & Dynamic Memory Visualizer for Offline LMS Distribution (macOS & Windows).

## Running Offline (Zero Server Required)

1. Extract this folder anywhere on macOS or Windows.
2. Double-click `index.html` directly in Chrome, Edge, Safari, or Firefox over `file://`.
3. Zero backend, zero local server, zero external CDNs, and zero external image assets.

## Curriculum Modules

1. **[1] Arrays (`InventoryArray.cs`)** — Fixed-capacity array insertion (`O(N)` shifting) or dynamic Linked List swap experimentation.
2. **[2] Linked Lists (`LinkedList.cs`)** — `Node` traversal (`O(N)`) and `O(1)` SVG pointer splicing.
3. **[3] Stacks (`UndoStack.cs`)** — LIFO dungeon undo history (`O(1)` `Push` & `Pop`).
4. **[4] Queues (`TurnQueue.cs`)** — FIFO combat turn scheduler (`O(1)` `Enqueue` & `Dequeue`).
5. **[5] Linear Search (`SearchLab.cs`)** — Sequential `O(N)` search across both Arrays and Linked Lists.
6. **[6] Binary Search (`BinarySearchArray.cs` / `BinarySearchList.cs`)** — Iterative & Recursive Binary Search with `L`/`M`/`R` pointers, live Recursion Call Stack strip (`O(log N)` on Arrays), and slow/fast middle-node traversal (`O(N)` on Linked Lists) with side-by-side Ops comparison.

## Highlights

- **Discovery-First Templates (No Spoilers)**: All 6 modules start with clean class skeletons and empty `TODO` method bodies so students invent the loops, shifts, pointer rewires, and recursion themselves.
- **Progressive Clues (`Need a Hint? (0/3)`)**: Opens a scrollable hint modal revealing one clue at a time.
- **VisuAlgo Record-and-Tween Engine**: Smooth Promise-based `requestAnimationFrame` tweens, overlay SVG cubic-bezier arrows, `0.5x / 1x / 2x` speed control, and a live Floating Step Caption pill.
- **Safety & Diagnostics**: Halts infinite loops after 500 steps and recursive stack overflows after 64 call frames cleanly with line-numbered diagnostics.
