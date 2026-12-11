/* ==========================================================================
   CodeQuest: C# Data Structures Edition — Curriculum Modules & Assertions
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    /**
     * Helper to traverse a linked-node structure safely (detecting cycles).
     */
    function collectChain(headObj, dataField, nextField, maxNodes) {
        var limit = maxNodes || 50;
        var visited = new Set();
        var items = [];
        var curr = headObj;
        var hasCycle = false;

        while (curr && curr.__type === 'instance') {
            if (visited.has(curr.__addr)) {
                hasCycle = true;
                break;
            }
            visited.add(curr.__addr);
            items.push({
                addr: curr.__addr,
                value: curr.fields[dataField],
                nextAddr: curr.fields[nextField] && curr.fields[nextField].__addr ? curr.fields[nextField].__addr : null
            });
            curr = curr.fields[nextField];
            if (items.length >= limit) {
                hasCycle = true;
                break;
            }
        }
        return { items: items, hasCycle: hasCycle };
    }

    CQ.MODULES = [
        /* ------------------------------------------------------------------
           MODULE 1: ARRAYS
           ------------------------------------------------------------------ */
        {
            id: 'arrays',
            number: 1,
            shortTitle: 'Arrays',
            fileName: 'InventoryArray.cs',
            badge: 'MODULE 1 · ARRAYS',
            title: 'Fixed-Capacity Inventory Insertion',
            theoreticalBigO: 'O(N)',
            complexityClass: 'on', // 'o1' | 'on' | 'mixed'
            narrative: 'Deep inside the Obsidian Vault, the hero discovers a gleaming Hookshot inside a sealed treasure chest! Because the hero\'s belt is backed by a contiguous 6-slot C# array, inserting into the middle requires shifting existing gear rightward one slot at a time.',
            objective: 'Insert "Hookshot" at index 2 of the 6-slot InventoryArray by shifting existing items right from Size down to index + 1, then call Game.SyncInventory(inv.Items).',
            bigoExplanation: 'Inserting into the middle of a fixed-size contiguous array requires shifting up to N - index elements right by one slot to keep memory contiguous. Every shift writes to a new memory address, resulting in linear O(N) time complexity.',
            hint: 'Loop backwards from i = Size down to i > index (using i--). Inside the loop, copy Items[i - 1] into Items[i]. Looping forwards would overwrite items before moving them! Finally, assign Items[index] = newItem and increment Size++.',
            victoryTitle: 'Hookshot Equipped!',
            victorySubtitle: 'All items shifted safely across contiguous memory slots with zero data loss.',
            memoryLayoutLabel: 'CONTIGUOUS ARRAY HEAP (+4B / SLOT)',
            starterCode:
`using System;

class InventoryArray
{
    public string[] Items = new string[6] { "Sword", "Shield", "Potion", "Bomb", null, null };
    public int Size = 4;

    public void InsertAt(int index, string newItem)
    {
        if (Size >= Items.Length) return;

        // TODO: Shift items right from Size down to index + 1
        for (int i = Size; i > index; i--)
        {
            Items[i] = Items[i - 1];
        }

        Items[index] = newItem;
        Size++;
    }
}

class Program
{
    static void Main()
    {
        InventoryArray inv = new InventoryArray();
        inv.InsertAt(2, "Hookshot");
        Game.SyncInventory(inv.Items);
    }
}`,
            practiceCode:
`using System;

class InventoryArray
{
    public string[] Items = new string[6] { "Sword", "Shield", "Potion", "Bomb", null, null };
    public int Size = 4;

    public void InsertAt(int index, string newItem)
    {
        if (Size >= Items.Length) return;

        // TODO: Shift items right from Size down to index + 1
        // Hint: for (int i = Size; i > index; i--) { ... }


        // TODO: Place newItem at index and increment Size

    }
}

class Program
{
    static void Main()
    {
        InventoryArray inv = new InventoryArray();
        inv.InsertAt(2, "Hookshot");
        Game.SyncInventory(inv.Items);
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
                    id: 'arr-insert',
                    label: 'Insert "Hookshot" at index 2 of Items[]',
                    check: function (res) {
                        var arr = res.lastSyncedArray || res.primaryArray;
                        return !!(arr && arr.elements && arr.elements[2] === 'Hookshot');
                    }
                },
                {
                    id: 'arr-shift',
                    label: 'Shift "Potion" → [3] and "Bomb" → [4] without overwriting',
                    check: function (res) {
                        var arr = res.lastSyncedArray || res.primaryArray;
                        return !!(arr && arr.elements && arr.elements[3] === 'Potion' && arr.elements[4] === 'Bomb' && res.metrics.arrayShifts >= 2);
                    }
                },
                {
                    id: 'arr-preserve',
                    label: 'Preserve leading items ("Sword", "Shield") and update Size to 5',
                    check: function (res) {
                        var arr = res.lastSyncedArray || res.primaryArray;
                        var inv = res.primaryInstance;
                        var sizeOk = inv && inv.fields && inv.fields.Size === 5;
                        return !!(arr && arr.elements && arr.elements[0] === 'Sword' && arr.elements[1] === 'Shield' && arr.elements[5] === null && sizeOk);
                    }
                },
                {
                    id: 'arr-bridge',
                    label: 'Invoke Game.SyncInventory(inv.Items) to update dungeon hotbar',
                    check: function (res) {
                        return res.bridgeCalls.some(function (c) { return c.method === 'SyncInventory'; });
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
            badge: 'MODULE 2 · LINKED LISTS',
            title: 'Node Class & Pointer Insertion',
            theoreticalBigO: 'O(N) / O(1)',
            complexityClass: 'mixed',
            narrative: 'In the Hall of Tethers, the hero\'s quest gear is stored in scattered heap nodes linked by Next pointers. Rather than shifting every element in memory, you can splice a brand-new Hookshot node directly behind Sword by rewiring just two pointers!',
            objective: 'Traverse the linked chain from Head to find "Sword", allocate a new Node("Hookshot"), rewire Next pointers without shifting, and call Game.RenderLinkedList(questItems.Head).',
            bigoExplanation: 'Finding a target node requires walking Next pointers from Head — O(N) linear traversal. Once located, allocating newNode and rewiring two Next pointers takes constant O(1) time with zero element shifts!',
            hint: 'First point newNode.Next = current.Next so you do not orphan the rest of the chain! Only after that, update current.Next = newNode.',
            victoryTitle: 'Chain Spliced in O(1)!',
            victorySubtitle: 'New Hookshot node allocated in heap memory and wired with zero array shifts.',
            memoryLayoutLabel: 'LINKED HEAP NODES (NON-CONTIGUOUS)',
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
        Node current = Head;
        while (current != null && current.Item != targetItem)
        {
            current = current.Next;
        }

        if (current != null)
        {
            Node newNode = new Node(newItem);
            newNode.Next = current.Next;
            current.Next = newNode;
        }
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
            practiceCode:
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
        Node current = Head;
        // TODO: Traverse while current != null and current.Item != targetItem


        // TODO: If found, allocate new Node(newItem) and rewire Next pointers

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
                pointers: {},
                activeAddr: null,
                rewireEdge: null,
                cycleDetected: false,
                activeVars: {}
            },
            checklist: [
                {
                    id: 'll-head',
                    label: 'Construct Head chain starting at "Sword"',
                    check: function (res) {
                        var head = res.lastRenderedHead || (res.primaryInstance && res.primaryInstance.fields.Head);
                        var chain = collectChain(head, 'Item', 'Next');
                        return !chain.hasCycle && chain.items.length >= 1 && chain.items[0].value === 'Sword';
                    }
                },
                {
                    id: 'll-splice',
                    label: 'Allocate Node("Hookshot") and splice after "Sword"',
                    check: function (res) {
                        var head = res.lastRenderedHead || (res.primaryInstance && res.primaryInstance.fields.Head);
                        var chain = collectChain(head, 'Item', 'Next');
                        return !chain.hasCycle && chain.items.length >= 2 && chain.items[1].value === 'Hookshot';
                    }
                },
                {
                    id: 'll-intact',
                    label: 'Keep full chain intact with zero cycles (Sword → Hookshot → Shield → Potion)',
                    check: function (res) {
                        var head = res.lastRenderedHead || (res.primaryInstance && res.primaryInstance.fields.Head);
                        var chain = collectChain(head, 'Item', 'Next');
                        var vals = chain.items.map(function (n) { return n.value; });
                        return !chain.hasCycle &&
                            vals.length === 4 &&
                            vals[0] === 'Sword' &&
                            vals[1] === 'Hookshot' &&
                            vals[2] === 'Shield' &&
                            vals[3] === 'Potion';
                    }
                },
                {
                    id: 'll-bridge',
                    label: 'Invoke Game.RenderLinkedList(questItems.Head)',
                    check: function (res) {
                        return res.bridgeCalls.some(function (c) { return c.method === 'RenderLinkedList'; });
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
            badge: 'MODULE 3 · STACKS (LIFO)',
            title: 'LIFO Dungeon Undo History',
            theoreticalBigO: 'O(1)',
            complexityClass: 'o1',
            narrative: 'A cursed dungeon trap triggers the moment the hero opens the chest! Fortunately, the hero carries a Chronos Stack that records every dungeon action on top of a linked top pointer — allowing instant O(1) Last-In, First-Out time reversal.',
            objective: 'Implement Push(action) and Pop() using the linked top pointer so the hero rewinds "Open Chest" in constant O(1) time via Game.RewindAction(lastAction).',
            bigoExplanation: 'Because Push and Pop only allocate or detach a single node at the top reference, no traversal or shifting is ever needed. Both operations execute in strict O(1) constant time regardless of history depth!',
            hint: 'In Push: link newNode.Next = top, then set top = newNode. In Pop: check if (top == null) return null; save top.Action, advance top = top.Next, and return the saved action.',
            victoryTitle: 'Time Rewound in O(1)!',
            victorySubtitle: 'Last-In, First-Out stack rewound "Open Chest" instantly with zero loops.',
            memoryLayoutLabel: 'LIFO LINKED STACK (TOP POINTER)',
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
        ActionNode newNode = new ActionNode(action);
        newNode.Next = top;
        top = newNode;
    }

    public string Pop()
    {
        if (top == null) return null;
        string undone = top.Action;
        top = top.Next;
        return undone;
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
            practiceCode:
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
        // TODO: Allocate ActionNode, point Next to current top, update top

    }

    public string Pop()
    {
        // TODO: Guard null top, save top.Action, advance top = top.Next, return action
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
                pointers: {},
                poppedNode: null,
                activeVars: {}
            },
            checklist: [
                {
                    id: 'stk-push',
                    label: 'Push all 3 dungeon actions onto UndoStack',
                    check: function (res) {
                        return res.metrics.allocations >= 3 && res.methodCallCounts.Push >= 3;
                    }
                },
                {
                    id: 'stk-pop-lifo',
                    label: 'Pop() returns "Open Chest" (LIFO) in O(1) time (0 loops)',
                    check: function (res) {
                        var rewound = res.bridgeCalls.find(function (c) { return c.method === 'RewindAction'; });
                        return !!(rewound && rewound.args[0] === 'Open Chest' && res.metrics.pointerHops === 0);
                    }
                },
                {
                    id: 'stk-top',
                    label: 'Remaining stack top points to "Push Block" → "Move North"',
                    check: function (res) {
                        var topNode = res.primaryInstance && res.primaryInstance.fields.top;
                        var chain = collectChain(topNode, 'Action', 'Next');
                        var vals = chain.items.map(function (n) { return n.value; });
                        return !chain.hasCycle && vals.length === 2 && vals[0] === 'Push Block' && vals[1] === 'Move North';
                    }
                },
                {
                    id: 'stk-bridge',
                    label: 'Invoke Game.RewindAction(lastAction) to animate hero rewind',
                    check: function (res) {
                        return res.bridgeCalls.some(function (c) { return c.method === 'RewindAction' && c.args[0] === 'Open Chest'; });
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
            badge: 'MODULE 4 · QUEUES (FIFO)',
            title: 'FIFO Combat Turn Scheduler',
            theoreticalBigO: 'O(1)',
            complexityClass: 'o1',
            narrative: 'An ambush in the Crypt Arena! A Skeleton and a Dungeon Bat lunge out of the shadows. Maintain both head (front) and tail (back) pointers so combatants enter the turn queue and strike in fair First-In, First-Out order in constant O(1) time.',
            objective: 'Maintain head and tail node references in Enqueue(unit) and Dequeue() so "Hero" dequeues first and strikes via Game.ExecuteTurn(currentTurn).',
            bigoExplanation: 'Keeping a dedicated tail pointer avoids walking the entire list when enqueueing at the back! Both Enqueue (at tail) and Dequeue (at head) execute in constant O(1) time.',
            hint: 'In Enqueue: if tail == null, set head = tail = newNode; otherwise link tail.Next = newNode and advance tail = newNode. In Dequeue: advance head = head.Next, and if head becomes null, also reset tail = null.',
            victoryTitle: 'Combat Turn Executed in O(1)!',
            victorySubtitle: 'Hero acted first in FIFO order while Skeleton advanced to Head and Bat held Tail.',
            memoryLayoutLabel: 'FIFO LINKED QUEUE (HEAD & TAIL POINTERS)',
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
        TurnNode newNode = new TurnNode(unit);
        if (tail == null)
        {
            head = tail = newNode;
            return;
        }
        tail.Next = newNode;
        tail = newNode;
    }

    public string Dequeue()
    {
        if (head == null) return null;
        string activeUnit = head.Unit;
        head = head.Next;
        if (head == null) tail = null;
        return activeUnit;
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
            practiceCode:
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
        TurnNode newNode = new TurnNode(unit);
        // TODO: If tail == null set head = tail = newNode, else append after tail

    }

    public string Dequeue()
    {
        // TODO: Guard null head, extract head.Unit, advance head, clear tail if empty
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
                pointers: {},
                dequeuedNode: null,
                activeVars: {}
            },
            checklist: [
                {
                    id: 'q-enqueue',
                    label: 'Enqueue 3 combatants (Hero, Skeleton, Dungeon Bat)',
                    check: function (res) {
                        return res.metrics.allocations >= 3 && res.methodCallCounts.Enqueue >= 3;
                    }
                },
                {
                    id: 'q-dequeue-fifo',
                    label: 'Dequeue() returns "Hero" (FIFO) in O(1) time (0 loops)',
                    check: function (res) {
                        var exec = res.bridgeCalls.find(function (c) { return c.method === 'ExecuteTurn'; });
                        return !!(exec && exec.args[0] === 'Hero' && res.metrics.pointerHops === 0);
                    }
                },
                {
                    id: 'q-head-tail',
                    label: 'Head advances to "Skeleton" and Tail points to "Dungeon Bat"',
                    check: function (res) {
                        var head = res.primaryInstance && res.primaryInstance.fields.head;
                        var tail = res.primaryInstance && res.primaryInstance.fields.tail;
                        var chain = collectChain(head, 'Unit', 'Next');
                        var vals = chain.items.map(function (n) { return n.value; });
                        return !chain.hasCycle &&
                            vals.length === 2 &&
                            vals[0] === 'Skeleton' &&
                            vals[1] === 'Dungeon Bat' &&
                            tail && tail.fields && tail.fields.Unit === 'Dungeon Bat';
                    }
                },
                {
                    id: 'q-bridge',
                    label: 'Invoke Game.ExecuteTurn(currentTurn) to trigger hero strike',
                    check: function (res) {
                        return res.bridgeCalls.some(function (c) { return c.method === 'ExecuteTurn' && c.args[0] === 'Hero'; });
                    }
                }
            ]
        }
    ];

    CQ.getModuleById = function (id) {
        for (var i = 0; i < CQ.MODULES.length; i++) {
            if (CQ.MODULES[i].id === id) return CQ.MODULES[i];
        }
        return CQ.MODULES[0];
    };

    CQ.collectChain = collectChain;
})(window.CodeQuest);
