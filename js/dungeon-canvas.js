/* ==========================================================================
   CodeQuest: C# Data Structures Edition (V2.5 — Synchronized Dungeon Tweens)
   Expansive 2D Top-Down Pixel-Art RPG Dungeon Viewport
   Synchronizes hero, chest, Hookshot flight, traversal beam, & combat arena
   with the Record-and-Tween AnimationPlayer
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    var W = 704;
    var H = 416;

    function DungeonRenderer(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.ctx.imageSmoothingEnabled = false;

        this.moduleId = 'arrays';
        this.visualMode = 'array';
        this.time = 0;
        this.lastFrame = performance.now();
        this.particles = [];
        this.floatingTexts = [];
        this.shakeTimer = 0;
        this.chestBounce = 0;
        this.chestBounds = { x: 454, y: 162, w: 56, h: 56 };

        this.resetState('arrays');
        this._bindCanvasClick();
        this._loop = this._loop.bind(this);
        requestAnimationFrame(this._loop);
    }

    DungeonRenderer.prototype._bindCanvasClick = function () {
        var self = this;
        this.canvas.addEventListener('click', function (e) {
            var rect = self.canvas.getBoundingClientRect();
            var scaleX = W / rect.width;
            var scaleY = H / rect.height;
            var mx = (e.clientX - rect.left) * scaleX;
            var my = (e.clientY - rect.top) * scaleY;
            var b = self.chestBounds;
            if (b && mx >= b.x - 10 && mx <= b.x + b.w + 10 && my >= b.y - 10 && my <= b.y + b.h + 10) {
                self.chestBounce = 1.0;
                self.spawnParticles(b.x + b.w / 2, b.y + 18, '#fbbf24', 14, 2.2);
                var msg = self.moduleId === 'arrays'
                    ? 'Chest: Hookshot! Insert at [2]'
                    : (self.moduleId === 'linkedlist'
                        ? 'Chest: Hookshot! Link after Sword'
                        : (self.moduleId === 'stacks'
                            ? 'Cursed Chest! Pop() to rewind'
                            : 'Victory Chest! Win in FIFO order'));
                self.spawnText(b.x + b.w / 2, b.y - 10, msg, '#fbbf24');
            }
        });
    };

    DungeonRenderer.prototype.cancelTweens = function () {
        this.shiftAnim = null;
        this.insertAnim = null;
        this.hookshotFlight = null;
        this.readScanIdx = null;
        this.beamFlash = 0;
    };

    DungeonRenderer.prototype.resetState = function (moduleId) {
        this.cancelTweens();
        this.moduleId = moduleId;
        this.visualMode = moduleId === 'arrays' ? 'array' : moduleId;
        this.particles = [];
        this.floatingTexts = [];
        this.shakeTimer = 0;
        this.chestBounce = 0;
        this.victory = false;
        this.victoryTimer = 0;
        this.hookshotProgress = 0;
        this.chestOpen = false;
        this.errorFlash = 0;

        // Arrays pouch HUD
        this.hotbar = ['Sword', 'Shield', 'Potion', 'Bomb', null, null];
        this.vacatedIndices = new Set();
        this.readScanIdx = null;
        this.shiftAnim = null;     // { fromIdx, toIdx, item, elapsed, dur }
        this.insertAnim = null;    // { idx, item, elapsed, dur }
        this.hookshotFlight = null;// { item, targetSlotIdx, elapsed, dur }

        // Linked List chain
        this.chainItems = [];
        this.detachedItem = null;
        this.cursorAddr = null;
        this.beamFlash = 0;
        this.beamMatched = false;
        this.spliceFlash = 0;

        // Stack room
        this.heroPos = { x: 204, y: 256 };
        this.heroTarget = { x: 204, y: 256 };
        this.blockPos = { x: 320, y: 192 };
        this.blockTarget = { x: 320, y: 192 };
        this.stackActions = [];
        this.rewindSwirl = 0;
        this.ghostTrail = [];

        // Queue arena
        this.combatQueue = [];
        this.activeAttacker = null;
        this.attackAnim = 0;
        this.slashFlash = 0;
        this.enemyHitFlash = 0;

        // Search Vault / Gallery state (Modules 5 & 6)
        this.searchItems = moduleId === 'binarysearch'
            ? [10, 20, 30, 40, 50, 60, 70, 80]
            : ['Bomb', 'Bow', 'Hookshot', 'Lantern', 'Potion', 'Shield', 'Sword'];
        this.searchActiveIdx = null;
        this.searchDimmed = new Set();
        this.searchDiscarded = new Set();
        this.searchFoundIdx = null;
        this.searchBounds = null;
        this.searchIsLinked = false;
        this.searchSlowIdx = null;
        this.searchFastIdx = null;

        if (moduleId === 'arrays') {
            this.chestBounds = { x: 454, y: 162, w: 56, h: 56 };
        } else if (moduleId === 'linkedlist') {
            this.chestBounds = { x: 590, y: 176, w: 52, h: 52 };
        } else if (moduleId === 'stacks') {
            this.chestBounds = { x: 496, y: 188, w: 54, h: 54 };
        } else if (moduleId === 'queues') {
            this.chestBounds = { x: 328, y: 98, w: 48, h: 48 };
        } else {
            this.chestBounds = null;
        }
    };

    DungeonRenderer.prototype.spawnParticles = function (x, y, color, count, speed) {
        var n = count || 12;
        var spd = speed || 2.4;
        for (var i = 0; i < n; i++) {
            var angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.5;
            var v = spd * (0.5 + Math.random() * 0.9);
            this.particles.push({
                x: x, y: y,
                vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.8,
                size: 3 + Math.floor(Math.random() * 3),
                color: color, life: 1.0, decay: 0.018 + Math.random() * 0.016
            });
        }
    };

    DungeonRenderer.prototype.spawnText = function (x, y, text, color) {
        this.floatingTexts.push({ x: x, y: y, text: text, color: color || '#fbbf24', life: 1.0 });
    };

    DungeonRenderer.prototype.triggerVictory = function () {
        this.victory = true;
        this.victoryTimer = 0;
        this.chestOpen = true;
        this.hookshotProgress = 0;

        var colors = ['#fbbf24', '#22c55e', '#38bdf8', '#f8fafc', '#a855f7'];
        for (var i = 0; i < 48; i++) {
            this.particles.push({
                x: 130 + Math.random() * 440,
                y: 90 + Math.random() * 160,
                vx: (Math.random() - 0.5) * 3.8,
                vy: -1.6 - Math.random() * 2.6,
                size: 4,
                color: colors[i % colors.length],
                life: 1.4,
                decay: 0.012
            });
        }
    };

    /**
     * Synchronized handler called by AnimationPlayer with the exact tween duration!
     */
    DungeonRenderer.prototype.animateFrame = function (step, durationMs) {
        if (!step) return;
        var durSec = Math.max(0.18, (durationMs || 460) / 1000);
        var ev = step.gameEvent;
        var mem = step.memoryState;

        if (mem) {
            if (this.moduleId === 'linearsearch' || this.moduleId === 'binarysearch') {
                this.visualMode = 'search';
                if (mem.kind === 'array' && mem.slots) {
                    this.searchIsLinked = false;
                    this.searchItems = mem.slots.map(function (s) { return s.value; });
                    this.searchDimmed = new Set(mem.dimmedIndices || []);
                    this.searchDiscarded = new Set(mem.discardedIndices || []);
                    this.searchBounds = mem.binaryBounds || null;
                    if (typeof mem.foundIndex === 'number') this.searchFoundIdx = mem.foundIndex;
                } else if (mem.kind === 'linkedlist' && mem.nodes && mem.nodes.length > 0) {
                    this.searchIsLinked = true;
                    this.searchItems = mem.nodes.map(function (n) { return n.value; });
                    var dimSet = new Set();
                    var discSet = new Set();
                    this.searchSlowIdx = null;
                    this.searchFastIdx = null;
                    for (var ni = 0; ni < mem.nodes.length; ni++) {
                        var nd = mem.nodes[ni];
                        if (nd.dimmed) dimSet.add(ni);
                        if (nd.discarded) discSet.add(ni);
                        if (nd.found) this.searchFoundIdx = ni;
                        if (mem.cursorAddr && nd.addr === mem.cursorAddr) this.searchActiveIdx = ni;
                        if (mem.slowAddr && nd.addr === mem.slowAddr) this.searchSlowIdx = ni;
                        if (mem.fastAddr && nd.addr === mem.fastAddr) this.searchFastIdx = ni;
                    }
                    this.searchDimmed = dimSet;
                    this.searchDiscarded = discSet;
                }
            } else if (mem.kind === 'array' && mem.slots) {
                this.visualMode = 'array';
                this.hotbar = mem.slots.map(function (s) { return s.value; });
                this.vacatedIndices = new Set(mem.vacatedIndices || []);
            } else if (mem.kind === 'linkedlist') {
                this.visualMode = 'linkedlist';
                this.chainItems = mem.nodes.map(function (n) { return { value: n.value, addr: n.addr, badges: n.badges }; });
                this.detachedItem = mem.detachedNodes && mem.detachedNodes.length > 0 ? mem.detachedNodes[0] : null;
                if (mem.cursorAddr) this.cursorAddr = mem.cursorAddr;
                if (this.moduleId === 'arrays') {
                    var padded = mem.nodes.map(function (n) { return n.value; }).slice(0, 6);
                    while (padded.length < 6) padded.push(null);
                    this.hotbar = padded;
                    this.vacatedIndices = new Set();
                }
            } else if (mem.kind === 'stack') {
                this.visualMode = 'stack';
                this.stackActions = mem.nodes.map(function (n) { return n.value; });
            } else if (mem.kind === 'queue') {
                this.visualMode = 'queue';
                this.combatQueue = mem.nodes.map(function (n) { return n.value; });
            }
        }

        if (!ev) return;

        switch (ev.type) {
            case 'array_read': {
                this.readScanIdx = ev.index;
                this.searchActiveIdx = ev.index;
                if (this.visualMode === 'search') {
                    var px = this._searchPedestalX(ev.index);
                    this.spawnText(px, 152, 'CHECK [' + ev.index + ']', '#f59e0b');
                } else {
                    var rx = this._hotbarSlotX(ev.index) + 37;
                    this.spawnText(rx, 294, 'O(1) Read [' + ev.index + ']', '#38bdf8');
                }
                break;
            }
            case 'bs_mid': {
                this.searchActiveIdx = ev.mid;
                var mx = this._searchPedestalX(ev.mid);
                this.spawnParticles(mx, 198, '#fbbf24', 10, 2.0);
                this.spawnText(mx, 148, 'MID [' + ev.mid + ']', '#fbbf24');
                break;
            }
            case 'bs_narrow': {
                this.spawnText(W / 2, 134, 'HALVING SEARCH SPACE!', '#38bdf8');
                break;
            }
            case 'search_found': {
                if (typeof ev.index === 'number') this.searchFoundIdx = ev.index;
                var fx = this._searchPedestalX(this.searchFoundIdx !== null ? this.searchFoundIdx : 4);
                this.spawnParticles(fx, 196, '#22c55e', 24, 3.0);
                this.spawnParticles(fx, 196, '#fbbf24', 16, 2.6);
                this.spawnText(fx, 140, '★ FOUND ' + ev.value + '!', '#4ade80');
                break;
            }
            case 'search_not_found': {
                this.spawnText(W / 2, 146, 'Target Not Found (-1)', '#f87171');
                break;
            }
            case 'array_shift': {
                this.readScanIdx = ev.toIndex;
                this.shiftAnim = { fromIdx: ev.fromIndex, toIdx: ev.toIndex, item: ev.item, elapsed: 0, dur: durSec };
                var sx = this._hotbarSlotX(ev.toIndex) + 37;
                this.spawnParticles(sx, 336, '#f59e0b', 10, 2.0);
                this.spawnText(sx, 294, 'SHIFT →', '#f59e0b');
                break;
            }
            case 'array_insert': {
                this.readScanIdx = ev.index;
                this.chestOpen = true;
                this.chestBounce = 0.8;
                this.insertAnim = { idx: ev.index, item: ev.item, elapsed: 0, dur: durSec };
                // Chest -> Hero's head -> Pouch flight!
                this.hookshotFlight = { item: ev.item, targetSlotIdx: ev.index, elapsed: 0, dur: Math.max(0.5, durSec * 1.1) };
                this.spawnParticles(482, 178, '#fbbf24', 18, 2.6);
                this.spawnText(218, 134, '★ ' + ev.item + '!', '#22c55e');
                break;
            }
            case 'sync_inventory': {
                this.chestOpen = true;
                this.readScanIdx = null;
                if (ev.mode === 'linked') {
                    this.visualMode = 'linkedlist';
                    this.spliceFlash = 1.0;
                    this.spawnParticles(W / 2, 200, '#38bdf8', 20, 2.6);
                    this.spawnText(W / 2, 136, 'LINKED INVENTORY SYNCED!', '#38bdf8');
                } else {
                    this.visualMode = 'array';
                    this.hotbar = ev.items.slice();
                    this.spawnParticles(W / 2, 330, '#38bdf8', 18, 2.5);
                    this.spawnText(W / 2, 282, 'POUCH EQUIPPED!', '#38bdf8');
                }
                break;
            }
            case 'node_alloc': {
                if (this.visualMode === 'linkedlist') {
                    if (String(ev.value).toLowerCase().indexOf('hookshot') !== -1) {
                        this.chestOpen = true;
                        this.chestBounce = 0.8;
                    }
                    this.spawnParticles(W / 2, 122, '#a855f7', 12, 2.0);
                    this.spawnText(W / 2, 92, 'new ' + (ev.className || 'Node') + '("' + ev.value + '")', '#c084fc');
                }
                break;
            }
            case 'pointer_hop': {
                this.cursorAddr = ev.toAddr;
                this.beamFlash = 1.0;
                this.beamMatched = false;
                this.spawnText(W / 2, 134, 'HOP → O(N)', '#f59e0b');
                break;
            }
            case 'dungeon_compare': {
                this.cursorAddr = ev.addr;
                this.beamFlash = 1.0;
                this.beamMatched = !!ev.matched;
                this.spawnText(W / 2, 132, ev.matched ? '✓ MATCH FOUND!' : 'Scanning...', ev.matched ? '#22c55e' : '#38bdf8');
                break;
            }
            case 'pointer_rewire': {
                this.spliceFlash = 1.0;
                if (ev.splicedItem && String(ev.splicedItem).toLowerCase().indexOf('hookshot') !== -1) {
                    this.chestOpen = true;
                    this.hookshotFlight = { item: ev.splicedItem, targetSlotIdx: -1, elapsed: 0, dur: Math.max(0.48, durSec) };
                }
                this.spawnParticles(W / 2, 204, '#22c55e', 14, 2.4);
                this.spawnText(W / 2, 152, 'REWIRE O(1)', '#22c55e');
                break;
            }
            case 'chain_align': {
                this.spliceFlash = 1.0;
                this.spawnParticles(W / 2, 204, '#fbbf24', 18, 2.4);
                this.spawnText(W / 2, 146, 'CHAIN ALIGNED!', '#fbbf24');
                break;
            }
            case 'render_linked_list': {
                this.chestOpen = true;
                this.spliceFlash = 1.0;
                this.spawnParticles(W / 2, 204, '#fbbf24', 20, 2.8);
                this.spawnText(W / 2, 136, 'CHAIN SYNCED!', '#fbbf24');
                break;
            }
            case 'stack_push': {
                var act = String(ev.action || '');
                this.ghostTrail.push({ x: this.heroPos.x, y: this.heroPos.y });
                if (act.toLowerCase().indexOf('north') !== -1) {
                    this.heroTarget = { x: 204, y: 192 };
                    this.spawnText(204, 160, 'PUSH: Move North', '#38bdf8');
                } else if (act.toLowerCase().indexOf('block') !== -1) {
                    this.heroTarget = { x: 274, y: 192 };
                    this.blockTarget = { x: 378, y: 192 };
                    this.spawnParticles(350, 214, '#94a3b8', 10, 1.8);
                    this.spawnText(320, 156, 'PUSH: Push Block', '#38bdf8');
                } else if (act.toLowerCase().indexOf('chest') !== -1) {
                    this.heroTarget = { x: 438, y: 192 };
                    this.chestOpen = true;
                    this.spawnParticles(520, 198, '#fbbf24', 14, 2.2);
                    this.spawnText(462, 150, 'PUSH: Open Chest', '#fbbf24');
                }
                break;
            }
            case 'stack_pop': {
                this.rewindSwirl = 1.0;
                this.chestOpen = false;
                this.heroTarget = { x: 274, y: 192 };
                this.spawnParticles(this.heroPos.x + 26, this.heroPos.y + 26, '#a855f7', 16, 2.4);
                this.spawnText(this.heroPos.x + 26, this.heroPos.y - 12, 'POP O(1)', '#c084fc');
                break;
            }
            case 'rewind_action': {
                this.rewindSwirl = 1.3;
                this.chestOpen = false;
                this.heroTarget = { x: 274, y: 192 };
                this.spawnParticles(380, 200, '#38bdf8', 22, 3.0);
                this.spawnText(W / 2, 134, '⏪ REWOUND: ' + ev.action + ' (O(1))', '#22c55e');
                break;
            }
            case 'queue_enqueue': {
                this.spawnParticles(W / 2, 340, '#38bdf8', 10, 2.0);
                this.spawnText(W / 2, 298, 'ENQUEUE: ' + ev.unit + ' (O(1))', '#38bdf8');
                break;
            }
            case 'queue_dequeue': {
                this.spawnText(190, 296, 'DEQUEUE: ' + ev.unit + ' (O(1))', '#22c55e');
                break;
            }
            case 'execute_turn': {
                this.activeAttacker = ev.unit;
                this.attackAnim = 1.0;
                this.slashFlash = 1.0;
                this.enemyHitFlash = 1.0;
                this.shakeTimer = 0.35;
                this.spawnParticles(450, 204, '#fbbf24', 20, 3.2);
                this.spawnParticles(450, 204, '#ef4444', 10, 2.5);
                this.spawnText(W / 2, 132, '⚔ ' + ev.unit + ' STRIKES! (FIFO O(1))', '#fbbf24');
                break;
            }
            case 'error': {
                this.errorFlash = 1.0;
                this.shakeTimer = 0.4;
                this.spawnText(W / 2, 180, '⚠ EXECUTION HALTED', '#ef4444');
                break;
            }
        }
    };

    // Backwards compatibility alias
    DungeonRenderer.prototype.handleStepEvent = DungeonRenderer.prototype.animateFrame;

    DungeonRenderer.prototype._hotbarSlotX = function (idx) {
        var slotW = 74;
        var gap = 10;
        var totalW = 6 * slotW + 5 * gap;
        var startX = Math.floor((W - totalW) / 2);
        return startX + idx * (slotW + gap);
    };

    DungeonRenderer.prototype._loop = function (now) {
        var dt = Math.min((now - this.lastFrame) / 1000, 0.05);
        this.lastFrame = now;
        this.time += dt;

        this._update(dt);
        this._draw();
        requestAnimationFrame(this._loop);
    };

    DungeonRenderer.prototype._update = function (dt) {
        this.heroPos.x += (this.heroTarget.x - this.heroPos.x) * Math.min(1, dt * 8);
        this.heroPos.y += (this.heroTarget.y - this.heroPos.y) * Math.min(1, dt * 8);
        this.blockPos.x += (this.blockTarget.x - this.blockPos.x) * Math.min(1, dt * 8);
        this.blockPos.y += (this.blockTarget.y - this.blockPos.y) * Math.min(1, dt * 8);

        if (this.shiftAnim) {
            this.shiftAnim.elapsed += dt;
            if (this.shiftAnim.elapsed >= this.shiftAnim.dur) this.shiftAnim = null;
        }
        if (this.insertAnim) {
            this.insertAnim.elapsed += dt;
            if (this.insertAnim.elapsed >= this.insertAnim.dur) this.insertAnim = null;
        }
        if (this.hookshotFlight) {
            this.hookshotFlight.elapsed += dt;
            if (this.hookshotFlight.elapsed >= this.hookshotFlight.dur) this.hookshotFlight = null;
        }
        if (this.chestBounce > 0) this.chestBounce = Math.max(0, this.chestBounce - dt * 3.5);
        if (this.beamFlash > 0) this.beamFlash = Math.max(0, this.beamFlash - dt * 1.4);
        if (this.spliceFlash > 0) this.spliceFlash = Math.max(0, this.spliceFlash - dt * 1.4);
        if (this.rewindSwirl > 0) this.rewindSwirl = Math.max(0, this.rewindSwirl - dt * 1.1);
        if (this.attackAnim > 0) this.attackAnim = Math.max(0, this.attackAnim - dt * 1.6);
        if (this.slashFlash > 0) this.slashFlash = Math.max(0, this.slashFlash - dt * 2.2);
        if (this.enemyHitFlash > 0) this.enemyHitFlash = Math.max(0, this.enemyHitFlash - dt * 2.0);
        if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
        if (this.errorFlash > 0) this.errorFlash = Math.max(0, this.errorFlash - dt * 1.8);

        if (this.victory) {
            this.victoryTimer += dt;
            this.hookshotProgress = Math.min(1, this.victoryTimer * 2.2);
        }

        for (var i = this.particles.length - 1; i >= 0; i--) {
            var p = this.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.06;
            p.life -= p.decay;
            if (p.life <= 0) this.particles.splice(i, 1);
        }

        for (var j = this.floatingTexts.length - 1; j >= 0; j--) {
            var ft = this.floatingTexts[j];
            ft.y -= dt * 26;
            ft.life -= dt * 0.68;
            if (ft.life <= 0) this.floatingTexts.splice(j, 1);
        }
    };

    DungeonRenderer.prototype._draw = function () {
        var ctx = this.ctx;
        ctx.save();

        if (this.shakeTimer > 0) {
            var mag = 4 * (this.shakeTimer / 0.35);
            ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
        }

        this._drawDungeonRoom(ctx);

        if (this.visualMode === 'array') this._drawArraysScene(ctx);
        else if (this.visualMode === 'linkedlist') this._drawLinkedListScene(ctx);
        else if (this.visualMode === 'stack') this._drawStacksScene(ctx);
        else if (this.visualMode === 'queue') this._drawQueuesScene(ctx);
        else if (this.visualMode === 'search') this._drawSearchScene(ctx);

        // Chest -> Hero Head -> Pouch Item Flight Animation!
        if (this.hookshotFlight) {
            this._drawHookshotFlight(ctx);
        }

        if (this.errorFlash > 0) {
            ctx.fillStyle = 'rgba(239, 68, 68, ' + (this.errorFlash * 0.24) + ')';
            ctx.fillRect(0, 0, W, H);
        }

        for (var i = 0; i < this.particles.length; i++) {
            var p = this.particles[i];
            ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
            ctx.fillStyle = p.color;
            ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        }
        ctx.globalAlpha = 1;

        ctx.font = 'bold 13px Consolas, Monaco, monospace';
        ctx.textAlign = 'center';
        for (var j = 0; j < this.floatingTexts.length; j++) {
            var ft = this.floatingTexts[j];
            ctx.globalAlpha = Math.max(0, Math.min(1, ft.life));
            ctx.fillStyle = '#090d14';
            ctx.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
            ctx.fillStyle = ft.color;
            ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
        }
        ctx.globalAlpha = 1;

        ctx.restore();
    };

    DungeonRenderer.prototype._drawHookshotFlight = function (ctx) {
        var fl = this.hookshotFlight;
        var t = Math.min(1, fl.elapsed / fl.dur);
        var chestX = this.chestBounds.x + 12;
        var chestY = this.chestBounds.y + 4;
        var heroHeadX = this.visualMode === 'linkedlist' ? 68 : 202;
        var heroHeadY = this.visualMode === 'linkedlist' ? 132 : 120;
        var pouchX = fl.targetSlotIdx >= 0 ? (this._hotbarSlotX(fl.targetSlotIdx) + 21) : W / 2 - 16;
        var pouchY = fl.targetSlotIdx >= 0 ? 326 : 196;

        var x, y, sc = 1;
        if (t < 0.48) {
            // Arc from chest up over hero's head!
            var p1 = t / 0.48;
            var e1 = 1 - Math.pow(1 - p1, 3);
            x = chestX + (heroHeadX - chestX) * e1;
            y = chestY + (heroHeadY - chestY) * e1 - Math.sin(p1 * Math.PI) * 44;
            sc = 1 + Math.sin(p1 * Math.PI) * 0.3;
        } else if (t < 0.72) {
            // Proud showcase hover over hero's head with golden halo!
            x = heroHeadX;
            y = heroHeadY - Math.sin(((t - 0.48) / 0.24) * Math.PI) * 6;
            sc = 1.25;
            ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
            ctx.beginPath();
            ctx.arc(x + 18, y + 18, 28, 0, Math.PI * 2);
            ctx.fill();
        } else {
            // Swoop down into pouch slot!
            var p3 = (t - 0.72) / 0.28;
            var e3 = p3 * p3 * (3 - 2 * p3);
            x = heroHeadX + (pouchX - heroHeadX) * e3;
            y = heroHeadY + (pouchY - heroHeadY) * e3;
            sc = 1.25 - 0.25 * e3;
        }

        var spr = CQ.Sprites.getSpriteNameForLabel(fl.item);
        var size = Math.round(34 * sc);
        CQ.Sprites.drawSprite(ctx, spr, x, y, size);
    };

    DungeonRenderer.prototype._drawDungeonRoom = function (ctx) {
        ctx.fillStyle = '#0b0f18';
        ctx.fillRect(0, 0, W, H);

        var wallH = 74;
        ctx.fillStyle = '#1e273a';
        ctx.fillRect(20, 14, W - 40, wallH);

        ctx.fillStyle = '#121826';
        for (var wy = 14; wy < 14 + wallH; wy += 18) {
            ctx.fillRect(20, wy, W - 40, 2);
            var offset = ((wy - 14) / 18) % 2 === 0 ? 0 : 20;
            for (var wx = 20 + offset; wx < W - 20; wx += 40) ctx.fillRect(wx, wy, 2, 18);
        }

        ctx.fillStyle = '#334155';
        ctx.fillRect(20, 14 + wallH - 4, W - 40, 4);

        ctx.fillStyle = '#090d16';
        ctx.fillRect(W / 2 - 42, 24, 84, wallH - 10);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 3;
        ctx.strokeRect(W / 2 - 42, 24, 84, wallH - 10);

        var tileSize = 32;
        var floorTop = 88;
        var floorBottom = H - 18;
        for (var ty = floorTop; ty < floorBottom; ty += tileSize) {
            for (var tx = 20; tx < W - 20; tx += tileSize) {
                var checker = (((tx / tileSize) | 0) + ((ty / tileSize) | 0)) % 2 === 0;
                ctx.fillStyle = checker ? '#192233' : '#161e2d';
                ctx.fillRect(tx, ty, tileSize - 1, tileSize - 1);
                ctx.fillStyle = 'rgba(148, 163, 184, 0.045)';
                ctx.fillRect(tx + 1, ty + 1, tileSize - 3, 2);
            }
        }

        ctx.strokeStyle = '#2d3b54';
        ctx.lineWidth = 4;
        ctx.strokeRect(20, 14, W - 40, H - 32);

        var torchFrame = Math.floor(this.time * 6) % 2 === 0 ? 'torch_1' : 'torch_2';
        var torchXs = [92, 578];
        for (var t = 0; t < torchXs.length; t++) {
            var txPos = torchXs[t];
            var flicker = 0.86 + Math.sin(this.time * 10 + t * 2) * 0.12;
            var grad = ctx.createRadialGradient(txPos + 16, 48, 4, txPos + 16, 48, 86 * flicker);
            grad.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
            grad.addColorStop(0.5, 'rgba(249, 115, 22, 0.12)');
            grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(txPos + 16, 48, 86 * flicker, 0, Math.PI * 2);
            ctx.fill();
            CQ.Sprites.drawSprite(ctx, torchFrame, txPos, 32, 34);
        }
    };

    /* --- SEMI-TRANSPARENT INVENTORY POUCH HUD ([0]..[5]) --- */
    DungeonRenderer.prototype._drawInventoryPouchHUD = function (ctx) {
        var startX = this._hotbarSlotX(0) - 10;
        var pouchW = (6 * 74 + 5 * 10) + 20;
        ctx.fillStyle = 'rgba(10, 15, 26, 0.62)';
        ctx.fillRect(startX, 304, pouchW, 84);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(startX, 304, pouchW, 84);

        for (var i = 0; i < 6; i++) {
            var sx = this._hotbarSlotX(i);
            var sy = 312;
            var val = this.hotbar[i];
            var isVacated = this.vacatedIndices && this.vacatedIndices.has(i);
            var isInsertTarget = this.insertAnim && this.insertAnim.idx === i;
            var isShiftTarget = this.shiftAnim && this.shiftAnim.toIdx === i;
            var isScan = this.readScanIdx === i;

            ctx.fillStyle = isInsertTarget ? 'rgba(34, 197, 94, 0.26)'
                : isShiftTarget ? 'rgba(245, 158, 11, 0.26)'
                : isScan ? 'rgba(56, 189, 248, 0.2)'
                : 'rgba(17, 25, 42, 0.78)';
            ctx.fillRect(sx, sy, 74, 68);

            ctx.save();
            if (isVacated) ctx.setLineDash([4, 3]);
            ctx.strokeStyle = isInsertTarget ? '#22c55e'
                : isShiftTarget ? '#f59e0b'
                : isScan ? '#38bdf8'
                : isVacated ? '#f59e0b'
                : (val ? 'rgba(148, 163, 184, 0.4)' : 'rgba(71, 85, 105, 0.35)');
            ctx.lineWidth = isScan || isShiftTarget || isInsertTarget ? 2.2 : 1.5;
            ctx.strokeRect(sx, sy, 74, 68);
            ctx.restore();

            ctx.fillStyle = isScan ? '#38bdf8' : '#94a3b8';
            ctx.font = 'bold 10px Consolas, monospace';
            ctx.textAlign = 'left';
            ctx.fillText('[' + i + ']', sx + 5, sy + 13);

            var hideDuringFlight = (this.shiftAnim && this.shiftAnim.toIdx === i && (this.shiftAnim.elapsed / this.shiftAnim.dur) < 0.85)
                || (this.hookshotFlight && this.hookshotFlight.targetSlotIdx === i && (this.hookshotFlight.elapsed / this.hookshotFlight.dur) < 0.9);

            if (isVacated) {
                ctx.fillStyle = '#f59e0b';
                ctx.font = 'italic 9.5px Consolas, monospace';
                ctx.textAlign = 'center';
                ctx.fillText('vacated', sx + 37, sy + 42);
            } else if (val && !hideDuringFlight) {
                CQ.Sprites.drawSprite(ctx, CQ.Sprites.getSpriteNameForLabel(val), sx + 21, sy + 14, 32);
                ctx.fillStyle = '#f1f5f9';
                ctx.font = 'bold 10px Consolas, monospace';
                ctx.textAlign = 'center';
                ctx.fillText(String(val).slice(0, 9), sx + 37, sy + 60);
            } else if (!val) {
                ctx.fillStyle = '#475569';
                ctx.font = '10px Consolas, monospace';
                ctx.textAlign = 'center';
                ctx.fillText('empty', sx + 37, sy + 42);
            }
        }

        if (this.shiftAnim) {
            var t = Math.min(1, this.shiftAnim.elapsed / this.shiftAnim.dur);
            var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
            var fromX = this._hotbarSlotX(this.shiftAnim.fromIdx) + 21;
            var toX = this._hotbarSlotX(this.shiftAnim.toIdx) + 21;
            var curX = fromX + (toX - fromX) * e;
            var curY = 326 - Math.sin(t * Math.PI) * 30;
            CQ.Sprites.drawSprite(ctx, CQ.Sprites.getSpriteNameForLabel(this.shiftAnim.item), curX, curY, 32);

            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(fromX + 16, 304);
            ctx.quadraticCurveTo((fromX + toX) / 2 + 16, 280, toX + 16, 304);
            ctx.stroke();
        }
    };

    /* --- MODULE 1: ARRAYS SCENE --- */
    DungeonRenderer.prototype._drawArraysScene = function (ctx) {
        ctx.fillStyle = '#232e44';
        ctx.fillRect(426, 158, 112, 68);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2;
        ctx.strokeRect(426, 158, 112, 68);

        if (!this.chestOpen) {
            var pulse = 0.2 + Math.sin(this.time * 3.5) * 0.1;
            ctx.fillStyle = 'rgba(251, 191, 36, ' + pulse + ')';
            ctx.beginPath();
            ctx.arc(482, 190, 34, 0, Math.PI * 2);
            ctx.fill();
        }

        var chestY = 162 - Math.sin(this.chestBounce * Math.PI) * 10;
        CQ.Sprites.drawSprite(ctx, this.chestOpen ? 'chest_open' : 'chest_closed', 454, chestY, 56);

        var heroFrame = (this.victory || this.hookshotFlight)
            ? 'hero_celebrate'
            : (Math.floor(this.time * 3) % 2 === 0 ? 'hero_idle1' : 'hero_idle2');
        var hx = 190;
        var hy = 164;
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath();
        ctx.ellipse(hx + 28, hy + 52, 18, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        CQ.Sprites.drawSprite(ctx, heroFrame, hx, hy, 56);

        if (this.victory && this.hookshotProgress > 0) {
            var startX = hx + 50;
            var startY = hy + 28;
            var endX = startX + (462 - startX) * this.hookshotProgress;
            var endY = startY + (186 - startY) * this.hookshotProgress;
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.lineTo(endX, endY);
            ctx.stroke();
            ctx.setLineDash([]);
            CQ.Sprites.drawSprite(ctx, 'hookshot', endX - 16, endY - 16, 32);
        }

        this._drawInventoryPouchHUD(ctx);
    };

    /* --- LINKED LIST SCENE (With Synchronized Traversal Beam!) --- */
    DungeonRenderer.prototype._drawLinkedListScene = function (ctx) {
        var heroFrame = (this.victory || this.hookshotFlight)
            ? 'hero_celebrate'
            : (Math.floor(this.time * 3) % 2 === 0 ? 'hero_idle1' : 'hero_idle2');
        CQ.Sprites.drawSprite(ctx, heroFrame, 56, 174, 54);
        CQ.Sprites.drawSprite(ctx, this.chestOpen ? 'chest_open' : 'chest_closed', 594, 176, 52);

        var items = this.chainItems;
        if (items.length === 0) {
            ctx.fillStyle = '#64748b';
            ctx.font = '12.5px Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillText('Head → null', W / 2, 206);
        } else {
            var count = items.length;
            var spanW = 420;
            var spacing = count > 1 ? Math.min(110, spanW / (count - 1)) : 0;
            var startX = count > 1 ? (W / 2 - ((count - 1) * spacing) / 2) : W / 2;
            var baseY = this.moduleId === 'arrays' ? 194 : 212;

            // Tethers
            for (var i = 0; i < count; i++) {
                var x1 = startX + i * spacing;
                var y1 = baseY + Math.sin(this.time * 2.5 + i) * 4;
                if (i < count - 1) {
                    var x2 = startX + (i + 1) * spacing;
                    var y2 = baseY + Math.sin(this.time * 2.5 + i + 1) * 4;
                    ctx.strokeStyle = this.spliceFlash > 0 ? '#22c55e' : '#38bdf8';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.moveTo(x1 + 26, y1);
                    ctx.lineTo(x2 - 26, y2);
                    ctx.stroke();

                    var pulseT = (this.time * 1.4 + i * 0.3) % 1;
                    ctx.fillStyle = '#f8fafc';
                    ctx.beginPath();
                    ctx.arc((x1 + 26) + ((x2 - 26) - (x1 + 26)) * pulseT, y1 + (y2 - y1) * pulseT, 3, 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            // Nodes + Synchronized Traversal Beam from Hero to `current` node!
            for (var j = 0; j < count; j++) {
                var node = items[j];
                var nx = startX + j * spacing;
                var ny = baseY + Math.sin(this.time * 2.5 + j) * 4;
                var isCursor = this.cursorAddr && this.cursorAddr === node.addr;

                if (isCursor) {
                    // Glowing scanner beam from Hero's hand to the active `current` item!
                    var beamColor = this.beamMatched ? 'rgba(34, 197, 94, 0.65)' : 'rgba(251, 191, 36, 0.55)';
                    ctx.save();
                    ctx.strokeStyle = beamColor;
                    ctx.lineWidth = 3.5;
                    ctx.setLineDash([7, 5]);
                    ctx.beginPath();
                    ctx.moveTo(106, 198);
                    ctx.quadraticCurveTo((106 + nx) / 2, Math.min(198, ny) - 42, nx, ny - 26);
                    ctx.stroke();
                    ctx.restore();
                }

                ctx.fillStyle = isCursor ? 'rgba(251, 191, 36, 0.3)' : 'rgba(56, 189, 248, 0.14)';
                ctx.beginPath();
                ctx.arc(nx, ny, isCursor ? 33 : 30, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = isCursor ? (this.beamMatched ? '#22c55e' : '#fbbf24') : (node.value === 'Hookshot' ? '#22c55e' : '#38bdf8');
                ctx.lineWidth = isCursor ? 3 : 2;
                ctx.beginPath();
                ctx.arc(nx, ny, 26, 0, Math.PI * 2);
                ctx.stroke();

                CQ.Sprites.drawSprite(ctx, CQ.Sprites.getSpriteNameForLabel(node.value), nx - 16, ny - 16, 32);

                ctx.fillStyle = '#f1f5f9';
                ctx.font = 'bold 11px Consolas, monospace';
                ctx.textAlign = 'center';
                ctx.fillText(node.value || 'null', nx, ny + 43);

                if (isCursor) {
                    ctx.fillStyle = this.beamMatched ? '#4ade80' : '#fbbf24';
                    ctx.font = 'bold 10px Consolas, monospace';
                    ctx.fillText('▼ current', nx, ny - 35);
                } else if (j === 0) {
                    ctx.fillStyle = '#38bdf8';
                    ctx.font = 'bold 10px Consolas, monospace';
                    ctx.fillText('HEAD', nx, ny - 34);
                }
            }
        }

        if (this.detachedItem) {
            var dx = W / 2;
            var dy = 122 + Math.sin(this.time * 4) * 3;
            ctx.fillStyle = 'rgba(168, 85, 247, 0.24)';
            ctx.beginPath();
            ctx.arc(dx, dy, 24, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#c084fc';
            ctx.lineWidth = 2;
            ctx.stroke();
            CQ.Sprites.drawSprite(ctx, CQ.Sprites.getSpriteNameForLabel(this.detachedItem.value), dx - 14, dy - 14, 28);
            ctx.fillStyle = '#e9d5ff';
            ctx.font = 'bold 10px Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillText('newNode', dx, dy - 28);
        }

        if (this.moduleId === 'arrays') {
            this._drawInventoryPouchHUD(ctx);
        }
    };

    /* --- MODULE 3: STACKS SCENE --- */
    DungeonRenderer.prototype._drawStacksScene = function (ctx) {
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 2;
        ctx.strokeRect(378, 192, 54, 54);
        ctx.fillStyle = 'rgba(45, 212, 191, 0.12)';
        ctx.fillRect(378, 192, 54, 54);

        for (var g = 0; g < this.ghostTrail.length; g++) {
            var gt = this.ghostTrail[g];
            ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
            ctx.beginPath();
            ctx.arc(gt.x + 26, gt.y + 32, 14, 0, Math.PI * 2);
            ctx.fill();
        }

        CQ.Sprites.drawSprite(ctx, 'block', this.blockPos.x, this.blockPos.y, 54);
        CQ.Sprites.drawSprite(ctx, this.chestOpen ? 'chest_open' : 'chest_closed', 496, 188, 54);

        if (this.rewindSwirl > 0) {
            ctx.save();
            ctx.strokeStyle = 'rgba(56, 189, 248, ' + Math.min(1, this.rewindSwirl) + ')';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(this.heroPos.x + 27, this.heroPos.y + 27, 36 + (1 - this.rewindSwirl) * 18, this.time * 8, this.time * 8 + Math.PI * 1.4);
            ctx.stroke();
            ctx.restore();
        }

        var heroFrame = this.victory
            ? 'hero_celebrate'
            : (Math.floor(this.time * 3) % 2 === 0 ? 'hero_idle1' : 'hero_idle2');
        CQ.Sprites.drawSprite(ctx, heroFrame, this.heroPos.x, this.heroPos.y, 54);

        ctx.fillStyle = 'rgba(10, 15, 26, 0.68)';
        ctx.fillRect(48, 326, W - 96, 54);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(48, 326, W - 96, 54);

        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('UNDO STACK (TOP →):', 64, 357);

        if (this.stackActions.length === 0) {
            ctx.fillStyle = '#64748b';
            ctx.fillText('empty', 214, 357);
        } else {
            var rx = 212;
            for (var s = 0; s < this.stackActions.length; s++) {
                ctx.fillStyle = s === 0 ? 'rgba(168, 85, 247, 0.32)' : 'rgba(56, 189, 248, 0.16)';
                ctx.fillRect(rx, 338, 114, 30);
                ctx.strokeStyle = s === 0 ? '#a855f7' : '#38bdf8';
                ctx.strokeRect(rx, 338, 114, 30);
                ctx.fillStyle = '#f8fafc';
                ctx.font = 'bold 11px Consolas, monospace';
                ctx.textAlign = 'center';
                ctx.fillText(this.stackActions[s], rx + 57, 357);
                rx += 124;
            }
        }
    };

    /* --- MODULE 4: QUEUES SCENE --- */
    DungeonRenderer.prototype._drawQueuesScene = function (ctx) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(W / 2, 224, 210, 68, 0, 0, Math.PI * 2);
        ctx.stroke();

        var dashOffset = this.attackAnim > 0 ? Math.sin(this.attackAnim * Math.PI) * 165 : 0;
        var heroX = 160 + dashOffset;
        var heroY = 184;
        var heroFrame = this.victory
            ? 'hero_celebrate'
            : (Math.floor(this.time * 3) % 2 === 0 ? 'hero_idle1' : 'hero_idle2');

        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath();
        ctx.ellipse(heroX + 28, heroY + 52, 18, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        CQ.Sprites.drawSprite(ctx, heroFrame, heroX, heroY, 56);
        ctx.fillStyle = '#22c55e';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('HERO', heroX + 28, heroY - 8);

        var skelKnock = this.enemyHitFlash > 0 ? Math.sin(this.enemyHitFlash * Math.PI) * 20 : 0;
        var skelX = 434 + skelKnock;
        var skelY = 180;
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath();
        ctx.ellipse(skelX + 28, skelY + 52, 16, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        CQ.Sprites.drawSprite(ctx, 'skeleton', skelX, skelY, 56);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText('SKELETON', skelX + 28, skelY - 8);

        var batFrame = Math.floor(this.time * 7) % 2 === 0 ? 'bat_1' : 'bat_2';
        var batX = 538;
        var batY = 152 + Math.sin(this.time * 4) * 10;
        CQ.Sprites.drawSprite(ctx, batFrame, batX, batY, 48);
        ctx.fillStyle = '#c084fc';
        ctx.fillText('DUNGEON BAT', batX + 24, batY - 6);

        if (this.slashFlash > 0) {
            ctx.save();
            ctx.strokeStyle = 'rgba(251, 191, 36, ' + this.slashFlash + ')';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.arc(412, 206, 46, -Math.PI * 0.65, Math.PI * 0.45);
            ctx.stroke();
            ctx.restore();
        }

        ctx.fillStyle = 'rgba(10, 15, 26, 0.68)';
        ctx.fillRect(48, 322, W - 96, 58);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(48, 322, W - 96, 58);

        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('TURN QUEUE (HEAD → TAIL):', 64, 355);

        if (this.combatQueue.length === 0) {
            ctx.fillStyle = '#64748b';
            ctx.fillText('empty', 250, 355);
        } else {
            var qx = 248;
            for (var q = 0; q < this.combatQueue.length; q++) {
                var unit = this.combatQueue[q];
                var isHead = q === 0;
                var isTail = q === this.combatQueue.length - 1;
                ctx.fillStyle = isHead ? 'rgba(34, 197, 94, 0.24)' : 'rgba(56, 189, 248, 0.14)';
                ctx.fillRect(qx, 333, 122, 36);
                ctx.strokeStyle = isHead ? '#22c55e' : (isTail ? '#a855f7' : '#38bdf8');
                ctx.strokeRect(qx, 333, 122, 36);
                CQ.Sprites.drawSprite(ctx, CQ.Sprites.getSpriteNameForLabel(unit), qx + 7, 339, 24);
                ctx.fillStyle = '#f8fafc';
                ctx.font = 'bold 10.5px Consolas, monospace';
                ctx.textAlign = 'left';
                ctx.fillText(String(unit).slice(0, 11), qx + 36, 355);
                qx += 134;
            }
        }
    };

    DungeonRenderer.prototype._searchPedestalX = function (idx) {
        var count = Math.max(1, this.searchItems.length);
        var span = Math.min(580, (count - 1) * 76);
        var spacing = count > 1 ? span / (count - 1) : 0;
        var startX = W / 2 - span / 2;
        return Math.round(startX + idx * spacing);
    };

    /* --- MODULES 5 & 6: SEARCH GALLERY & SORTED RELIC VAULT --- */
    DungeonRenderer.prototype._drawSearchScene = function (ctx) {
        var items = this.searchItems || [];
        var count = items.length;
        var isBinary = this.moduleId === 'binarysearch';
        var pedY = 204;

        // Hero positioned in foreground scanning the pedestals
        var heroX = W / 2 - 28;
        var heroY = 304;
        var heroFrame = (this.victory || this.searchFoundIdx !== null)
            ? 'hero_celebrate'
            : (Math.floor(this.time * 3) % 2 === 0 ? 'hero_idle1' : 'hero_idle2');

        // Draw subtle linked-list energy chain between pedestals when in Linked List mode
        if (this.searchIsLinked && count > 1) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
            ctx.lineWidth = 2.5;
            for (var li = 0; li < count - 1; li++) {
                var lx1 = this._searchPedestalX(li);
                var lx2 = this._searchPedestalX(li + 1);
                ctx.beginPath();
                ctx.moveTo(lx1 + 22, pedY);
                ctx.lineTo(lx2 - 22, pedY);
                ctx.stroke();
            }
        }

        // Draw search beam from Hero up to active / found pedestal
        var beamTargetIdx = this.searchFoundIdx !== null ? this.searchFoundIdx
            : (this.searchBounds && typeof this.searchBounds.mid === 'number' ? this.searchBounds.mid
            : (this.searchSlowIdx !== null ? this.searchSlowIdx : this.searchActiveIdx));

        if (beamTargetIdx !== null && beamTargetIdx >= 0 && beamTargetIdx < count) {
            var bx = this._searchPedestalX(beamTargetIdx);
            var isFoundBeam = this.searchFoundIdx === beamTargetIdx;
            ctx.save();
            var bGrad = ctx.createLinearGradient(heroX + 28, heroY, bx, pedY);
            bGrad.addColorStop(0, isFoundBeam ? 'rgba(34, 197, 94, 0.12)' : 'rgba(56, 189, 248, 0.12)');
            bGrad.addColorStop(1, isFoundBeam ? 'rgba(34, 197, 94, 0.55)' : 'rgba(251, 191, 36, 0.5)');
            ctx.fillStyle = bGrad;
            ctx.beginPath();
            ctx.moveTo(heroX + 28, heroY + 6);
            ctx.lineTo(bx - 26, pedY + 24);
            ctx.lineTo(bx + 26, pedY + 24);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }

        // Draw pedestals / vault chests
        for (var i = 0; i < count; i++) {
            var px = this._searchPedestalX(i);
            var val = items[i];
            var isFound = this.searchFoundIdx === i;
            var isDiscarded = this.searchDiscarded.has(i);
            var isDimmed = this.searchDimmed.has(i);
            var isActive = (this.searchActiveIdx === i) || (this.searchBounds && this.searchBounds.mid === i);

            ctx.save();
            if (isDiscarded) ctx.globalAlpha = 0.28;
            else if (isDimmed && !isFound) ctx.globalAlpha = 0.52;

            // Stone pedestal base
            ctx.fillStyle = isFound ? 'rgba(34, 197, 94, 0.25)' : (isActive ? 'rgba(251, 191, 36, 0.22)' : '#1c263b');
            ctx.fillRect(px - 28, pedY - 26, 56, 56);
            ctx.strokeStyle = isFound ? '#22c55e' : (isActive ? '#fbbf24' : '#334155');
            ctx.lineWidth = (isFound || isActive) ? 2.5 : 1.5;
            ctx.strokeRect(px - 28, pedY - 26, 56, 56);

            if (isBinary) {
                var cSpr = isFound ? 'chest_open' : 'chest_closed';
                CQ.Sprites.drawSprite(ctx, cSpr, px - 18, pedY - 20, 36);
            } else {
                CQ.Sprites.drawSprite(ctx, CQ.Sprites.getSpriteNameForLabel(val), px - 16, pedY - 18, 32);
            }

            // Label & index below pedestal
            ctx.fillStyle = isFound ? '#4ade80' : '#f1f5f9';
            ctx.font = 'bold 11px Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(isBinary ? ('#' + val) : String(val).slice(0, 8), px, pedY + 46);
            ctx.fillStyle = '#64748b';
            ctx.font = '10px Consolas, monospace';
            ctx.fillText('[' + i + ']', px, pedY + 59);

            // Pointer badges above pedestals (L / M / R or slow / fast)
            var topTag = '';
            var tagColor = '#38bdf8';
            if (this.searchBounds) {
                var parts = [];
                if (this.searchBounds.left === i) parts.push('L');
                if (this.searchBounds.mid === i) parts.push('M');
                if (this.searchBounds.right === i) parts.push('R');
                topTag = parts.join('/');
                tagColor = this.searchBounds.mid === i ? '#fbbf24' : '#38bdf8';
            } else if (this.searchSlowIdx === i || this.searchFastIdx === i) {
                var sp = [];
                if (this.searchSlowIdx === i) sp.push('slow');
                if (this.searchFastIdx === i) sp.push('fast');
                topTag = sp.join('/');
                tagColor = this.searchFastIdx === i ? '#38bdf8' : '#f59e0b';
            }
            if (topTag) {
                ctx.fillStyle = tagColor;
                ctx.font = 'bold 11px Consolas, monospace';
                ctx.fillText(topTag, px, pedY - 34);
            }
            ctx.restore();
        }

        // Hero shadow & sprite
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath();
        ctx.ellipse(heroX + 28, heroY + 52, 18, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        CQ.Sprites.drawSprite(ctx, heroFrame, heroX, heroY, 56);
    };

    CQ.DungeonRenderer = DungeonRenderer;
})(window.CodeQuest);
