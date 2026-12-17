/* ==========================================================================
   CodeQuest: C# Data Structures Edition (V2.5 — VisuAlgo Animation Engine)
   Promise-Based Memory Visualizer with:
   - Arrays: Gliding Scanner Bracket, O(1) Read Pulse, Lift-and-Slide Shifts,
     Vacated Ghost Slots, and Spring-Drop Insertions
   - Linked Lists: Overlay SVG Cubic-Bezier Arrows, stroke-dashoffset Drawing,
     Floating Heap Allocations, Gliding `current` Cursor, and rAF Chain Alignment
   - Stacks & Queues: Smooth FLIP Push/Pop/Enqueue/Dequeue & Gliding Pointers
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    var SVG_NS = 'http://www.w3.org/2000/svg';

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function easeInOutCubic(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    function easeOutCubic(t) {
        return 1 - Math.pow(1 - t, 3);
    }

    function easeOutBack(t) {
        var c1 = 1.70158;
        var c3 = c1 + 1;
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }

    function lerp(a, b, t) {
        return a + (b - a) * t;
    }

    function badgeClass(label) {
        var low = label.toLowerCase();
        if (low === 'head' || low === 'start') return 'ptr-badge ptr-head';
        if (low === 'tail' || low === 'end') return 'ptr-badge ptr-tail';
        if (low === 'top') return 'ptr-badge ptr-top';
        if (low === 'current' || low === 'cur' || low === 'curr' || low === 'slow') return 'ptr-badge ptr-current';
        if (low === 'fast') return 'ptr-badge ptr-fast';
        if (low === 'mid' || low === 'm' || low === 'newnode' || low === 'hook' || low === 'n') return 'ptr-badge ptr-new';
        return 'ptr-badge ptr-var';
    }

    function formatMemValue(val) {
        if (val === null || val === undefined) return '<span class="mem-null">null</span>';
        if (typeof val === 'number') return '<span class="mem-val">' + escapeHtml(String(val)) + '</span>';
        return '<span class="mem-val">"' + escapeHtml(val) + '"</span>';
    }

    function buildCallStackHTML(frames, animType) {
        if (!frames || frames.length === 0) return '';
        var html = '<div class="call-stack-card" id="call-stack-panel">' +
            '<div class="cs-header"><span>CALL STACK</span><span class="cs-depth">Depth ' + frames.length + '</span></div>' +
            '<div class="cs-frames">';
        // Render top of stack at top (newest frame first)
        for (var i = frames.length - 1; i >= 0; i--) {
            var fr = frames[i];
            var cls = 'cs-frame' + (fr.isTop ? ' is-top' : '') + (fr.isTop && animType === 'call_push' ? ' anim-push' : '');
            html += '<div class="' + cls + '">' +
                '<span class="cs-idx">#' + fr.depth + '</span>' +
                '<span class="cs-label">' + escapeHtml(fr.label) + '</span>' +
            '</div>';
        }
        html += '</div></div>';
        return html;
    }

    function MemoryVisualizer(viewportEl, chipEl, sizeEl) {
        this.viewportEl = viewportEl;
        this.chipEl = chipEl;
        this.sizeEl = sizeEl;
        this.showAddresses = false;
        this.lastMemState = null;

        this._rafIds = new Set();
        this._timeouts = new Set();
        this._tempEls = new Set();
        this._nodePosCache = {}; // addr -> { x, y } for smooth FLIP/rAF alignment
        this._scannerIndex = null;
        this._cursorPos = null;  // { x, y } for gliding current pointer badge
    }

    MemoryVisualizer.prototype.setShowAddresses = function (show) {
        this.showAddresses = !!show;
        this.viewportEl.classList.toggle('show-addresses', this.showAddresses);
        if (this.lastMemState) {
            this.render(this.lastMemState);
        }
    };

    /**
     * Immediately cancel every in-flight rAF tween, timeout, and floating clone
     * so Reset never leaves orphaned elements on screen.
     */
    MemoryVisualizer.prototype.cancelAnimations = function () {
        this._rafIds.forEach(function (id) { cancelAnimationFrame(id); });
        this._rafIds.clear();
        this._timeouts.forEach(function (id) { clearTimeout(id); });
        this._timeouts.clear();
        this._tempEls.forEach(function (el) {
            if (el && el.parentNode) el.parentNode.removeChild(el);
        });
        this._tempEls.clear();
    };

    MemoryVisualizer.prototype.resetVisualCaches = function () {
        this.cancelAnimations();
        this._nodePosCache = {};
        this._scannerIndex = null;
        this._cursorPos = null;
    };

    MemoryVisualizer.prototype._tween = function (durationMs, token, onFrame) {
        var self = this;
        var dur = Math.max(40, durationMs || 420);
        return new Promise(function (resolve) {
            if (token && token.cancelled) { resolve(); return; }
            var start = performance.now();
            function tick(now) {
                if (token && token.cancelled) {
                    resolve();
                    return;
                }
                var t = Math.min(1, (now - start) / dur);
                onFrame(t);
                if (t < 1) {
                    var id = requestAnimationFrame(tick);
                    self._rafIds.add(id);
                } else {
                    resolve();
                }
            }
            var id0 = requestAnimationFrame(tick);
            self._rafIds.add(id0);
        });
    };

    MemoryVisualizer.prototype._wait = function (ms, token) {
        var self = this;
        return new Promise(function (resolve) {
            if (token && token.cancelled) { resolve(); return; }
            var tid = setTimeout(function () {
                self._timeouts.delete(tid);
                resolve();
            }, Math.max(0, ms));
            self._timeouts.add(tid);
        });
    };

    MemoryVisualizer.prototype._trackTemp = function (el) {
        this._tempEls.add(el);
        return el;
    };

    MemoryVisualizer.prototype._removeTemp = function (el) {
        if (el && el.parentNode) el.parentNode.removeChild(el);
        this._tempEls.delete(el);
    };

    /* ======================================================================
       STATIC / INSTANT RENDER (Initial Load & Reset)
       ====================================================================== */
    MemoryVisualizer.prototype.render = function (memState) {
        if (!memState) return;
        this.lastMemState = memState;
        this.viewportEl.classList.toggle('show-addresses', this.showAddresses);

        if (memState.kind === 'array') {
            this._renderArrayDOM(memState);
        } else if (memState.kind === 'stack') {
            this._renderStackDOM(memState);
        } else if (memState.kind === 'queue') {
            this._renderQueueDOM(memState);
        } else {
            this._renderLinkedGraphDOM(memState);
        }
    };

    /* ======================================================================
       RECORD-AND-TWEEN FRAME ANIMATOR (Promise-Based)
       ====================================================================== */
    MemoryVisualizer.prototype.animateFrame = function (frame, durationMs, token) {
        if (!frame || !frame.memoryState) return Promise.resolve();
        var mem = frame.memoryState;
        var tw = frame.tween || {};
        this.lastMemState = mem;
        this.viewportEl.classList.toggle('show-addresses', this.showAddresses);

        if (mem.kind === 'array') {
            return this._animateArrayFrame(mem, tw, durationMs, token);
        }
        if (mem.kind === 'stack') {
            return this._animateStackFrame(mem, tw, durationMs, token);
        }
        if (mem.kind === 'queue') {
            return this._animateQueueFrame(mem, tw, durationMs, token);
        }
        return this._animateLinkedFrame(mem, tw, durationMs, token);
    };

    /* ======================================================================
       A. ARRAYS: SCANNER BRACKET, LIFT-AND-SLIDE SHIFT, SPRING DROP INSERT
       ====================================================================== */
    MemoryVisualizer.prototype._renderArrayDOM = function (mem, animType) {
        if (this.chipEl) this.chipEl.textContent = mem.label || 'Contiguous Array';
        if (this.sizeEl) this.sizeEl.textContent = 'Size ' + mem.size + ' / ' + mem.capacity;

        var hasStack = mem.callStackFrames && mem.callStackFrames.length > 0;
        var html = '<div class="mem-flex-shell' + (hasStack ? ' has-call-stack' : '') + '">' +
            '<div class="mem-array-stage" id="mem-array-stage">' +
            '<div class="array-scanner hidden" id="array-scanner"><span class="scanner-badge" id="scanner-badge">O(1) Read</span></div>' +
            '<div class="mem-array-row" id="mem-array-row">';
        for (var i = 0; i < mem.slots.length; i++) {
            html += this._buildArraySlotHTML(mem.slots[i], mem.binaryBounds);
        }
        html += '</div></div>' + buildCallStackHTML(mem.callStackFrames, animType) + '</div>';
        this.viewportEl.innerHTML = html;
    };

    MemoryVisualizer.prototype._buildArraySlotHTML = function (slot, bounds) {
        var stateCls = slot.found ? 'state-found'
            : slot.discarded ? 'state-discarded'
            : slot.vacated ? 'state-vacated'
            : slot.dimmed ? 'state-dimmed'
            : ('state-' + (slot.state || 'idle'));

        var ptrPills = '';
        if (bounds) {
            if (bounds.left === slot.index) ptrPills += '<span class="bs-ptr bs-left">L</span>';
            if (bounds.mid === slot.index) ptrPills += '<span class="bs-ptr bs-mid">M</span>';
            if (bounds.right === slot.index) ptrPills += '<span class="bs-ptr bs-right">R</span>';
        }
        var ptrRow = bounds ? ('<div class="bs-ptr-row">' + ptrPills + '</div>') : '';

        var innerHtml = '';
        if (slot.vacated) {
            innerHtml = '<span class="mem-vacated-lbl">vacated</span>';
        } else if (slot.value === null || slot.value === undefined) {
            innerHtml = '<span class="mem-null">null</span>';
        } else {
            var sprName = CQ.Sprites.getSpriteNameForLabel(slot.value);
            innerHtml = '<img class="mem-pixel-icon" src="' + CQ.Sprites.getDataUrl(sprName) + '" alt="" />' +
                formatMemValue(slot.value);
        }

        return '<div class="mem-slot ' + stateCls + '" data-slot-idx="' + slot.index + '">' +
            ptrRow +
            '<div class="mem-slot-top">' +
                '<span class="mem-idx">[' + slot.index + ']</span>' +
                '<span class="mem-addr">' + escapeHtml(slot.addr) + '</span>' +
            '</div>' +
            '<div class="mem-slot-body">' + innerHtml + '</div>' +
        '</div>';
    };

    MemoryVisualizer.prototype._ensureArrayStage = function (mem, animType) {
        var stage = this.viewportEl.querySelector('#mem-array-stage');
        var existingCount = stage ? stage.querySelectorAll('.mem-slot').length : 0;
        var hasStack = !!(mem.callStackFrames && mem.callStackFrames.length > 0);
        var domHasStack = !!this.viewportEl.querySelector('#call-stack-panel');

        if (!stage || existingCount !== mem.slots.length || hasStack !== domHasStack) {
            this._renderArrayDOM(mem, animType);
            stage = this.viewportEl.querySelector('#mem-array-stage');
        } else if (hasStack) {
            var oldCs = this.viewportEl.querySelector('#call-stack-panel');
            if (oldCs) {
                var tmp = document.createElement('div');
                tmp.innerHTML = buildCallStackHTML(mem.callStackFrames, animType);
                oldCs.parentNode.replaceChild(tmp.firstChild, oldCs);
            }
        }
        if (this.chipEl) this.chipEl.textContent = mem.label || 'Contiguous Array';
        if (this.sizeEl) this.sizeEl.textContent = 'Size ' + mem.size + ' / ' + mem.capacity;
        return stage;
    };

    MemoryVisualizer.prototype._syncArraySlots = function (mem, skipIdx) {
        var row = this.viewportEl.querySelector('#mem-array-row');
        if (!row) return;
        for (var i = 0; i < mem.slots.length; i++) {
            if (i === skipIdx) continue;
            var slotEl = row.querySelector('[data-slot-idx="' + i + '"]');
            if (slotEl) {
                var tmp = document.createElement('div');
                tmp.innerHTML = this._buildArraySlotHTML(mem.slots[i], mem.binaryBounds);
                row.replaceChild(tmp.firstChild, slotEl);
            }
        }
    };

    MemoryVisualizer.prototype._glideScannerTo = function (stage, idx, badgeText, durationMs, token) {
        var scanner = stage.querySelector('#array-scanner');
        var badge = stage.querySelector('#scanner-badge');
        var slotEl = stage.querySelector('[data-slot-idx="' + idx + '"]');
        if (!scanner || !slotEl) return Promise.resolve();

        var stRect = stage.getBoundingClientRect();
        var slRect = slotEl.getBoundingClientRect();
        var targetX = slRect.left - stRect.left - 3;
        var targetY = slRect.top - stRect.top - 3;
        var targetW = slRect.width + 6;
        var targetH = slRect.height + 6;

        if (badge && badgeText) {
            badge.textContent = badgeText;
            badge.classList.remove('hidden');
        }

        var fromX = this._scannerIndex !== null ? (parseFloat(scanner.dataset.x) || targetX) : targetX;
        var fromY = this._scannerIndex !== null ? (parseFloat(scanner.dataset.y) || targetY) : targetY;
        scanner.classList.remove('hidden');
        scanner.style.width = targetW + 'px';
        scanner.style.height = targetH + 'px';
        this._scannerIndex = idx;

        return this._tween(durationMs, token, function (t) {
            var e = easeOutCubic(t);
            var cx = lerp(fromX, targetX, e);
            var cy = lerp(fromY, targetY, e);
            scanner.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0)';
            scanner.dataset.x = String(cx);
            scanner.dataset.y = String(cy);
        });
    };

    MemoryVisualizer.prototype._animateArrayFrame = function (mem, tw, durationMs, token) {
        var self = this;
        var stage = this._ensureArrayStage(mem, tw.type);

        // 1. O(1) Index Read / Linear Scan: Slide glowing scanner bracket onto slot [i] & pulse
        if (tw.type === 'array_read') {
            this._syncArraySlots(mem, -1);
            return this._glideScannerTo(stage, tw.index, tw.opsPop || 'O(1) Read', Math.round(durationMs * 0.72), token)
                .then(function () {
                    var el = stage.querySelector('[data-slot-idx="' + tw.index + '"]');
                    if (el) el.classList.add(tw.opsPop === 'Ops +1' ? 'pulse-shift' : 'pulse-read');
                    return self._wait(Math.round(durationMs * 0.28), token);
                });
        }

        // 1B. Binary Search Mid Jump (L / M / R): Smoothly glide scanner onto mid slot & pulse!
        if (tw.type === 'bs_mid') {
            this._syncArraySlots(mem, -1);
            return this._glideScannerTo(stage, tw.mid, 'M = [' + tw.mid + ']', Math.round(durationMs * 0.72), token)
                .then(function () {
                    var el = stage.querySelector('[data-slot-idx="' + tw.mid + '"]');
                    if (el) el.classList.add('pulse-shift');
                    return self._wait(Math.round(durationMs * 0.28), token);
                });
        }

        // 1C. Binary Search Narrowing: Fade/grey out discarded half cleanly!
        if (tw.type === 'bs_narrow' || tw.type === 'call_push' || tw.type === 'call_pop') {
            this._syncArraySlots(mem, -1);
            return this._wait(Math.round(durationMs * 0.65), token);
        }

        // 1D. Array Comparison / Found Target!
        if (tw.type === 'array_compare' || tw.type === 'search_found') {
            this._syncArraySlots(mem, -1);
            var targetIdx = typeof tw.index === 'number' ? tw.index : mem.foundIndex;
            if (typeof targetIdx === 'number' && targetIdx >= 0) {
                var badge = (tw.type === 'search_found' || tw.matched) ? '★ FOUND!' : '≠ Skip';
                return this._glideScannerTo(stage, targetIdx, badge, Math.round(durationMs * 0.55), token)
                    .then(function () {
                        var el = stage.querySelector('[data-slot-idx="' + targetIdx + '"]');
                        if (el) el.classList.add((tw.type === 'search_found' || tw.matched) ? 'pulse-insert' : 'pulse-shift');
                        return self._wait(Math.round(durationMs * 0.4), token);
                    });
            }
            return this._wait(Math.round(durationMs * 0.45), token);
        }

        // 2. Lift-and-Slide Shift: Clone card, vacate [from], lift up, glide horizontally, drop into [to]!
        if (tw.type === 'array_shift') {
            var fromEl = stage.querySelector('[data-slot-idx="' + tw.fromIndex + '"]');
            var toEl = stage.querySelector('[data-slot-idx="' + tw.toIndex + '"]');
            if (!fromEl || !toEl) {
                this._renderArrayDOM(mem);
                return Promise.resolve();
            }

            var stRect = stage.getBoundingClientRect();
            var fRect = fromEl.getBoundingClientRect();
            var tRect = toEl.getBoundingClientRect();
            var startX = fRect.left - stRect.left;
            var startY = fRect.top - stRect.top;
            var endX = tRect.left - stRect.left;
            var endY = tRect.top - stRect.top;

            // Create floating lifted clone carrying the shifting item
            var clone = document.createElement('div');
            clone.className = 'mem-slot-clone';
            var sprName = CQ.Sprites.getSpriteNameForLabel(tw.value);
            clone.innerHTML =
                '<div class="mem-slot-top"><span class="mem-idx">SHIFT</span><span class="mem-addr">' + escapeHtml(mem.slots[tw.toIndex].addr) + '</span></div>' +
                '<div class="mem-slot-body">' +
                    (sprName ? '<img class="mem-pixel-icon" src="' + CQ.Sprites.getDataUrl(sprName) + '" alt="" />' : '') +
                    '<span class="mem-val">"' + escapeHtml(tw.value) + '"</span>' +
                '</div>';
            clone.style.width = fRect.width + 'px';
            clone.style.height = fRect.height + 'px';
            clone.style.transform = 'translate3d(' + startX + 'px,' + startY + 'px,0)';
            stage.appendChild(this._trackTemp(clone));

            // Immediately show vacated dashed ghost in [from] while keeping [to] in pre-drop state
            this._syncArraySlots(mem, tw.toIndex);
            this._glideScannerTo(stage, tw.toIndex, 'O(N) Shift', Math.round(durationMs * 0.65), token);

            return this._tween(durationMs, token, function (t) {
                var cx, cy, sc;
                if (t < 0.25) {
                    // Lift up
                    var lt = easeOutCubic(t / 0.25);
                    cx = startX;
                    cy = startY - 16 * lt;
                    sc = 1 + 0.05 * lt;
                } else if (t < 0.75) {
                    // Glide smoothly across gap
                    var gt = easeInOutCubic((t - 0.25) / 0.5);
                    cx = lerp(startX, endX, gt);
                    cy = lerp(startY, endY, gt) - 16;
                    sc = 1.05;
                } else {
                    // Drop cleanly into slot [to]
                    var dt = easeOutCubic((t - 0.75) / 0.25);
                    cx = endX;
                    cy = endY - 16 * (1 - dt);
                    sc = 1.05 - 0.05 * dt;
                }
                clone.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0) scale(' + sc + ')';
            }).then(function () {
                self._removeTemp(clone);
                self._syncArraySlots(mem, -1);
                var landed = stage.querySelector('[data-slot-idx="' + tw.toIndex + '"]');
                if (landed) landed.classList.add('pulse-shift');
            });
        }

        // 3. Spring-Drop Insertion into vacated slot [index]!
        if (tw.type === 'array_insert') {
            this._syncArraySlots(mem, tw.index);
            var targetEl = stage.querySelector('[data-slot-idx="' + tw.index + '"]');
            if (!targetEl) {
                this._renderArrayDOM(mem);
                return Promise.resolve();
            }

            var stR = stage.getBoundingClientRect();
            var tR = targetEl.getBoundingClientRect();
            var tx = tR.left - stR.left;
            var ty = tR.top - stR.top;

            var dropClone = document.createElement('div');
            dropClone.className = 'mem-slot-clone clone-insert';
            var iSpr = CQ.Sprites.getSpriteNameForLabel(tw.value);
            dropClone.innerHTML =
                '<div class="mem-slot-top"><span class="mem-idx">[' + tw.index + ']</span><span class="mem-addr">' + escapeHtml(mem.slots[tw.index].addr) + '</span></div>' +
                '<div class="mem-slot-body">' +
                    (iSpr ? '<img class="mem-pixel-icon" src="' + CQ.Sprites.getDataUrl(iSpr) + '" alt="" />' : '') +
                    '<span class="mem-val">"' + escapeHtml(tw.value) + '"</span>' +
                '</div>';
            dropClone.style.width = tR.width + 'px';
            dropClone.style.height = tR.height + 'px';
            stage.appendChild(this._trackTemp(dropClone));

            this._glideScannerTo(stage, tw.index, 'Insert!', Math.round(durationMs * 0.5), token);

            return this._tween(durationMs, token, function (t) {
                var bt = easeOutBack(t);
                var cy = lerp(ty - 46, ty, bt);
                var op = Math.min(1, t * 2.5);
                dropClone.style.opacity = String(op);
                dropClone.style.transform = 'translate3d(' + tx + 'px,' + cy + 'px,0)';
            }).then(function () {
                self._removeTemp(dropClone);
                self._syncArraySlots(mem, -1);
                var insertedEl = stage.querySelector('[data-slot-idx="' + tw.index + '"]');
                if (insertedEl) insertedEl.classList.add('pulse-insert');
            });
        }

        // Default array sync
        this._syncArraySlots(mem, -1);
        return this._wait(Math.round(durationMs * 0.35), token);
    };

    /* ======================================================================
       B. LINKED LISTS: OVERLAY SVG ARROWS, GLIDING CURSOR & rAF ALIGNMENT
       ====================================================================== */
    var NODE_W = 134;
    var NODE_H = 54;
    var CHAIN_Y = 34;
    var FLOAT_Y = 112;
    var GAP_X = 48;

    MemoryVisualizer.prototype._computeLinkedLayout = function (mem) {
        var layout = {}; // addr -> { x, y, node, isFloating }
        var chain = mem.nodes || [];
        var detached = mem.detachedNodes || [];

        // Main horizontal row contains non-floating chain nodes
        var inlineNodes = chain.filter(function (n) { return !n.floating; });
        var floatingChainNodes = chain.filter(function (n) { return n.floating; });

        var startX = 24;
        for (var i = 0; i < inlineNodes.length; i++) {
            var n = inlineNodes[i];
            layout[n.addr] = {
                x: startX + i * (NODE_W + GAP_X),
                y: CHAIN_Y,
                node: n,
                isFloating: false
            };
        }

        // Position floating nodes (either newly wired floating splice OR detached newNode) neatly BELOW their anchor!
        var allFloating = floatingChainNodes.concat(detached);
        for (var f = 0; f < allFloating.length; f++) {
            var fn = allFloating[f];
            var anchorPos = fn.anchorAddr && layout[fn.anchorAddr] ? layout[fn.anchorAddr] : null;
            var fx;
            if (anchorPos) {
                fx = anchorPos.x + Math.round((NODE_W + GAP_X) * 0.5);
            } else {
                fx = startX + inlineNodes.length * (NODE_W + GAP_X) * 0.5 + f * (NODE_W + 24);
            }
            layout[fn.addr] = {
                x: Math.max(24, fx),
                y: FLOAT_Y,
                node: fn,
                isFloating: true
            };
        }

        var maxX = 240;
        var maxY = 128;
        Object.keys(layout).forEach(function (a) {
            var p = layout[a];
            if (p.x + NODE_W + 84 > maxX) maxX = p.x + NODE_W + 84;
            if (p.y + NODE_H + 22 > maxY) maxY = p.y + NODE_H + 22;
        });

        return { positions: layout, width: maxX, height: maxY };
    };

    MemoryVisualizer.prototype._buildLinkedNodeInner = function (node) {
        var sprName = CQ.Sprites.getSpriteNameForLabel(node.value);
        var iconHtml = sprName ? '<img class="mem-pixel-icon-sm" src="' + CQ.Sprites.getDataUrl(sprName) + '" alt="" />' : '';
        var nextDisplay = node.nextAddr
            ? (this.showAddresses ? escapeHtml(node.nextAddr) : 'Next')
            : '<span class="mem-null">null</span>';

        // Non-cursor static badges (Head, Tail, newNode — `current` is rendered as a smooth gliding floating pill!)
        var staticBadges = (node.badges || []).filter(function (b) {
            var low = b.toLowerCase();
            return low !== 'current' && low !== 'cur' && low !== 'curr';
        });
        var badgesHtml = staticBadges.map(function (b) {
            return '<span class="' + badgeClass(b) + '">' + escapeHtml(b) + '</span>';
        }).join('');

        var valDisplay = typeof node.value === 'number' ? escapeHtml(String(node.value)) : ('"' + escapeHtml(node.value) + '"');
        var cardExtra = (node.found ? ' hl-found' : '') + (node.discarded ? ' is-discarded' : '') + (node.dimmed ? ' is-dimmed' : '');

        return '<div class="ll-node-badges">' + badgesHtml + '</div>' +
            '<div class="mem-node-card' + (node.highlight ? ' hl-' + node.highlight : '') + cardExtra + '">' +
                '<div class="mem-node-header">' +
                    '<span class="mem-node-type">' + escapeHtml(node.className || 'Node') + '</span>' +
                    '<span class="mem-addr">' + escapeHtml(node.addr) + '</span>' +
                '</div>' +
                '<div class="mem-node-split">' +
                    '<div class="mem-node-data">' + iconHtml + '<span>' + valDisplay + '</span></div>' +
                    '<div class="mem-node-next"><span>' + nextDisplay + '</span></div>' +
                '</div>' +
            '</div>';
    };

    MemoryVisualizer.prototype._createSvgArrowDefs = function (svg) {
        var defs = document.createElementNS(SVG_NS, 'defs');
        var colors = [
            { id: 'arrow-cyan', fill: '#38bdf8' },
            { id: 'arrow-green', fill: '#22c55e' },
            { id: 'arrow-amber', fill: '#f59e0b' },
            { id: 'arrow-red', fill: '#ef4444' }
        ];
        colors.forEach(function (c) {
            var marker = document.createElementNS(SVG_NS, 'marker');
            marker.setAttribute('id', c.id);
            marker.setAttribute('viewBox', '0 0 10 10');
            marker.setAttribute('refX', '8');
            marker.setAttribute('refY', '5');
            marker.setAttribute('markerWidth', '7');
            marker.setAttribute('markerHeight', '7');
            marker.setAttribute('orient', 'auto-start-reverse');
            var p = document.createElementNS(SVG_NS, 'path');
            p.setAttribute('d', 'M 0 1.5 L 9 5 L 0 8.5 z');
            p.setAttribute('fill', c.fill);
            marker.appendChild(p);
            defs.appendChild(marker);
        });
        svg.appendChild(defs);
    };

    MemoryVisualizer.prototype._computeCubicPathD = function (srcPos, dstPos) {
        var x1 = srcPos.x + NODE_W - 2;
        var y1 = srcPos.y + 34;
        var x2 = dstPos.x - 4;
        var y2 = dstPos.y + 34;

        // Backward or loop-back cycle arc
        if (x2 <= x1 + 10 && Math.abs(y2 - y1) < 25) {
            var midX = (x1 + x2) / 2;
            var arcY = Math.min(y1, y2) - 48;
            return 'M ' + x1 + ' ' + y1 + ' C ' + (x1 + 36) + ' ' + arcY + ', ' + (x2 - 36) + ' ' + arcY + ', ' + x2 + ' ' + y2;
        }

        // Smooth S-curve cubic bezier for both horizontal & vertical splice connections!
        var dx = Math.max(32, Math.abs(x2 - x1) * 0.48);
        var cx1 = x1 + dx;
        var cy1 = y1;
        var cx2 = x2 - dx;
        var cy2 = y2;
        return 'M ' + x1 + ' ' + y1 + ' C ' + cx1 + ' ' + cy1 + ', ' + cx2 + ' ' + cy2 + ', ' + x2 + ' ' + y2;
    };

    MemoryVisualizer.prototype._redrawLinkedSvg = function (svg, positions, options) {
        options = options || {};
        while (svg.firstChild) svg.removeChild(svg.firstChild);
        this._createSvgArrowDefs(svg);

        var pathMap = {}; // "fromAddr->toAddr" -> SVGPathElement
        var addrs = Object.keys(positions);

        for (var i = 0; i < addrs.length; i++) {
            var a = addrs[i];
            var entry = positions[a];
            var node = entry.node;
            var targetAddr = node.nextAddr;

            if (targetAddr && positions[targetAddr]) {
                var key = a + '->' + targetAddr;
                var isHighlightNew = options.highlightEdge === key;
                var isCycle = options.cycleFrom === a && options.cycleTo === targetAddr;
                var stroke = isCycle ? '#ef4444' : (isHighlightNew ? '#22c55e' : '#38bdf8');
                var marker = isCycle ? 'url(#arrow-red)' : (isHighlightNew ? 'url(#arrow-green)' : 'url(#arrow-cyan)');

                var path = document.createElementNS(SVG_NS, 'path');
                path.setAttribute('d', this._computeCubicPathD(entry, positions[targetAddr]));
                path.setAttribute('fill', 'none');
                path.setAttribute('stroke', stroke);
                path.setAttribute('stroke-width', isHighlightNew ? '2.8' : '2.2');
                path.setAttribute('marker-end', marker);
                path.setAttribute('data-edge', key);
                svg.appendChild(path);
                pathMap[key] = path;
            } else {
                // Draw crisp short arrow to "null" terminator pill
                var nx1 = entry.x + NODE_W - 2;
                var ny1 = entry.y + 34;
                var nx2 = nx1 + 22;
                var nPath = document.createElementNS(SVG_NS, 'path');
                nPath.setAttribute('d', 'M ' + nx1 + ' ' + ny1 + ' L ' + nx2 + ' ' + ny1);
                nPath.setAttribute('stroke', '#475569');
                nPath.setAttribute('stroke-width', '1.8');
                nPath.setAttribute('stroke-dasharray', '3 3');
                svg.appendChild(nPath);

                var txt = document.createElementNS(SVG_NS, 'text');
                txt.setAttribute('x', String(nx2 + 6));
                txt.setAttribute('y', String(ny1 + 4));
                txt.setAttribute('fill', '#f87171');
                txt.setAttribute('font-size', '10.5');
                txt.setAttribute('font-family', 'Consolas, monospace');
                txt.setAttribute('font-weight', '700');
                txt.textContent = 'null';
                svg.appendChild(txt);
            }
        }

        // Optional fading/retracting old edge during pointer splice!
        if (options.ghostEdge && positions[options.ghostEdge.from] && positions[options.ghostEdge.to]) {
            var gp = document.createElementNS(SVG_NS, 'path');
            gp.setAttribute('d', this._computeCubicPathD(positions[options.ghostEdge.from], positions[options.ghostEdge.to]));
            gp.setAttribute('fill', 'none');
            gp.setAttribute('stroke', '#f59e0b');
            gp.setAttribute('stroke-width', '2.2');
            gp.setAttribute('stroke-dasharray', '5 4');
            gp.setAttribute('marker-end', 'url(#arrow-amber)');
            gp.setAttribute('data-ghost-edge', '1');
            svg.appendChild(gp);
            pathMap.__ghost = gp;
        }

        return pathMap;
    };

    MemoryVisualizer.prototype._renderLinkedGraphDOM = function (mem, customPositions, svgOptions) {
        var count = mem.nodes ? mem.nodes.length : 0;
        if (this.chipEl) this.chipEl.textContent = 'Head → Next Chain';
        if (this.sizeEl) this.sizeEl.textContent = 'Nodes: ' + count + (mem.cycleDetected ? ' · CYCLE!' : '');

        if (count === 0 && (!mem.detachedNodes || mem.detachedNodes.length === 0)) {
            this.viewportEl.innerHTML =
                '<div class="mem-empty-chain">' +
                    '<span class="ptr-badge ptr-head">Head</span>' +
                    '<span class="mem-arrow">→</span>' +
                    '<span class="mem-null-term" style="margin-top:0">null</span>' +
                    '<span class="mem-empty-hint">Write your C# logic and press Run Main() or Step</span>' +
                '</div>';
            this._nodePosCache = {};
            this._cursorPos = null;
            return null;
        }

        var computed = this._computeLinkedLayout(mem);
        var positions = customPositions || computed.positions;

        var hasStack = !!(mem.callStackFrames && mem.callStackFrames.length > 0);
        var domHasStack = !!this.viewportEl.querySelector('#call-stack-panel');
        var stage = this.viewportEl.querySelector('#ll-stage');
        if (!stage || hasStack !== domHasStack) {
            this.viewportEl.innerHTML =
                '<div class="mem-flex-shell' + (hasStack ? ' has-call-stack' : '') + '">' +
                    '<div class="ll-scroll-host">' +
                        '<div class="ll-stage" id="ll-stage">' +
                            '<svg class="ll-svg-layer" id="ll-svg"></svg>' +
                            '<div class="ll-nodes-layer" id="ll-nodes"></div>' +
                            '<div class="ll-floating-cursor hidden" id="ll-cursor">current ↓</div>' +
                        '</div>' +
                    '</div>' +
                    buildCallStackHTML(mem.callStackFrames, svgOptions && svgOptions.animType) +
                '</div>';
            stage = this.viewportEl.querySelector('#ll-stage');
        } else if (hasStack) {
            var oldCs2 = this.viewportEl.querySelector('#call-stack-panel');
            if (oldCs2) {
                var tmp2 = document.createElement('div');
                tmp2.innerHTML = buildCallStackHTML(mem.callStackFrames, svgOptions && svgOptions.animType);
                oldCs2.parentNode.replaceChild(tmp2.firstChild, oldCs2);
            }
        }

        stage.style.width = computed.width + 'px';
        stage.style.height = computed.height + 'px';

        var svg = stage.querySelector('#ll-svg');
        svg.setAttribute('width', String(computed.width));
        svg.setAttribute('height', String(computed.height));

        var nodesLayer = stage.querySelector('#ll-nodes');
        nodesLayer.innerHTML = '';

        var addrs = Object.keys(positions);
        for (var i = 0; i < addrs.length; i++) {
            var a = addrs[i];
            var entry = positions[a];
            var el = document.createElement('div');
            el.className = 'll-node-abs' + (entry.isFloating ? ' is-floating' : '');
            el.setAttribute('data-addr', a);
            el.style.width = NODE_W + 'px';
            el.style.transform = 'translate3d(' + entry.x + 'px,' + entry.y + 'px,0)';
            el.innerHTML = this._buildLinkedNodeInner(entry.node);
            nodesLayer.appendChild(el);
            this._nodePosCache[a] = { x: entry.x, y: entry.y };
        }

        // Position gliding `current` cursor pill if present
        var cursorEl = stage.querySelector('#ll-cursor');
        if (mem.cursorAddr && positions[mem.cursorAddr]) {
            var cp = positions[mem.cursorAddr];
            var cx = cp.x + NODE_W / 2 - 36;
            var cy = cp.y - 22;
            cursorEl.classList.remove('hidden');
            cursorEl.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0)';
            this._cursorPos = { x: cx, y: cy };
        } else {
            cursorEl.classList.add('hidden');
        }

        var pathMap = this._redrawLinkedSvg(svg, positions, Object.assign({
            cycleFrom: mem.cycleFromAddr,
            cycleTo: mem.cycleToAddr
        }, svgOptions || {}));

        return { stage: stage, svg: svg, nodesLayer: nodesLayer, cursorEl: cursorEl, positions: positions, pathMap: pathMap };
    };

    MemoryVisualizer.prototype._spawnOpsPop = function (stage, x, y, text, colorCls) {
        var pop = document.createElement('div');
        pop.className = 'ops-pop ' + (colorCls || 'pop-amber');
        pop.textContent = text;
        pop.style.left = x + 'px';
        pop.style.top = y + 'px';
        stage.appendChild(this._trackTemp(pop));
        return pop;
    };

    MemoryVisualizer.prototype._animateLinkedFrame = function (mem, tw, durationMs, token) {
        var self = this;
        var prevPositions = Object.assign({}, this._nodePosCache);
        var prevCursor = this._cursorPos ? Object.assign({}, this._cursorPos) : null;

        // 1. Node Allocation: Spawn floating below chain with pop-in!
        if (tw.type === 'node_alloc') {
            var ctx = this._renderLinkedGraphDOM(mem);
            if (!ctx) return Promise.resolve();
            var newEl = ctx.nodesLayer.querySelector('[data-addr="' + tw.addr + '"]');
            var targetPos = ctx.positions[tw.addr];
            if (!newEl || !targetPos) return this._wait(durationMs * 0.4, token);

            return this._tween(durationMs, token, function (t) {
                var bt = easeOutBack(t);
                var cy = lerp(targetPos.y + 26, targetPos.y, bt);
                newEl.style.opacity = String(Math.min(1, t * 2.2));
                newEl.style.transform = 'translate3d(' + targetPos.x + 'px,' + cy + 'px,0) scale(' + lerp(0.84, 1, bt) + ')';
            });
        }

        // 2. Cursor Init / Traversal Hop: Glide glowing `current` badge along connecting SVG arrow + Amber Ops +1 pulse!
        if (tw.type === 'll_hop' || tw.type === 'll_cursor_init') {
            var hCtx = this._renderLinkedGraphDOM(mem);
            if (!hCtx) return Promise.resolve();
            var toPos = tw.toAddr ? hCtx.positions[tw.toAddr] : (tw.addr ? hCtx.positions[tw.addr] : null);
            if (!toPos) return this._wait(durationMs * 0.4, token);

            var destX = toPos.x + NODE_W / 2 - 36;
            var destY = toPos.y - 22;
            var startX = prevCursor ? prevCursor.x : (destX - 36);
            var startY = prevCursor ? prevCursor.y : (destY - 24);
            var edgePath = (tw.fromAddr && tw.toAddr) ? hCtx.pathMap[tw.fromAddr + '->' + tw.toAddr] : null;
            var pathLen = edgePath && edgePath.getTotalLength ? edgePath.getTotalLength() : 0;

            if (tw.type === 'll_hop') {
                var visitedEl = hCtx.nodesLayer.querySelector('[data-addr="' + tw.toAddr + '"]');
                if (visitedEl) visitedEl.classList.add('pulse-hop');
                var hopLbl = 'Ops +' + (tw.hops || 1);
                var pop = this._spawnOpsPop(hCtx.stage, toPos.x + NODE_W - 24, toPos.y - 16, hopLbl, 'pop-amber');
                this._wait(durationMs + 140, token).then(function () { self._removeTemp(pop); });
            }

            hCtx.cursorEl.classList.remove('hidden');
            return this._tween(durationMs, token, function (t) {
                var e = easeInOutCubic(t);
                var cx, cy;
                if (edgePath && pathLen > 0) {
                    var pt = edgePath.getPointAtLength(e * pathLen);
                    cx = pt.x - 36;
                    cy = pt.y - 44;
                } else {
                    cx = lerp(startX, destX, e);
                    cy = lerp(startY, destY, e);
                }
                hCtx.cursorEl.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0)';
                self._cursorPos = { x: cx, y: cy };
            }).then(function () {
                hCtx.cursorEl.style.transform = 'translate3d(' + destX + 'px,' + destY + 'px,0)';
                self._cursorPos = { x: destX, y: destY };
            });
        }

        // 3. Comparison Check: Pulse current node amber or emerald match!
        if (tw.type === 'll_compare') {
            var cCtx = this._renderLinkedGraphDOM(mem);
            if (!cCtx) return Promise.resolve();
            var cmpEl = tw.addr ? cCtx.nodesLayer.querySelector('[data-addr="' + tw.addr + '"]') : null;
            var cmpPos = tw.addr ? cCtx.positions[tw.addr] : null;
            if (cmpEl) cmpEl.classList.add(tw.matched ? 'pulse-match' : 'pulse-hop');
            if (cmpPos) {
                var badgePop = this._spawnOpsPop(
                    cCtx.stage, cmpPos.x + 12, cmpPos.y - 18,
                    tw.matched ? '✓ Match!' : '≠ Next',
                    tw.matched ? 'pop-green' : 'pop-amber'
                );
                return this._wait(durationMs * 0.85, token).then(function () { self._removeTemp(badgePop); });
            }
            return this._wait(durationMs * 0.5, token);
        }

        // 4. Pointer Rewire Step 1: Animate SVG arrow drawing itself via stroke-dashoffset!
        if (tw.type === 'll_rewire_draw') {
            var edgeKey = (tw.fromAddr && tw.toAddr) ? (tw.fromAddr + '->' + tw.toAddr) : null;
            var dCtx = this._renderLinkedGraphDOM(mem, null, { highlightEdge: edgeKey });
            if (!dCtx) return Promise.resolve();
            var newArrow = edgeKey ? dCtx.pathMap[edgeKey] : null;
            if (newArrow && newArrow.getTotalLength) {
                var len = newArrow.getTotalLength();
                newArrow.style.strokeDasharray = String(len);
                newArrow.style.strokeDashoffset = String(len);
                return this._tween(durationMs, token, function (t) {
                    newArrow.style.strokeDashoffset = String(len * (1 - easeInOutCubic(t)));
                }).then(function () {
                    newArrow.style.strokeDasharray = '';
                    newArrow.style.strokeDashoffset = '';
                });
            }
            return this._wait(durationMs * 0.5, token);
        }

        // 5. Pointer Rewire Step 2: Retract/fade old current.Next arrow & draw new arrow down to newNode!
        if (tw.type === 'll_rewire_splice') {
            var spliceKey = tw.fromAddr + '->' + tw.toAddr;
            var sCtx = this._renderLinkedGraphDOM(mem, null, {
                highlightEdge: spliceKey,
                ghostEdge: tw.oldTargetAddr ? { from: tw.fromAddr, to: tw.oldTargetAddr } : null
            });
            if (!sCtx) return Promise.resolve();
            var bentArrow = sCtx.pathMap[spliceKey];
            var ghostArrow = sCtx.pathMap.__ghost;
            var bLen = bentArrow && bentArrow.getTotalLength ? bentArrow.getTotalLength() : 0;
            if (bentArrow && bLen > 0) {
                bentArrow.style.strokeDasharray = String(bLen);
                bentArrow.style.strokeDashoffset = String(bLen);
            }

            return this._tween(durationMs, token, function (t) {
                var e = easeInOutCubic(t);
                if (ghostArrow) {
                    ghostArrow.style.opacity = String(Math.max(0, 1 - e * 1.6));
                }
                if (bentArrow && bLen > 0) {
                    bentArrow.style.strokeDashoffset = String(bLen * (1 - e));
                }
            }).then(function () {
                if (ghostArrow && ghostArrow.parentNode) ghostArrow.parentNode.removeChild(ghostArrow);
                if (bentArrow) {
                    bentArrow.style.strokeDasharray = '';
                    bentArrow.style.strokeDashoffset = '';
                }
            });
        }

        // 6. Post-Splice Alignment: Slide newNode upward into horizontal alignment & shift successors smoothly
        //    while recalculating ALL SVG cubic-bezier arrow endpoints via requestAnimationFrame every frame!
        if (tw.type === 'll_align') {
            var targetLayout = this._computeLinkedLayout(mem);
            var endPositions = targetLayout.positions;
            var startPositions = {};
            Object.keys(endPositions).forEach(function (a) {
                var p = prevPositions[a] || endPositions[a];
                startPositions[a] = { x: p.x, y: p.y, node: endPositions[a].node, isFloating: false };
            });

            var aCtx = this._renderLinkedGraphDOM(mem, startPositions);
            if (!aCtx) return Promise.resolve();

            return this._tween(durationMs, token, function (t) {
                var e = easeInOutCubic(t);
                var interp = {};
                Object.keys(endPositions).forEach(function (a) {
                    var sx = startPositions[a].x;
                    var sy = startPositions[a].y;
                    var ex = endPositions[a].x;
                    var ey = endPositions[a].y;
                    var cx = lerp(sx, ex, e);
                    var cy = lerp(sy, ey, e);
                    interp[a] = { x: cx, y: cy, node: endPositions[a].node, isFloating: false };

                    var el = aCtx.nodesLayer.querySelector('[data-addr="' + a + '"]');
                    if (el) el.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0)';
                    self._nodePosCache[a] = { x: cx, y: cy };
                });

                // Dynamically recalculate every SVG cubic-bezier arrow endpoint at 60fps!
                self._redrawLinkedSvg(aCtx.svg, interp, {
                    cycleFrom: mem.cycleFromAddr,
                    cycleTo: mem.cycleToAddr
                });

                if (mem.cursorAddr && interp[mem.cursorAddr]) {
                    var cp = interp[mem.cursorAddr];
                    var cx2 = cp.x + NODE_W / 2 - 36;
                    var cy2 = cp.y - 22;
                    aCtx.cursorEl.style.transform = 'translate3d(' + cx2 + 'px,' + cy2 + 'px,0)';
                    self._cursorPos = { x: cx2, y: cy2 };
                }
            });
        }

        // Default linked render
        this._renderLinkedGraphDOM(mem);
        return this._wait(Math.round(durationMs * 0.35), token);
    };

    /* ======================================================================
       C. STACKS (LIFO): SLIDE IN FROM TOP, COMPRESS, LIFT-OUT POP & GLIDING TOP
       ====================================================================== */
    MemoryVisualizer.prototype._renderStackDOM = function (mem) {
        var count = mem.nodes ? mem.nodes.length : 0;
        if (this.chipEl) this.chipEl.textContent = 'LIFO Linked Stack';
        if (this.sizeEl) this.sizeEl.textContent = 'Depth: ' + count;

        if (count === 0) {
            this.viewportEl.innerHTML =
                '<div class="mem-empty-chain">' +
                    '<span class="ptr-badge ptr-top">top</span>' +
                    '<span class="mem-arrow">→</span>' +
                    '<span class="mem-null-term" style="margin-top:0">null</span>' +
                    (mem.poppedNode ? '<span class="mem-detached-pill">Popped: "' + escapeHtml(mem.poppedNode.value) + '"</span>' : '') +
                '</div>';
            return;
        }

        var html = '<div class="sq-stage stack-stage" id="stack-stage">';
        html += '<div class="sq-lane" id="stack-lane">';
        for (var i = 0; i < count; i++) {
            var n = mem.nodes[i];
            var spr = CQ.Sprites.getSpriteNameForLabel(n.value);
            html += '<div class="sq-card-wrap" data-addr="' + escapeHtml(n.addr) + '">' +
                '<div class="sq-badges">' + (i === 0 ? '<span class="ptr-badge ptr-top">TOP ↓</span>' : '') + '</div>' +
                '<div class="mem-node-card' + (i === 0 ? ' hl-rewire' : '') + '">' +
                    '<div class="mem-node-header"><span class="mem-node-type">' + escapeHtml(n.className || 'ActionNode') + '</span><span class="mem-addr">' + escapeHtml(n.addr) + '</span></div>' +
                    '<div class="mem-node-split">' +
                        '<div class="mem-node-data">' + (spr ? '<img class="mem-pixel-icon-sm" src="' + CQ.Sprites.getDataUrl(spr) + '" alt="" />' : '') + '<span>"' + escapeHtml(n.value) + '"</span></div>' +
                        '<div class="mem-node-next"><span>' + (n.nextAddr ? (this.showAddresses ? escapeHtml(n.nextAddr) : 'Next →') : '<span class="mem-null">null</span>') + '</span></div>' +
                    '</div>' +
                '</div>' +
            '</div>';
            if (i < count - 1) html += '<div class="sq-arrow">→</div>';
        }
        html += '<div class="sq-arrow">→</div><div class="mem-null-term" style="margin-top:16px">null</div>';
        html += '</div>';
        if (mem.poppedNode) {
            html += '<div class="sq-footer-pill">Popped O(1): <strong>"' + escapeHtml(mem.poppedNode.value) + '"</strong></div>';
        }
        html += '</div>';
        this.viewportEl.innerHTML = html;
    };

    MemoryVisualizer.prototype._animateStackFrame = function (mem, tw, durationMs, token) {
        var self = this;

        if (tw.type === 'stack_push') {
            this._renderStackDOM(mem);
            var lane = this.viewportEl.querySelector('#stack-lane');
            var newCard = lane ? lane.querySelector('[data-addr="' + tw.addr + '"]') : null;
            if (!newCard) return this._wait(durationMs * 0.4, token);

            // Existing cards compress slightly rightward/downward while new card drops in from top!
            var others = Array.prototype.slice.call(lane.querySelectorAll('.sq-card-wrap')).slice(1);
            return this._tween(durationMs, token, function (t) {
                var bt = easeOutBack(t);
                newCard.style.opacity = String(Math.min(1, t * 2.2));
                newCard.style.transform = 'translate3d(0,' + lerp(-34, 0, bt) + 'px,0) scale(' + lerp(0.9, 1, bt) + ')';
                var bump = Math.sin(t * Math.PI) * 5;
                others.forEach(function (el) { el.style.transform = 'translate3d(' + bump + 'px,' + (bump * 0.6) + 'px,0)'; });
            }).then(function () {
                newCard.style.transform = '';
                newCard.style.opacity = '';
                others.forEach(function (el) { el.style.transform = ''; });
            });
        }

        if (tw.type === 'stack_pop') {
            var oldLane = this.viewportEl.querySelector('#stack-lane');
            var oldTop = oldLane ? oldLane.querySelector('[data-addr="' + tw.poppedAddr + '"]') : null;
            if (oldTop) {
                return this._tween(Math.round(durationMs * 0.72), token, function (t) {
                    var e = easeInOutCubic(t);
                    oldTop.style.transform = 'translate3d(0,' + lerp(0, -40, e) + 'px,0) scale(' + lerp(1, 0.92, e) + ')';
                    oldTop.style.opacity = String(1 - e);
                }).then(function () {
                    self._renderStackDOM(mem);
                    return self._wait(Math.round(durationMs * 0.25), token);
                });
            }
            this._renderStackDOM(mem);
            return this._wait(durationMs * 0.4, token);
        }

        this._renderStackDOM(mem);
        return this._wait(Math.round(durationMs * 0.35), token);
    };

    /* ======================================================================
       D. QUEUES (FIFO): SLIDE IN AT TAIL, SLIDE OUT AT HEAD + SHIFT FORWARD
       ====================================================================== */
    MemoryVisualizer.prototype._renderQueueDOM = function (mem) {
        var count = mem.nodes ? mem.nodes.length : 0;
        if (this.chipEl) this.chipEl.textContent = 'FIFO Linked Queue';
        if (this.sizeEl) this.sizeEl.textContent = 'Queued: ' + count;

        if (count === 0) {
            this.viewportEl.innerHTML =
                '<div class="mem-empty-chain">' +
                    '<span class="ptr-badge ptr-head">head</span>' +
                    '<span class="ptr-badge ptr-tail">tail</span>' +
                    '<span class="mem-arrow">→</span>' +
                    '<span class="mem-null-term" style="margin-top:0">null</span>' +
                '</div>';
            return;
        }

        var html = '<div class="sq-stage queue-stage" id="queue-stage">';
        html += '<div class="sq-lane" id="queue-lane">';
        for (var i = 0; i < count; i++) {
            var n = mem.nodes[i];
            var spr = CQ.Sprites.getSpriteNameForLabel(n.value);
            var badges = '';
            if (i === 0) badges += '<span class="ptr-badge ptr-head">HEAD</span>';
            if (i === count - 1) badges += '<span class="ptr-badge ptr-tail">TAIL</span>';

            html += '<div class="sq-card-wrap" data-addr="' + escapeHtml(n.addr) + '">' +
                '<div class="sq-badges">' + badges + '</div>' +
                '<div class="mem-node-card' + (i === 0 ? ' hl-rewire' : '') + '">' +
                    '<div class="mem-node-header"><span class="mem-node-type">' + escapeHtml(n.className || 'TurnNode') + '</span><span class="mem-addr">' + escapeHtml(n.addr) + '</span></div>' +
                    '<div class="mem-node-split">' +
                        '<div class="mem-node-data">' + (spr ? '<img class="mem-pixel-icon-sm" src="' + CQ.Sprites.getDataUrl(spr) + '" alt="" />' : '') + '<span>"' + escapeHtml(n.value) + '"</span></div>' +
                        '<div class="mem-node-next"><span>' + (n.nextAddr ? (this.showAddresses ? escapeHtml(n.nextAddr) : 'Next →') : '<span class="mem-null">null</span>') + '</span></div>' +
                    '</div>' +
                '</div>' +
            '</div>';
            if (i < count - 1) html += '<div class="sq-arrow">→</div>';
        }
        html += '<div class="sq-arrow">→</div><div class="mem-null-term" style="margin-top:16px">null</div>';
        html += '</div>';
        if (mem.dequeuedNode) {
            html += '<div class="sq-footer-pill">Dequeued O(1): <strong>"' + escapeHtml(mem.dequeuedNode.value) + '"</strong> → Arena!</div>';
        }
        html += '</div>';
        this.viewportEl.innerHTML = html;
    };

    MemoryVisualizer.prototype._animateQueueFrame = function (mem, tw, durationMs, token) {
        var self = this;

        if (tw.type === 'queue_enqueue') {
            this._renderQueueDOM(mem);
            var lane = this.viewportEl.querySelector('#queue-lane');
            var added = lane ? lane.querySelector('[data-addr="' + tw.addr + '"]') : null;
            if (!added) return this._wait(durationMs * 0.4, token);

            return this._tween(durationMs, token, function (t) {
                var bt = easeOutBack(t);
                added.style.opacity = String(Math.min(1, t * 2.2));
                added.style.transform = 'translate3d(' + lerp(48, 0, bt) + 'px,0,0)';
            }).then(function () {
                added.style.transform = '';
                added.style.opacity = '';
            });
        }

        if (tw.type === 'queue_dequeue') {
            var oldLane = this.viewportEl.querySelector('#queue-lane');
            var frontCard = oldLane ? oldLane.querySelector('[data-addr="' + tw.dequeuedAddr + '"]') : null;
            if (frontCard) {
                // Phase 1: Slide front unit card smoothly left toward the dungeon arena!
                return this._tween(Math.round(durationMs * 0.6), token, function (t) {
                    var e = easeInOutCubic(t);
                    frontCard.style.transform = 'translate3d(' + lerp(0, -76, e) + 'px,0,0) scale(' + lerp(1, 0.92, e) + ')';
                    frontCard.style.opacity = String(1 - e);
                }).then(function () {
                    // Phase 2: Re-render & glide remaining queue cards smoothly forward!
                    self._renderQueueDOM(mem);
                    var newLane = self.viewportEl.querySelector('#queue-lane');
                    var rem = newLane ? Array.prototype.slice.call(newLane.querySelectorAll('.sq-card-wrap')) : [];
                    return self._tween(Math.round(durationMs * 0.4), token, function (t) {
                        var e = easeOutCubic(t);
                        var dx = lerp(38, 0, e);
                        rem.forEach(function (el) { el.style.transform = 'translate3d(' + dx + 'px,0,0)'; });
                    }).then(function () {
                        rem.forEach(function (el) { el.style.transform = ''; });
                    });
                });
            }
            this._renderQueueDOM(mem);
            return this._wait(durationMs * 0.4, token);
        }

        this._renderQueueDOM(mem);
        return this._wait(Math.round(durationMs * 0.35), token);
    };

    CQ.MemoryVisualizer = MemoryVisualizer;
})(window.CodeQuest);
