/* ==========================================================================
   CodeQuest: C# Data Structures Edition (V2.0 — Discovery-First Overhaul)
   Curriculum Modules, Spoiler-Free Starter Templates, Progressive Hints &
   Outcome-Based Mini Goal Validation
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    /**
     * Dynamically detect the primary data field name on any user-defined Node instance.
     */
    function detectNodeDataField(node) {
        if (!node || !node.fields) return 'Item';
        var preferred = ['Item', 'Action', 'Unit', 'Data', 'Value', 'Name', 'item', 'data', 'value'];
        for (var i = 0; i < preferred.length; i++) {
            if (Object.prototype.hasOwnProperty.call(node.fields, preferred[i])) {
                return preferred[i];
            }
        }
        var keys = Object.keys(node.fields);
        for (var k = 0; k < keys.length; k++) {
            if (keys[k].toLowerCase() !== 'next' && keys[k].toLowerCase() !== 'prev') {
                return keys[k];
            }
        }
        return 'Item';
    }

    /**
     * Dynamically detect the Next pointer field name on any user-defined Node instance.
     */
    function detectNodeNextField(node) {
        if (!node || !node.fields) return 'Next';
        if (Object.prototype.hasOwnProperty.call(node.fields, 'Next')) return 'Next';
        if (Object.prototype.hasOwnProperty.call(node.fields, 'next')) return 'next';
        return 'Next';
    }

    /**
     * Safely traverse any linked-node structure (detecting cycles & arbitrary field names).
     */
    function collectChain(headObj, dataFieldOverride, nextFieldOverride, maxNodes) {
        var limit = maxNodes || 50;
        var visited = new Set();
        var items = [];
        var curr = headObj;
        var hasCycle = false;

        // If a list wrapper (e.g. LinkedList with .Head / .head / .top) was passed, unwrap it
        if (curr && curr.__type === 'instance' && curr.fields) {
            var nf = detectNodeNextField(curr);
            if (!Object.prototype.hasOwnProperty.call(curr.fields, nf)) {
                if (curr.fields.Head && curr.fields.Head.__type === 'instance') curr = curr.fields.Head;
                else if (curr.fields.head && curr.fields.head.__type === 'instance') curr = curr.fields.head;
                else if (curr.fields.top && curr.fields.top.__type === 'instance') curr = curr.fields.top;
            }
        }

        while (curr && curr.__type === 'instance') {
            if (visited.has(curr.__addr)) {
                hasCycle = true;
                break;
            }
            visited.add(curr.__addr);
            var df = dataFieldOverride && Object.prototype.hasOwnProperty.call(curr.fields, dataFieldOverride)
                ? dataFieldOverride
                : detectNodeDataField(curr);
            var nxf = nextFieldOverride && Object.prototype.hasOwnProperty.call(curr.fields, nextFieldOverride)
                ? nextFieldOverride
                : detectNodeNextField(curr);
            var nextObj = curr.fields[nxf] || null;

            items.push({
                addr: curr.__addr,
                className: curr.className,
                value: curr.fields[df],
                nextAddr: nextObj && nextObj.__addr ? nextObj.__addr : null
            });
            curr = nextObj;
            if (items.length >= limit) {
                hasCycle = true;
                break;
            }
        }
        return { items: items, hasCycle: hasCycle };
    }

    /**
     * Polymorphically extract an ordered sequence of item values from the final
     * Game.SyncInventory(...) target (whether C# string[] array OR linked Node/List!).
     */
    function extractInventoryOutcome(res) {
        if (!res) return { values: [], hasCycle: false, structure: 'none' };

        // 1. Prefer the exact target passed into Game.SyncInventory(target)
        var syncCall = null;
        for (var i = res.bridgeCalls.length - 1; i >= 0; i--) {
            if (res.bridgeCalls[i].method === 'SyncInventory' || res.bridgeCalls[i].method === 'RenderLinkedList') {
                syncCall = res.bridgeCalls[i];
                break;
            }
        }

        var target = syncCall ? syncCall.args[0] : (res.lastSyncedTarget || res.primaryArray || res.primaryInstance);
        if (!target) return { values: [], hasCycle: false, structure: 'none' };

        if (target.__type === 'array') {
            return {
                values: target.elements.slice(),
                hasCycle: false,
                structure: 'array'
            };
        }

        if (target.__type === 'instance') {
            var chain = collectChain(target);
            return {
                values: chain.items.map(function (n) { return n.value; }),
                hasCycle: chain.hasCycle,
                structure: 'linked'
            };
        }

        return { values: [], hasCycle: false, structure: 'none' };
    }

    CQ.MODULES = [
        /* ------------------------------------------------------------------
           MODULE 1: ARRAYS (OR TRY A LINKED LIST!)
           ------------------------------------------------------------------ */
        {
            id: 'arrays',
            number: 1,
            shortTitle: 'Arrays',
            fileName: 'InventoryArray.cs',
            title: 'Fixed-Capacity Inventory Insertion',
            problemStatement: 'The chest contains a Hookshot! Insert it into your inventory at index 2 without overwriting your Potion or Bomb.',
            hints: [
                'In a contiguous array, placing a new item at index 2 means slots [2] and [3] must first move one slot to the right so nothing is overwritten.',
                'Think about loop direction: if you copy left-to-right (Items[i + 1] = Items[i]), you will overwrite items before reading them. Try looping backwards from Size down to index + 1!',
                'Guard against a full array (Size >= Items.Length), shift with Items[i] = Items[i - 1], then place Items[index] = newItem and increment Size++. Want to experiment? Rewrite Main() with a Node + LinkedList and pass head to Game.SyncInventory(head)!'
            ],
            victoryTitle: 'Hookshot Equipped!',
            victorySubtitle: 'Your gear is intact with Hookshot at position 2.',
            starterCode:
`using System;

class InventoryArray
{
    public string[] Items = new string[6] { "Sword", "Shield", "Potion", "Bomb", null, null };
    public int Size = 4;

    public void InsertAt(int index, string newItem)
    {
        // TODO: Write your code here to shift items right and insert newItem
    }
}

class Program
{
    static void Main()
    {
        InventoryArray inv = new InventoryArray();
        inv.InsertAt(2, "Hookshot");
        Game.SyncInventory(inv.Items);

        // Experiment: Try creating a Node & LinkedList class instead,
        // chain your items together, and call Game.SyncInventory(head)!
    }
}`,
            initialMemory: {
                kind: 'array',
                label: 'InventoryArray.Items',
                capacity: 6,
                size: 4,
                baseAddr: 0x00A1,
                slots: [
                    { index: 0, addr: '0x00A1', value: 'Sword', state: 'idle' },
                    { index: 1, addr: '0x00A5', value: 'Shield', state: 'idle' },
                    { index: 2, addr: '0x00A9', value: 'Potion', state: 'idle' },
                    { index: 3, addr: '0x00AD', value: 'Bomb', state: 'idle' },
                    { index: 4, addr: '0x00B1', value: null, state: 'empty' },
                    { index: 5, addr: '0x00B5', value: null, state: 'empty' }
                ],
                shiftArrow: null,
                activeVars: {}
            },
            checklist: [
                {
                    id: 'arr-pos2',
                    label: 'Place "Hookshot" at position 2 in your synced inventory',
                    check: function (res) {
                        var out = extractInventoryOutcome(res);
                        var synced = res.bridgeCalls.some(function (c) {
                            return c.method === 'SyncInventory' || c.method === 'RenderLinkedList';
                        });
                        return synced && !out.hasCycle && out.values[2] === 'Hookshot';
                    }
                },
                {
                    id: 'arr-intact',
                    label: 'Keep all existing gear ("Sword", "Shield", "Potion", "Bomb") without overwriting',
                    check: function (res) {
                        var out = extractInventoryOutcome(res);
                        return !out.hasCycle &&
                            out.values[0] === 'Sword' &&
                            out.values[1] === 'Shield' &&
                            out.values[2] === 'Hookshot' &&
                            out.values[3] === 'Potion' &&
                            out.values[4] === 'Bomb';
                    }
                }
            ]
        },

        /* ------------------------------------------------------------------
           MODULE 2: LINKED LISTS
           ------------------------------------------------------------------ */
        {
            id: 'linkedlist',
            number: 2,
            shortTitle: 'Linked Lists',
            fileName: 'LinkedList.cs',
            title: 'Node Class & Pointer Insertion',
            problemStatement: 'Your quest gear is linked together by Next pointers. Traverse from Head to find "Sword", then splice a new "Hookshot" node directly after it without breaking the chain.',
            hints: [
                'Start a local cursor variable at the front of the chain: Node current = Head; then advance step-by-step with a while loop.',
                'In your while condition, always check current != null BEFORE reading current.Item != targetItem to avoid a NullReferenceException.',
                'Order matters when splicing! First point newNode.Next = current.Next so you do not orphan "Shield" and "Potion", then rewire current.Next = newNode.'
            ],
            victoryTitle: 'Chain Spliced!',
            victorySubtitle: 'New Hookshot node linked into the quest chain with zero shifts.',
            starterCode:
`using System;

class Node
{
    public string Item;
    public Node Next;

    public Node(string item)
    {
        Item = item;
        Next = null;
    }
}

class LinkedList
{
    public Node Head;

    public void InsertAfter(string targetItem, string newItem)
    {
        // TODO: Traverse from Head to find targetItem, then link a new Node after it
    }
}

class Program
{
    static void Main()
    {
        LinkedList questItems = new LinkedList();
        questItems.Head = new Node("Sword");
        questItems.Head.Next = new Node("Shield");
        questItems.Head.Next.Next = new Node("Potion");

        questItems.InsertAfter("Sword", "Hookshot");
        Game.RenderLinkedList(questItems.Head);
    }
}`,
            initialMemory: {
                kind: 'linkedlist',
                nodes: [],
                detachedNodes: [],
                poppedNode: null,
                dequeuedNode: null,
                cycleDetected: false,
                activeVars: {}
            },
            checklist: [
                {
                    id: 'll-splice',
                    label: 'Locate "Sword" from Head and link "Hookshot" right after it',
                    check: function (res) {
                        var head = res.lastRenderedHead || (res.primaryInstance && res.primaryInstance.fields.Head);
                        var chain = collectChain(head);
                        var called = res.bridgeCalls.some(function (c) {
                            return c.method === 'RenderLinkedList' || c.method === 'SyncInventory';
                        });
                        return called && !chain.hasCycle && chain.items.length >= 2 &&
                            chain.items[0].value === 'Sword' && chain.items[1].value === 'Hookshot';
                    }
                },
                {
                    id: 'll-chain',
                    label: 'Keep "Shield" → "Potion" intact after "Hookshot" with zero cycles',
                    check: function (res) {
                        var head = res.lastRenderedHead || (res.primaryInstance && res.primaryInstance.fields.Head);
                        var chain = collectChain(head);
                        var vals = chain.items.map(function (n) { return n.value; });
                        return !chain.hasCycle && vals.length === 4 &&
                            vals[0] === 'Sword' && vals[1] === 'Hookshot' &&
                            vals[2] === 'Shield' && vals[3] === 'Potion';
                    }
                }
            ]
        },

        /* ------------------------------------------------------------------
           MODULE 3: STACKS
           ------------------------------------------------------------------ */
        {
            id: 'stacks',
            number: 3,
            shortTitle: 'Stacks',
            fileName: 'UndoStack.cs',
            title: 'LIFO Dungeon Undo History',
            problemStatement: 'A dungeon trap sprang when the hero opened the chest! Implement Push and Pop with the linked top pointer so the hero rewinds their last move in O(1) time.',
            hints: [
                'A stack is Last-In, First-Out (LIFO): every new ActionNode must be inserted at the front (top), never by walking to the end of the list.',
                'In Push(action), allocate a new ActionNode, set its Next pointer to the current top, and then move top to point to the new node.',
                'In Pop(), return null if top == null; otherwise save top.Action in a variable, advance top = top.Next, and return the saved action.'
            ],
            victoryTitle: 'Action Rewound in O(1)!',
            victorySubtitle: '"Open Chest" was popped from top instantly with zero loops.',
            starterCode:
`using System;

class ActionNode
{
    public string Action;
    public ActionNode Next;

    public ActionNode(string action)
    {
        Action = action;
        Next = null;
    }
}

class UndoStack
{
    private ActionNode top = null;

    public void Push(string action)
    {
        // TODO: Allocate a new ActionNode and update top in O(1)
    }

    public string Pop()
    {
        // TODO: Remove and return the top action (or null if empty)
        return null;
    }
}

class Program
{
    static void Main()
    {
        UndoStack history = new UndoStack();
        history.Push("Move North");
        history.Push("Push Block");
        history.Push("Open Chest");

        string lastAction = history.Pop();
        Game.RewindAction(lastAction);
    }
}`,
            initialMemory: {
                kind: 'stack',
                nodes: [],
                detachedNodes: [],
                poppedNode: null,
                dequeuedNode: null,
                cycleDetected: false,
                activeVars: {}
            },
            checklist: [
                {
                    id: 'stk-rewind',
                    label: 'Pop and rewind "Open Chest" (most recent action) in O(1) time',
                    check: function (res) {
                        var rewind = res.bridgeCalls.find(function (c) { return c.method === 'RewindAction'; });
                        return !!(rewind && rewind.args[0] === 'Open Chest' && res.metrics.pointerHops === 0 && res.metrics.loopIterations === 0);
                    }
                },
                {
                    id: 'stk-remain',
                    label: 'Leave "Push Block" at top pointing to "Move North"',
                    check: function (res) {
                        var topNode = res.primaryInstance && (res.primaryInstance.fields.top || res.primaryInstance.fields.Top);
                        var chain = collectChain(topNode);
                        var vals = chain.items.map(function (n) { return n.value; });
                        return !chain.hasCycle && vals.length === 2 &&
                            vals[0] === 'Push Block' && vals[1] === 'Move North';
                    }
                }
            ]
        },

        /* ------------------------------------------------------------------
           MODULE 4: QUEUES
           ------------------------------------------------------------------ */
        {
            id: 'queues',
            number: 4,
            shortTitle: 'Queues',
            fileName: 'TurnQueue.cs',
            title: 'FIFO Combat Turn Scheduler',
            problemStatement: 'A Skeleton and Dungeon Bat ambush the hero in the arena! Maintain head and tail pointers so combatants enqueue at the back and dequeue from the front in O(1) time.',
            hints: [
                'Keeping a tail pointer lets Enqueue add to the back in O(1) without traversing from head. Watch the empty-queue case when tail == null!',
                'In Enqueue(unit): if tail == null, both head and tail become the new TurnNode; otherwise link tail.Next = newNode and update tail = newNode.',
                'In Dequeue(): guard head == null, capture head.Unit, advance head = head.Next, and if head is now null, reset tail = null before returning.'
            ],
            victoryTitle: 'Combat Turn Executed!',
            victorySubtitle: 'Hero acted first in FIFO order while Skeleton moved to Head.',
            starterCode:
`using System;

class TurnNode
{
    public string Unit;
    public TurnNode Next;

    public TurnNode(string unit)
    {
        Unit = unit;
        Next = null;
    }
}

class TurnQueue
{
    private TurnNode head = null;
    private TurnNode tail = null;

    public void Enqueue(string unit)
    {
        // TODO: Add unit to tail of the queue in O(1)
    }

    public string Dequeue()
    {
        // TODO: Remove and return unit from head of the queue in O(1)
        return null;
    }
}

class Program
{
    static void Main()
    {
        TurnQueue combatQueue = new TurnQueue();
        combatQueue.Enqueue("Hero");
        combatQueue.Enqueue("Skeleton");
        combatQueue.Enqueue("Dungeon Bat");

        string currentTurn = combatQueue.Dequeue();
        Game.ExecuteTurn(currentTurn);
    }
}`,
            initialMemory: {
                kind: 'queue',
                nodes: [],
                detachedNodes: [],
                poppedNode: null,
                dequeuedNode: null,
                cycleDetected: false,
                activeVars: {}
            },
            checklist: [
                {
                    id: 'q-fifo',
                    label: 'Dequeue and execute "Hero" first (FIFO) in O(1) time',
                    check: function (res) {
                        var exec = res.bridgeCalls.find(function (c) { return c.method === 'ExecuteTurn'; });
                        return !!(exec && exec.args[0] === 'Hero' && res.metrics.pointerHops === 0 && res.metrics.loopIterations === 0);
                    }
                },
                {
                    id: 'q-order',
                    label: 'Advance head to "Skeleton" while tail holds "Dungeon Bat"',
                    check: function (res) {
                        var inst = res.primaryInstance;
                        if (!inst || !inst.fields) return false;
                        var head = inst.fields.head || inst.fields.Head;
                        var tail = inst.fields.tail || inst.fields.Tail;
                        var chain = collectChain(head);
                        var vals = chain.items.map(function (n) { return n.value; });
                        var tailVal = tail && tail.fields ? tail.fields[detectNodeDataField(tail)] : null;
                        return !chain.hasCycle && vals.length === 2 &&
                            vals[0] === 'Skeleton' && vals[1] === 'Dungeon Bat' &&
                            tailVal === 'Dungeon Bat';
                    }
                }
            ]
        },

        /* ------------------------------------------------------------------
           MODULE 5: LINEAR SEARCH (ARRAY & LINKED LIST)
           ------------------------------------------------------------------ */
        {
            id: 'linearsearch',
            number: 5,
            shortTitle: 'Linear Search',
            fileName: 'SearchLab.cs',
            title: 'Linear Search Across Arrays & Lists',
            isSearchModule: true,
            supportsStructureToggle: true,
            supportsApproachToggle: false,
            targetLabel: '"Potion"',
            problemStatement: 'Locate "Potion" in the dungeon gear gallery! Implement Linear Search on an Array or toggle to a Linked List to compare how both scan sequentially in O(N) time.',
            hints: [
                'Linear Search checks one element at a time from index 0 (or Head) until it finds a match or reaches the end.',
                'For an Array, loop for (int i = 0; i < items.Length; i++) and return i as soon as items[i] == target.',
                'For a Linked List, walk Node current = head with int pos = 0; increment pos++ and advance current = current.Next until current == null or current.Item == target.'
            ],
            victoryTitle: 'Potion Located!',
            victorySubtitle: 'Linear Search scanned sequentially until matching "Potion" in O(N) time.',
            starterCode:
`using System;

class SearchLab
{
    public int LinearSearchArray(string[] items, string target)
    {
        // TODO: Loop through items and return the index of target, or -1 if not found
        return -1;
    }

    public int LinearSearchList(Node head, string target)
    {
        // TODO: Traverse from head using Next pointers; return 0-based position or -1
        return -1;
    }
}

class Program
{
    static void Main()
    {
        string[] gear = new string[] { "Bomb", "Bow", "Hookshot", "Lantern", "Potion", "Shield", "Sword" };
        SearchLab lab = new SearchLab();

        int idx = lab.LinearSearchArray(gear, "Potion");
        Game.ReportFound(idx, 0);
    }
}`,
            linkedListStarterCode:
`using System;

class Node
{
    public string Item;
    public Node Next;

    public Node(string item)
    {
        Item = item;
        Next = null;
    }
}

class SearchLab
{
    public int LinearSearchArray(string[] items, string target)
    {
        // TODO: Loop through items and return the index of target, or -1 if not found
        return -1;
    }

    public int LinearSearchList(Node head, string target)
    {
        // TODO: Traverse from head using Next pointers; return 0-based position or -1
        return -1;
    }
}

class Program
{
    static void Main()
    {
        Node head = new Node("Bomb");
        head.Next = new Node("Bow");
        head.Next.Next = new Node("Hookshot");
        head.Next.Next.Next = new Node("Lantern");
        head.Next.Next.Next.Next = new Node("Potion");
        head.Next.Next.Next.Next.Next = new Node("Shield");
        head.Next.Next.Next.Next.Next.Next = new Node("Sword");

        Game.HighlightSearch(head);
        SearchLab lab = new SearchLab();
        int idx = lab.LinearSearchList(head, "Potion");
        Game.ReportFound(idx, 0);
    }
}`,
            getTemplate: function (structure) {
                return structure === 'linkedlist' ? this.linkedListStarterCode : this.starterCode;
            },
            initialMemory: {
                kind: 'array',
                label: 'SearchLab.gear',
                capacity: 7,
                size: 7,
                baseAddr: 0x00A1,
                slots: ['Bomb', 'Bow', 'Hookshot', 'Lantern', 'Potion', 'Shield', 'Sword'].map(function (v, i) {
                    var hex = (0x00A1 + i * 4).toString(16).toUpperCase();
                    while (hex.length < 4) hex = '0' + hex;
                    return { index: i, addr: '0x' + hex, value: v, state: 'idle', vacated: false };
                }),
                vacatedIndices: [],
                activeVars: {}
            },
            getInitialMemory: function (structure) {
                if (structure === 'linkedlist') {
                    return { kind: 'linkedlist', nodes: [], detachedNodes: [], cycleDetected: false, activeVars: {} };
                }
                return this.initialMemory;
            },
            checklist: [
                {
                    id: 'ls-found',
                    label: 'Locate "Potion" and report its exact position (index 4 or matching Node)',
                    check: function (res) {
                        var rep = res.foundReport;
                        if (!rep) return false;
                        if (typeof rep.index === 'number' && rep.index === 4) return true;
                        if (rep.node && rep.node.fields && rep.node.fields[detectNodeDataField(rep.node)] === 'Potion') return true;
                        return false;
                    }
                },
                {
                    id: 'ls-scan',
                    label: 'Scan elements/nodes sequentially via loop comparisons & call Game.ReportFound(...)',
                    check: function (res) {
                        var called = res.bridgeCalls.some(function (c) { return c.method === 'ReportFound'; });
                        return called && res.metrics.comparisons >= 4 && res.metrics.loopIterations >= 4;
                    }
                }
            ]
        },

        /* ------------------------------------------------------------------
           MODULE 6: BINARY SEARCH (ARRAY & LINKED LIST · ITERATIVE & RECURSIVE)
           ------------------------------------------------------------------ */
        {
            id: 'binarysearch',
            number: 6,
            shortTitle: 'Binary Search',
            fileName: 'BinarySearchArray.cs',
            title: 'Binary Search (Iterative & Recursive)',
            isSearchModule: true,
            supportsStructureToggle: true,
            supportsApproachToggle: true,
            targetLabel: 'Relic #60',
            problemStatement: 'Find Relic ID 60 inside the sorted vault! Implement Binary Search iteratively or recursively on an Array for O(log N) speed—then switch to a Linked List to see why middle-node traversal costs O(N).',
            hints: [
                'Array Binary Search maintains left = 0 and right = sortedIds.Length - 1, computing mid = (left + right) / 2 in O(1) random access.',
                'If sortedIds[mid] == target, return mid! If sortedIds[mid] < target, discard the left half (left = mid + 1); otherwise discard the right half (right = mid - 1). In Recursive mode, check base case if (left > right) return -1 first.',
                'On a Singly Linked List, FindMiddle(start, end) advances slow = slow.Next and fast = fast.Next.Next while (fast != end && fast.Next != end) — paying extra O(N) pointer hops on every halving step!'
            ],
            victoryTitle: 'Relic #60 Unlocked!',
            victorySubtitle: 'Compare Array O(log N) halving against Linked List slow/fast pointer traversal below.',
            starterCode:
`using System;

class BinarySearchArray
{
    public int SearchIterative(int[] sortedIds, int target)
    {
        // TODO: Use left, right, and mid pointers inside a while loop
        return -1;
    }

    public int SearchRecursive(int[] sortedIds, int target, int left, int right)
    {
        // TODO: Handle base case (left > right), compute mid, and recurse left or right
        return -1;
    }
}

class Program
{
    static void Main()
    {
        int[] relicIds = new int[] { 10, 20, 30, 40, 50, 60, 70, 80 };
        BinarySearchArray searcher = new BinarySearchArray();

        int foundAt = searcher.SearchIterative(relicIds, 60);
        // Experiment: Swap to searcher.SearchRecursive(relicIds, 60, 0, relicIds.Length - 1);
        Game.ReportFound(foundAt, 0);
    }
}`,
            recursiveArrayStarterCode:
`using System;

class BinarySearchArray
{
    public int SearchIterative(int[] sortedIds, int target)
    {
        // TODO: Use left, right, and mid pointers inside a while loop
        return -1;
    }

    public int SearchRecursive(int[] sortedIds, int target, int left, int right)
    {
        // TODO: Handle base case (left > right), compute mid, and recurse left or right
        return -1;
    }
}

class Program
{
    static void Main()
    {
        int[] relicIds = new int[] { 10, 20, 30, 40, 50, 60, 70, 80 };
        BinarySearchArray searcher = new BinarySearchArray();

        int foundAt = searcher.SearchRecursive(relicIds, 60, 0, relicIds.Length - 1);
        Game.ReportFound(foundAt, 0);
    }
}`,
            linkedIterativeStarterCode:
`using System;

class IntNode
{
    public int Value;
    public IntNode Next;
    public IntNode(int value) { Value = value; Next = null; }
}

class BinarySearchList
{
    private IntNode FindMiddle(IntNode start, IntNode end)
    {
        // TODO: Use slow and fast pointers to find the middle node between start and end
        return null;
    }

    public IntNode SearchIterative(IntNode head, int target)
    {
        // TODO: Narrow [start, end) range using FindMiddle until target is found or empty
        return null;
    }

    public IntNode SearchRecursive(IntNode start, IntNode end, int target)
    {
        // TODO: Base case (start == end), find mid, recurse on left or right half
        return null;
    }
}

class Program
{
    static void Main()
    {
        IntNode head = new IntNode(10);
        head.Next = new IntNode(20);
        head.Next.Next = new IntNode(30);
        head.Next.Next.Next = new IntNode(40);
        head.Next.Next.Next.Next = new IntNode(50);
        head.Next.Next.Next.Next.Next = new IntNode(60);
        head.Next.Next.Next.Next.Next.Next = new IntNode(70);
        head.Next.Next.Next.Next.Next.Next.Next = new IntNode(80);

        Game.HighlightSearch(head);
        BinarySearchList searcher = new BinarySearchList();
        IntNode found = searcher.SearchIterative(head, 60);
        Game.ReportFound(found, 0);
    }
}`,
            linkedRecursiveStarterCode:
`using System;

class IntNode
{
    public int Value;
    public IntNode Next;
    public IntNode(int value) { Value = value; Next = null; }
}

class BinarySearchList
{
    private IntNode FindMiddle(IntNode start, IntNode end)
    {
        // TODO: Use slow and fast pointers to find the middle node between start and end
        return null;
    }

    public IntNode SearchIterative(IntNode head, int target)
    {
        // TODO: Narrow [start, end) range using FindMiddle until target is found or empty
        return null;
    }

    public IntNode SearchRecursive(IntNode start, IntNode end, int target)
    {
        // TODO: Base case (start == end), find mid, recurse on left or right half
        return null;
    }
}

class Program
{
    static void Main()
    {
        IntNode head = new IntNode(10);
        head.Next = new IntNode(20);
        head.Next.Next = new IntNode(30);
        head.Next.Next.Next = new IntNode(40);
        head.Next.Next.Next.Next = new IntNode(50);
        head.Next.Next.Next.Next.Next = new IntNode(60);
        head.Next.Next.Next.Next.Next.Next = new IntNode(70);
        head.Next.Next.Next.Next.Next.Next.Next = new IntNode(80);

        Game.HighlightSearch(head);
        BinarySearchList searcher = new BinarySearchList();
        IntNode found = searcher.SearchRecursive(head, null, 60);
        Game.ReportFound(found, 0);
    }
}`,
            getTemplate: function (structure, approach) {
                if (structure === 'linkedlist') {
                    return approach === 'recursive' ? this.linkedRecursiveStarterCode : this.linkedIterativeStarterCode;
                }
                return approach === 'recursive' ? this.recursiveArrayStarterCode : this.starterCode;
            },
            initialMemory: {
                kind: 'array',
                label: 'BinarySearchArray.relicIds',
                capacity: 8,
                size: 8,
                baseAddr: 0x00A1,
                slots: [10, 20, 30, 40, 50, 60, 70, 80].map(function (v, i) {
                    var hex = (0x00A1 + i * 4).toString(16).toUpperCase();
                    while (hex.length < 4) hex = '0' + hex;
                    return { index: i, addr: '0x' + hex, value: v, state: 'idle', vacated: false };
                }),
                vacatedIndices: [],
                activeVars: {}
            },
            getInitialMemory: function (structure) {
                if (structure === 'linkedlist') {
                    return { kind: 'linkedlist', nodes: [], detachedNodes: [], cycleDetected: false, activeVars: {} };
                }
                return this.initialMemory;
            },
            checklist: [
                {
                    id: 'bs-found',
                    label: 'Locate Relic ID 60 and pass its index (5) or IntNode(60) to Game.ReportFound(...)',
                    check: function (res) {
                        var rep = res.foundReport;
                        if (!rep) return false;
                        if (typeof rep.index === 'number' && rep.index === 5) return true;
                        if (rep.node && rep.node.fields && rep.node.fields[detectNodeDataField(rep.node)] === 60) return true;
                        return false;
                    }
                },
                {
                    id: 'bs-halving',
                    label: 'Halve the search space using mid (Array O(log N)) or slow/fast pointers (List O(N))',
                    check: function (res) {
                        var called = res.bridgeCalls.some(function (c) { return c.method === 'ReportFound'; });
                        if (!called) return false;
                        if (res.metrics.structureKind === 'linkedlist') {
                            return res.metrics.pointerHops >= 2;
                        }
                        return res.metrics.binaryMidJumps >= 1 || res.metrics.usedRecursion;
                    }
                }
            ]
        }
    ];

    CQ.BIGO_SEARCH_TABLE = [
        { key: 'linear-array', algo: 'Linear Search', ds: 'Array', sorted: 'No', time: 'O(N)', space: 'O(1)', typicalOps: 5 },
        { key: 'linear-list', algo: 'Linear Search', ds: 'Linked List', sorted: 'No', time: 'O(N)', space: 'O(1)', typicalOps: 5 },
        { key: 'binary-iter-array', algo: 'Binary Search (Iterative)', ds: 'Array', sorted: 'Yes', time: 'O(log N)', space: 'O(1)', typicalOps: 2 },
        { key: 'binary-rec-array', algo: 'Binary Search (Recursive)', ds: 'Array', sorted: 'Yes', time: 'O(log N)', space: 'O(log N) stack', typicalOps: 2 },
        { key: 'binary-list', algo: 'Binary Search (Iter / Rec)', ds: 'Linked List', sorted: 'Yes', time: 'O(N) (middle)', space: 'O(1) / O(log N)', typicalOps: 11 }
    ];

    CQ.getModuleById = function (id) {
        for (var i = 0; i < CQ.MODULES.length; i++) {
            if (CQ.MODULES[i].id === id) return CQ.MODULES[i];
        }
        return CQ.MODULES[0];
    };

    CQ.collectChain = collectChain;
    CQ.detectNodeDataField = detectNodeDataField;
    CQ.detectNodeNextField = detectNodeNextField;
    CQ.extractInventoryOutcome = extractInventoryOutcome;
})(window.CodeQuest);
