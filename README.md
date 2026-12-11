# CodeQuest: C# Data Structures Edition

Offline Top-Down 2D Pixel-Art RPG & Live Memory Visualizer for LMS Distribution (macOS & Windows).

## Running Offline (Zero Server Required)

1. Extract the folder anywhere on macOS or Windows.
2. Double-click `index.html` to open directly in Chrome, Edge, Safari, or Firefox over `file://`.
3. Zero backend, zero local web server, zero external CDN dependencies, and zero external image files.

## Included Curriculum Modules

1. **Arrays (`InventoryArray.cs`)** — Fixed-capacity 6-slot inventory insertion (`O(N)` right-shift animation & contiguous hex addresses `0x00A1`+).
2. **Linked Lists (`LinkedList.cs`)** — `Node` class traversal (`O(N)` search) and `Next` pointer splicing (`O(1)` insertion with zero shifts).
3. **Stacks (`UndoStack.cs`)** — LIFO linked dungeon undo history (`Push` & `Pop` in constant `O(1)` time with Chronos rewind animation).
4. **Queues (`TurnQueue.cs`)** — FIFO combat turn scheduler maintaining `head` and `tail` references (`Enqueue` & `Dequeue` in constant `O(1)` time).

## Classroom Tips

- Click **Run Main()** (`Ctrl+Enter` / `Cmd+Enter`) to animate execution step-by-step.
- Click **Step** (`F10`) to single-step through C# lines while inspecting live heap addresses, pointer badges, and Big O operation counts.
- Click **Practice TODOs** to clear the data structure method bodies for hands-on lab assignments, or **Restore Template** to reload the reference skeleton.
- Built-in **Cycle & Null-Reference Protection** halts infinite loops after 500 steps and reports clear line-numbered diagnostics without freezing the browser tab.
