/* ==========================================================================
   CodeQuest: C# Data Structures Edition
   2D Top-Down Pixel-Art RPG Dungeon Canvas Engine
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    var W = 640;
    var H = 360;

    function DungeonRenderer(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.ctx.imageSmoothingEnabled = false;

        this.moduleId = 'arrays';
        this.time = 0;
        this.lastFrame = performance.now();
        this.particles = [];
        this.floatingTexts = [];
        this.shakeTimer = 0;

        this.resetState('arrays');
        this._loop = this._loop.bind(this);
        requestAnimationFrame(this._loop);
    }

    DungeonRenderer.prototype.resetState = function (moduleId) {
        this.moduleId = moduleId;
        this.particles = [];
        this.floatingTexts = [];
        this.shakeTimer = 0;
        this.victory = false;
        this.victoryTimer = 0;
        this.hookshotProgress = 0;
        this.chestOpen = false;
        this.errorFlash = 0;

        // Module 1: Arrays state
        this.hotbar = ['Sword', 'Shield', 'Potion', 'Bomb', null, null];
        this.shiftAnim = null; // { fromIdx, toIdx, item, t }
        this.insertAnim = null; // { idx, item, t }

        // Module 2: Linked List state
        this.chainItems = []; // [{ value, addr }]
        this.detachedItem = null;
        this.cursorAddr = null;
        this.spliceFlash = 0;

        // Module 3: Stack state
        this.heroPos = { x: 200, y: 235 };
        this.heroTarget = { x: 200, y: 235 };
        this.blockPos = { x: 300, y: 175 };
        this.blockTarget = { x: 300, y: 175 };
        this.stackActions = [];
        this.rewindSwirl = 0;
        this.ghostTrail = [];

        // Module 4: Queue state
        this.combatQueue = [];
        this.activeAttacker = null;
        this.attackAnim = 0;
        this.slashFlash = 0;
        this.enemyHitFlash = 0;

        if (moduleId === 'arrays') {
            this.heroPos = { x: 168, y: 154 };
        } else if (moduleId === 'linkedlist') {
            this.heroPos = { x: 76, y: 154 };
        } else if (moduleId === 'stacks') {
            this.heroPos = { x: 180, y: 236 };
            this.heroTarget = { x: 180, y: 236 };
            this.blockPos = { x: 292, y: 176 };
            this.blockTarget = { x: 292, y: 176 };
        } else if (moduleId === 'queues') {
            this.heroPos = { x: 146, y: 174 };
            this.heroTarget = { x: 146, y: 174 };
        }
    };

    DungeonRenderer.prototype.spawnParticles = function (x, y, color, count, speed) {
        var n = count || 12;
        var spd = speed || 2.4;
        for (var i = 0; i < n; i++) {
            var angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.5;
            var v = spd * (0.5 + Math.random() * 0.9);
            this.particles.push({
                x: x,
                y: y,
                vx: Math.cos(angle) * v,
                vy: Math.sin(angle) * v - 0.8,
                size: 3 + Math.floor(Math.random() * 3),
                color: color,
                life: 1.0,
                decay: 0.018 + Math.random() * 0.016
            });
        }
    };

    DungeonRenderer.prototype.spawnText = function (x, y, text, color) {
        this.floatingTexts.push({
            x: x,
            y: y,
            text: text,
            color: color || '#fbbf24',
            life: 1.0
        });
    };

    DungeonRenderer.prototype.triggerVictory = function () {
        this.victory = true;
        this.victoryTimer = 0;
        this.chestOpen = true;
        this.hookshotProgress = 0;

        var colors = ['#fbbf24', '#22c55e', '#38bdf8', '#f8fafc', '#a855f7'];
        for (var i = 0; i < 45; i++) {
            this.particles.push({
                x: 120 + Math.random() * 400,
                y: 80 + Math.random() * 140,
                vx: (Math.random() - 0.5) * 3.5,
                vy: -1.5 - Math.random() * 2.5,
                size: 4,
                color: colors[i % colors.length],
                life: 1.4,
                decay: 0.012
            });
        }
    };

    DungeonRenderer.prototype.handleStepEvent = function (step) {
        if (!step) return;
        var ev = step.gameEvent;
        var mem = step.memoryState;

        // Always sync linked-list / stack / queue visual lists with memory snapshot
        if (mem) {
            if (mem.kind === 'array' && mem.slots) {
                this.hotbar = mem.slots.map(function (s) { return s.value; });
            } else if (mem.kind === 'linkedlist') {
                this.chainItems = mem.nodes.map(function (n) { return { value: n.value, addr: n.addr, badges: n.badges }; });
                this.detachedItem = mem.detachedNodes.length > 0 ? mem.detachedNodes[0] : null;
            } else if (mem.kind === 'stack') {
                this.stackActions = mem.nodes.map(function (n) { return n.value; });
            } else if (mem.kind === 'queue') {
                this.combatQueue = mem.nodes.map(function (n) { return n.value; });
            }
        }

        if (!ev) return;

        switch (ev.type) {
            case 'array_shift': {
                this.shiftAnim = { fromIdx: ev.fromIndex, toIdx: ev.toIndex, item: ev.item, t: 0 };
                var sx = this._hotbarSlotX(ev.toIndex) + 26;
                var sy = 282;
                this.spawnParticles(sx, sy, '#f59e0b', 10, 2.0);
                this.spawnText(sx, sy - 20, 'SHIFT →', '#f59e0b');
                break;
            }
            case 'array_insert': {
                this.chestOpen = true;
                this.insertAnim = { idx: ev.index, item: ev.item, t: 0 };
                var ix = this._hotbarSlotX(ev.index) + 26;
                this.spawnParticles(ix, 278, '#22c55e', 18, 2.8);
                this.spawnText(ix, 250, '+ ' + ev.item, '#22c55e');
                break;
            }
            case 'sync_inventory': {
                this.hotbar = ev.items.slice();
                this.chestOpen = true;
                this.spawnParticles(320, 282, '#38bdf8', 16, 2.5);
                this.spawnText(320, 232, 'INVENTORY SYNCED!', '#38bdf8');
                break;
            }
            case 'node_alloc': {
                if (this.moduleId === 'linkedlist') {
                    this.spawnParticles(320, 108, '#a855f7', 12, 2.0);
                    this.spawnText(320, 86, 'new Node("' + ev.value + '")', '#c084fc');
                }
                break;
            }
            case 'pointer_hop': {
                this.cursorAddr = ev.toAddr;
                this.spawnText(320, 128, 'HOP → O(N)', '#f59e0b');
                break;
            }
            case 'pointer_rewire': {
                this.spliceFlash = 1.0;
                this.spawnParticles(300, 182, '#22c55e', 14, 2.4);
                this.spawnText(300, 146, 'REWIRE O(1)', '#22c55e');
                break;
            }
            case 'render_linked_list': {
                this.chestOpen = true;
                this.spliceFlash = 1.0;
                this.spawnParticles(320, 180, '#fbbf24', 20, 2.8);
                this.spawnText(320, 125, 'QUEST CHAIN SYNCED!', '#fbbf24');
                break;
            }
            case 'stack_push': {
                var act = String(ev.action || '');
                this.ghostTrail.push({ x: this.heroPos.x, y: this.heroPos.y, alpha: 0.7 });
                if (act.toLowerCase().indexOf('north') !== -1) {
                    this.heroTarget = { x: 180, y: 176 };
                    this.spawnText(180, 148, 'PUSH: Move North', '#38bdf8');
                } else if (act.toLowerCase().indexOf('block') !== -1) {
                    this.heroTarget = { x: 248, y: 176 };
                    this.blockTarget = { x: 344, y: 176 };
                    this.spawnParticles(320, 198, '#94a3b8', 10, 1.8);
                    this.spawnText(290, 142, 'PUSH: Push Block', '#38bdf8');
                } else if (act.toLowerCase().indexOf('chest') !== -1) {
                    this.heroTarget = { x: 400, y: 176 };
                    this.chestOpen = true;
                    this.spawnParticles(458, 176, '#fbbf24', 14, 2.2);
                    this.spawnText(420, 134, 'PUSH: Open Chest', '#fbbf24');
                }
                break;
            }
            case 'stack_pop': {
                this.rewindSwirl = 1.0;
                this.spawnParticles(this.heroPos.x + 24, this.heroPos.y + 24, '#a855f7', 16, 2.4);
                this.spawnText(this.heroPos.x + 24, this.heroPos.y - 10, 'POP O(1)', '#c084fc');
                break;
            }
            case 'rewind_action': {
                this.rewindSwirl = 1.3;
                this.chestOpen = false;
                this.heroTarget = { x: 248, y: 176 };
                this.spawnParticles(360, 185, '#38bdf8', 22, 3.0);
                this.spawnText(330, 128, '⏪ REWOUND: ' + ev.action + ' (O(1))', '#22c55e');
                break;
            }
            case 'queue_enqueue': {
                this.spawnParticles(320, 290, '#38bdf8', 10, 2.0);
                this.spawnText(320, 260, 'ENQUEUE: ' + ev.unit + ' (O(1))', '#38bdf8');
                break;
            }
            case 'queue_dequeue': {
                this.spawnText(170, 255, 'DEQUEUE: ' + ev.unit + ' (O(1))', '#22c55e');
                break;
            }
            case 'execute_turn': {
                this.activeAttacker = ev.unit;
                this.attackAnim = 1.0;
                this.slashFlash = 1.0;
                this.enemyHitFlash = 1.0;
                this.shakeTimer = 0.35;
                this.spawnParticles(408, 180, '#fbbf24', 20, 3.2);
                this.spawnParticles(408, 180, '#ef4444', 10, 2.5);
                this.spawnText(320, 122, '⚔ ' + ev.unit + ' STRIKES! (FIFO O(1))', '#fbbf24');
                break;
            }
            case 'error': {
                this.errorFlash = 1.0;
                this.shakeTimer = 0.4;
                this.spawnText(320, 160, '⚠ RUNTIME HALTED', '#ef4444');
                break;
            }
        }
    };

    DungeonRenderer.prototype._hotbarSlotX = function (idx) {
        var totalW = 6 * 64 + 5 * 10;
        var startX = Math.floor((W - totalW) / 2);
        return startX + idx * 74;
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
        // Smooth hero & block interpolation
        this.heroPos.x += (this.heroTarget.x - this.heroPos.x) * Math.min(1, dt * 8);
        this.heroPos.y += (this.heroTarget.y - this.heroPos.y) * Math.min(1, dt * 8);
        this.blockPos.x += (this.blockTarget.x - this.blockPos.x) * Math.min(1, dt * 8);
        this.blockPos.y += (this.blockTarget.y - this.blockPos.y) * Math.min(1, dt * 8);

        if (this.shiftAnim) {
            this.shiftAnim.t += dt * 3.0;
            if (this.shiftAnim.t >= 1) this.shiftAnim = null;
        }
        if (this.insertAnim) {
            this.insertAnim.t += dt * 2.5;
            if (this.insertAnim.t >= 1) this.insertAnim = null;
        }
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

        // Particles
        for (var i = this.particles.length - 1; i >= 0; i--) {
            var p = this.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.06;
            p.life -= p.decay;
            if (p.life <= 0) this.particles.splice(i, 1);
        }

        // Floating texts
        for (var j = this.floatingTexts.length - 1; j >= 0; j--) {
            var ft = this.floatingTexts[j];
            ft.y -= dt * 28;
            ft.life -= dt * 0.72;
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

        if (this.moduleId === 'arrays') this._drawArraysScene(ctx);
        else if (this.moduleId === 'linkedlist') this._drawLinkedListScene(ctx);
        else if (this.moduleId === 'stacks') this._drawStacksScene(ctx);
        else if (this.moduleId === 'queues') this._drawQueuesScene(ctx);

        // Error flash overlay
        if (this.errorFlash > 0) {
            ctx.fillStyle = 'rgba(239, 68, 68, ' + (this.errorFlash * 0.25) + ')';
            ctx.fillRect(0, 0, W, H);
        }

        // Particles
        for (var i = 0; i < this.particles.length; i++) {
            var p = this.particles[i];
            ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
            ctx.fillStyle = p.color;
            ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        }
        ctx.globalAlpha = 1;

        // Floating texts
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

    DungeonRenderer.prototype._drawDungeonRoom = function (ctx) {
        // Outer obsidian void
        ctx.fillStyle = '#0c101a';
        ctx.fillRect(0, 0, W, H);

        // Top & side stone brick walls
        var wallH = 68;
        ctx.fillStyle = '#1e2638';
        ctx.fillRect(24, 14, W - 48, wallH);

        // Brick lines
        ctx.fillStyle = '#121826';
        for (var wy = 14; wy < 14 + wallH; wy += 17) {
            ctx.fillRect(24, wy, W - 48, 2);
            var offset = ((wy - 14) / 17) % 2 === 0 ? 0 : 18;
            for (var wx = 24 + offset; wx < W - 24; wx += 36) {
                ctx.fillRect(wx, wy, 2, 17);
            }
        }

        // Wall trim & top archway
        ctx.fillStyle = '#334155';
        ctx.fillRect(24, 14 + wallH - 4, W - 48, 4);

        // Center dungeon arch
        ctx.fillStyle = '#0b0f18';
        ctx.fillRect(W / 2 - 36, 26, 72, wallH - 12);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 3;
        ctx.strokeRect(W / 2 - 36, 26, 72, wallH - 12);

        // Stone tiled dungeon floor
        var tileSize = 32;
        var floorTop = 82;
        var floorBottom = H - 20;
        for (var ty = floorTop; ty < floorBottom; ty += tileSize) {
            for (var tx = 24; tx < W - 24; tx += tileSize) {
                var checker = (((tx / tileSize) | 0) + ((ty / tileSize) | 0)) % 2 === 0;
                ctx.fillStyle = checker ? '#192131' : '#161d2b';
                ctx.fillRect(tx, ty, tileSize - 1, tileSize - 1);

                // Subtle pixel bevel highlight
                ctx.fillStyle = 'rgba(148, 163, 184, 0.05)';
                ctx.fillRect(tx + 1, ty + 1, tileSize - 3, 2);
            }
        }

        // Inner room frame border
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 4;
        ctx.strokeRect(24, 14, W - 48, H - 34);

        // Flickering wall torches with warm radial glow
        var torchFrame = Math.floor(this.time * 6) % 2 === 0 ? 'torch_1' : 'torch_2';
        var torchXs = [92, 516];
        for (var t = 0; t < torchXs.length; t++) {
            var txPos = torchXs[t];
            var flicker = 0.85 + Math.sin(this.time * 11 + t * 2) * 0.12;
            var grad = ctx.createRadialGradient(txPos + 16, 46, 4, txPos + 16, 46, 78 * flicker);
            grad.addColorStop(0, 'rgba(251, 191, 36, 0.32)');
            grad.addColorStop(0.5, 'rgba(249, 115, 22, 0.12)');
            grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(txPos + 16, 46, 78 * flicker, 0, Math.PI * 2);
            ctx.fill();

            CQ.Sprites.drawSprite(ctx, torchFrame, txPos, 30, 32);
        }
    };

    /* --- MODULE 1: ARRAYS SCENE --- */
    DungeonRenderer.prototype._drawArraysScene = function (ctx) {
        // Golden dais under treasure chest
        ctx.fillStyle = '#252f45';
        ctx.fillRect(390, 152, 92, 58);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2;
        ctx.strokeRect(390, 152, 92, 58);

        // Treasure chest
        var chestSprite = this.chestOpen ? 'chest_open' : 'chest_closed';
        CQ.Sprites.drawSprite(ctx, chestSprite, 412, 152, 48);

        // Hero
        var heroFrame = this.victory
            ? 'hero_celebrate'
            : (Math.floor(this.time * 3) % 2 === 0 ? 'hero_idle1' : 'hero_idle2');
        var hx = 176;
        var hy = 152;
        // Drop shadow
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(hx + 24, hy + 46, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        CQ.Sprites.drawSprite(ctx, heroFrame, hx, hy, 48);

        // Celebratory Hookshot grapple chain animation!
        if (this.victory && this.hookshotProgress > 0) {
            var startX = hx + 44;
            var startY = hy + 24;
            var endX = startX + (420 - startX) * this.hookshotProgress;
            var endY = startY + (170 - startY) * this.hookshotProgress;

            // Chain links
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.lineTo(endX, endY);
            ctx.stroke();
            ctx.setLineDash([]);

            // Hookshot head at tip
            CQ.Sprites.drawSprite(ctx, 'hookshot', endX - 16, endY - 16, 32);
        }

        // Room title ribbon
        this._drawRoomBanner(ctx, 'OBSIDIAN VAULT · 6-SLOT ARRAY HOTBAR');

        // 6-Slot Dungeon Inventory Hotbar
        for (var i = 0; i < 6; i++) {
            var sx = this._hotbarSlotX(i);
            var sy = 252;
            var val = this.hotbar[i];
            var isInsertTarget = this.insertAnim && this.insertAnim.idx === i;
            var isShiftTarget = this.shiftAnim && this.shiftAnim.toIdx === i;

            ctx.fillStyle = isInsertTarget ? 'rgba(34, 197, 94, 0.25)'
                : isShiftTarget ? 'rgba(245, 158, 11, 0.28)'
                : 'rgba(15, 23, 42, 0.88)';
            ctx.fillRect(sx, sy, 64, 68);

            ctx.strokeStyle = isInsertTarget ? '#22c55e'
                : isShiftTarget ? '#f59e0b'
                : (val ? '#475569' : '#263144');
            ctx.lineWidth = 2;
            ctx.strokeRect(sx, sy, 64, 68);

            // Index badge
            ctx.fillStyle = '#94a3b8';
            ctx.font = 'bold 10px Consolas, monospace';
            ctx.textAlign = 'left';
            ctx.fillText('[' + i + ']', sx + 4, sy + 12);

            // Item sprite (skip if currently mid-flight in shiftAnim to this slot)
            if (val && !(this.shiftAnim && this.shiftAnim.toIdx === i && this.shiftAnim.t < 0.85)) {
                var spr = CQ.Sprites.getSpriteNameForLabel(val);
                CQ.Sprites.drawSprite(ctx, spr, sx + 16, sy + 14, 32);
                ctx.fillStyle = '#e2e8f0';
                ctx.font = 'bold 10px Consolas, monospace';
                ctx.textAlign = 'center';
                ctx.fillText(val.slice(0, 8), sx + 32, sy + 60);
            } else if (!val) {
                ctx.fillStyle = '#475569';
                ctx.font = '10px Consolas, monospace';
                ctx.textAlign = 'center';
                ctx.fillText('null', sx + 32, sy + 42);
            }
        }

        // Animated shifting item arc
        if (this.shiftAnim) {
            var t = this.shiftAnim.t;
            var fromX = this._hotbarSlotX(this.shiftAnim.fromIdx) + 16;
            var toX = this._hotbarSlotX(this.shiftAnim.toIdx) + 16;
            var curX = fromX + (toX - fromX) * t;
            var curY = 266 - Math.sin(t * Math.PI) * 28;
            var shSpr = CQ.Sprites.getSpriteNameForLabel(this.shiftAnim.item);
            CQ.Sprites.drawSprite(ctx, shSpr, curX, curY, 32);

            // Shift arrow
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(fromX + 16, 244);
            ctx.quadraticCurveTo((fromX + toX) / 2 + 16, 224, toX + 16, 244);
            ctx.stroke();
        }
    };

    /* --- MODULE 2: LINKED LISTS SCENE --- */
    DungeonRenderer.prototype._drawLinkedListScene = function (ctx) {
        this._drawRoomBanner(ctx, 'HALL OF TETHERS · HEAP NODE POINTER CHAIN');

        // Hero on left
        var heroFrame = this.victory
            ? 'hero_celebrate'
            : (Math.floor(this.time * 3) % 2 === 0 ? 'hero_idle1' : 'hero_idle2');
        CQ.Sprites.drawSprite(ctx, heroFrame, 56, 168, 48);

        // Chest on right
        CQ.Sprites.drawSprite(ctx, this.chestOpen ? 'chest_open' : 'chest_closed', 540, 168, 44);

        var items = this.chainItems;
        if (items.length === 0) {
            ctx.fillStyle = '#64748b';
            ctx.font = '12px Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillText('Head → null  (Run Main() to allocate quest chain nodes)', W / 2, 198);
            return;
        }

        var count = items.length;
        var spanW = 390;
        var spacing = count > 1 ? Math.min(115, spanW / (count - 1)) : 0;
        var startX = count > 1 ? (W / 2 - ((count - 1) * spacing) / 2) : W / 2;
        var baseY = 194;

        // Draw glowing tether links first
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

                // Moving pulse dot along pointer beam
                var pulseT = (this.time * 1.4 + i * 0.3) % 1;
                var px = (x1 + 26) + ((x2 - 26) - (x1 + 26)) * pulseT;
                var py = y1 + (y2 - y1) * pulseT;
                ctx.fillStyle = '#f8fafc';
                ctx.beginPath();
                ctx.arc(px, py, 3, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Draw floating node pedestals
        for (var j = 0; j < count; j++) {
            var node = items[j];
            var nx = startX + j * spacing;
            var ny = baseY + Math.sin(this.time * 2.5 + j) * 4;
            var isCursor = this.cursorAddr && this.cursorAddr === node.addr;

            // Orb glow
            ctx.fillStyle = isCursor ? 'rgba(251, 191, 36, 0.28)' : 'rgba(56, 189, 248, 0.14)';
            ctx.beginPath();
            ctx.arc(nx, ny, 30, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = isCursor ? '#fbbf24' : (node.value === 'Hookshot' ? '#22c55e' : '#38bdf8');
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(nx, ny, 26, 0, Math.PI * 2);
            ctx.stroke();

            var spr = CQ.Sprites.getSpriteNameForLabel(node.value);
            CQ.Sprites.drawSprite(ctx, spr, nx - 16, ny - 16, 32);

            // Node label & hex addr
            ctx.fillStyle = '#f1f5f9';
            ctx.font = 'bold 11px Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(node.value || 'null', nx, ny + 42);
            ctx.fillStyle = '#64748b';
            ctx.font = '10px Consolas, monospace';
            ctx.fillText(node.addr, nx, ny + 54);

            if (j === 0) {
                ctx.fillStyle = '#38bdf8';
                ctx.font = 'bold 10px Consolas, monospace';
                ctx.fillText('HEAD', nx, ny - 34);
            }
        }

        // Detached newly allocated node floating above chain!
        if (this.detachedItem) {
            var dx = W / 2;
            var dy = 114 + Math.sin(this.time * 4) * 3;
            ctx.fillStyle = 'rgba(168, 85, 247, 0.25)';
            ctx.beginPath();
            ctx.arc(dx, dy, 26, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#c084fc';
            ctx.lineWidth = 2;
            ctx.stroke();
            CQ.Sprites.drawSprite(ctx, CQ.Sprites.getSpriteNameForLabel(this.detachedItem.value), dx - 14, dy - 14, 28);
            ctx.fillStyle = '#e9d5ff';
            ctx.font = 'bold 10px Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillText('newNode (' + this.detachedItem.addr + ')', dx, dy - 30);
        }
    };

    /* --- MODULE 3: STACKS SCENE --- */
    DungeonRenderer.prototype._drawStacksScene = function (ctx) {
        this._drawRoomBanner(ctx, 'CHRONOS CHAMBER · LIFO UNDO STACK');

        // Pressure plate floor rune
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 2;
        ctx.strokeRect(344, 176, 48, 48);
        ctx.fillStyle = 'rgba(45, 212, 191, 0.12)';
        ctx.fillRect(344, 176, 48, 48);

        // Ghost trail footprints
        for (var g = 0; g < this.ghostTrail.length; g++) {
            var gt = this.ghostTrail[g];
            ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
            ctx.beginPath();
            ctx.arc(gt.x + 24, gt.y + 30, 14, 0, Math.PI * 2);
            ctx.fill();
        }

        // Push block
        CQ.Sprites.drawSprite(ctx, 'block', this.blockPos.x, this.blockPos.y, 48);

        // Treasure chest
        CQ.Sprites.drawSprite(ctx, this.chestOpen ? 'chest_open' : 'chest_closed', 446, 176, 48);

        // Rewind vortex ring!
        if (this.rewindSwirl > 0) {
            ctx.save();
            ctx.strokeStyle = 'rgba(56, 189, 248, ' + Math.min(1, this.rewindSwirl) + ')';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(
                this.heroPos.x + 24,
                this.heroPos.y + 24,
                34 + (1 - this.rewindSwirl) * 18,
                this.time * 8,
                this.time * 8 + Math.PI * 1.4
            );
            ctx.stroke();
            ctx.restore();
        }

        // Hero
        var heroFrame = this.victory
            ? 'hero_celebrate'
            : (Math.floor(this.time * 3) % 2 === 0 ? 'hero_idle1' : 'hero_idle2');
        CQ.Sprites.drawSprite(ctx, heroFrame, this.heroPos.x, this.heroPos.y, 48);

        // Mini LIFO action ribbon along bottom of dungeon
        ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
        ctx.fillRect(46, 286, W - 92, 42);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(46, 286, W - 92, 42);

        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('CHRONOS STACK (TOP → BOTTOM):', 58, 311);

        if (this.stackActions.length === 0) {
            ctx.fillStyle = '#64748b';
            ctx.fillText('empty (top == null)', 275, 311);
        } else {
            var rx = 272;
            for (var s = 0; s < this.stackActions.length; s++) {
                var act = this.stackActions[s];
                ctx.fillStyle = s === 0 ? 'rgba(168, 85, 247, 0.3)' : 'rgba(56, 189, 248, 0.16)';
                ctx.fillRect(rx, 294, 102, 26);
                ctx.strokeStyle = s === 0 ? '#a855f7' : '#38bdf8';
                ctx.strokeRect(rx, 294, 102, 26);
                ctx.fillStyle = '#f8fafc';
                ctx.font = 'bold 10px Consolas, monospace';
                ctx.textAlign = 'center';
                ctx.fillText(act, rx + 51, 311);
                rx += 110;
            }
        }
    };

    /* --- MODULE 4: QUEUES SCENE --- */
    DungeonRenderer.prototype._drawQueuesScene = function (ctx) {
        this._drawRoomBanner(ctx, 'CRYPT ARENA · FIFO COMBAT TURN SCHEDULER');

        // Arena battle circle on floor
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(W / 2, 200, 190, 62, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Hero (dashes right on attack!)
        var dashOffset = this.attackAnim > 0 ? Math.sin(this.attackAnim * Math.PI) * 145 : 0;
        var heroX = 148 + dashOffset;
        var heroY = 166;
        var heroFrame = this.victory
            ? 'hero_celebrate'
            : (Math.floor(this.time * 3) % 2 === 0 ? 'hero_idle1' : 'hero_idle2');

        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(heroX + 24, heroY + 46, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        CQ.Sprites.drawSprite(ctx, heroFrame, heroX, heroY, 48);
        ctx.fillStyle = '#22c55e';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('HERO', heroX + 24, heroY - 6);

        // Skeleton enemy
        var skelKnock = this.enemyHitFlash > 0 ? Math.sin(this.enemyHitFlash * Math.PI) * 18 : 0;
        var skelX = 396 + skelKnock;
        var skelY = 162;
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(skelX + 24, skelY + 46, 15, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        CQ.Sprites.drawSprite(ctx, 'skeleton', skelX, skelY, 48);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText('SKELETON', skelX + 24, skelY - 6);

        // Flapping Dungeon Bat
        var batFrame = Math.floor(this.time * 7) % 2 === 0 ? 'bat_1' : 'bat_2';
        var batX = 486;
        var batY = 136 + Math.sin(this.time * 4) * 10;
        CQ.Sprites.drawSprite(ctx, batFrame, batX, batY, 44);
        ctx.fillStyle = '#c084fc';
        ctx.fillText('DUNGEON BAT', batX + 22, batY - 4);

        // Pixel sword slash arc during ExecuteTurn!
        if (this.slashFlash > 0) {
            ctx.save();
            ctx.strokeStyle = 'rgba(251, 191, 36, ' + this.slashFlash + ')';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.arc(375, 186, 42, -Math.PI * 0.65, Math.PI * 0.45);
            ctx.stroke();
            ctx.restore();
        }

        // FIFO Turn Queue Track along bottom
        ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
        ctx.fillRect(46, 278, W - 92, 50);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(46, 278, W - 92, 50);

        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('TURN QUEUE (HEAD → TAIL):', 58, 307);

        if (this.combatQueue.length === 0) {
            ctx.fillStyle = '#64748b';
            ctx.fillText('empty (head == null)', 232, 307);
        } else {
            var qx = 228;
            for (var q = 0; q < this.combatQueue.length; q++) {
                var unit = this.combatQueue[q];
                var isHead = q === 0;
                var isTail = q === this.combatQueue.length - 1;
                ctx.fillStyle = isHead ? 'rgba(34, 197, 94, 0.22)' : 'rgba(56, 189, 248, 0.14)';
                ctx.fillRect(qx, 286, 108, 34);
                ctx.strokeStyle = isHead ? '#22c55e' : (isTail ? '#a855f7' : '#38bdf8');
                ctx.strokeRect(qx, 286, 108, 34);

                CQ.Sprites.drawSprite(ctx, CQ.Sprites.getSpriteNameForLabel(unit), qx + 6, 291, 24);
                ctx.fillStyle = '#f8fafc';
                ctx.font = 'bold 10px Consolas, monospace';
                ctx.textAlign = 'left';
                ctx.fillText(unit.slice(0, 11), qx + 34, 307);
                qx += 120;
            }
        }
    };

    DungeonRenderer.prototype._drawRoomBanner = function (ctx, title) {
        ctx.fillStyle = 'rgba(11, 16, 26, 0.82)';
        ctx.fillRect(150, 22, 340, 22);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1;
        ctx.strokeRect(150, 22, 340, 22);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 11px Consolas, Monaco, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(title, W / 2, 37);
    };

    CQ.DungeonRenderer = DungeonRenderer;
})(window.CodeQuest);
