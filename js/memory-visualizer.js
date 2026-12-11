/* ==========================================================================
   CodeQuest: C# Data Structures Edition
   Synchronized Memory Visualizer (Contiguous Arrays & Linked Heap Nodes)
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function badgeClass(label) {
        var low = label.toLowerCase();
        if (low === 'head') return 'ptr-badge ptr-head';
        if (low === 'tail') return 'ptr-badge ptr-tail';
        if (low === 'top') return 'ptr-badge ptr-top';
        if (low === 'current') return 'ptr-badge ptr-current';
        if (low === 'newnode') return 'ptr-badge ptr-new';
        return 'ptr-badge ptr-var';
    }

    function MemoryVisualizer(viewportEl, layoutEl, sizeEl, varsEl) {
        this.viewportEl = viewportEl;
        this.layoutEl = layoutEl;
        this.sizeEl = sizeEl;
        this.varsEl = varsEl;
    }

    MemoryVisualizer.prototype.render = function (memState, moduleDef) {
        if (!memState) return;

        if (this.layoutEl && moduleDef) {
            this.layoutEl.textContent = moduleDef.memoryLayoutLabel;
        }

        // Render active local variables summary
        if (this.varsEl) {
            var vars = memState.activeVars || {};
            var keys = Object.keys(vars);
            if (keys.length === 0) {
                this.varsEl.textContent = 'Locals: (idle)';
            } else {
                var pairs = keys.slice(0, 4).map(function (k) {
                    return k + '=' + vars[k];
                });
                this.varsEl.textContent = 'Locals: ' + pairs.join(' · ');
            }
        }

        if (memState.kind === 'array') {
            this._renderArray(memState);
        } else {
            this._renderLinked(memState);
        }
    };

    MemoryVisualizer.prototype._renderArray = function (mem) {
        if (this.sizeEl) {
            this.sizeEl.textContent = 'Capacity: ' + mem.capacity + ' | Size: ' + mem.size;
        }

        var html = '<div class="mem-array-wrap">';

        if (mem.shiftArrow) {
            html += '<div class="mem-shift-banner">' +
                '<span class="shift-icon">⇄</span> ' +
                'Shifting <strong>Items[' + mem.shiftArrow.from + ']</strong> → <strong>Items[' + mem.shiftArrow.to + ']</strong> ' +
                '("' + escapeHtml(mem.shiftArrow.value) + '")' +
                '</div>';
        }

        html += '<div class="mem-array-row">';
        for (var i = 0; i < mem.slots.length; i++) {
            var slot = mem.slots[i];
            var cls = 'mem-slot state-' + (slot.state || 'idle');
            var spriteHtml = '';
            if (slot.value !== null && slot.value !== undefined) {
                var sprName = CQ.Sprites.getSpriteNameForLabel(slot.value);
                var dataUrl = CQ.Sprites.getDataUrl(sprName);
                spriteHtml = '<img class="mem-pixel-icon" src="' + dataUrl + '" alt="" />';
            }

            var valHtml = slot.value === null || slot.value === undefined
                ? '<span class="mem-null">null</span>'
                : '<span class="mem-val">"' + escapeHtml(slot.value) + '"</span>';

            html += '<div class="' + cls + '">' +
                '<div class="mem-slot-top">' +
                    '<span class="mem-idx">[' + slot.index + ']</span>' +
                    '<span class="mem-addr">' + escapeHtml(slot.addr) + '</span>' +
                '</div>' +
                '<div class="mem-slot-body">' +
                    spriteHtml +
                    valHtml +
                '</div>' +
            '</div>';
        }
        html += '</div></div>';
        this.viewportEl.innerHTML = html;
    };

    MemoryVisualizer.prototype._renderLinked = function (mem) {
        var count = mem.nodes ? mem.nodes.length : 0;
        if (this.sizeEl) {
            var label = mem.kind === 'stack' ? 'Depth' : (mem.kind === 'queue' ? 'Queued' : 'Nodes');
            this.sizeEl.textContent = label + ': ' + count + (mem.cycleDetected ? ' · CYCLE!' : '');
        }

        var html = '<div class="mem-linked-wrap">';

        if (mem.cycleDetected) {
            html += '<div class="mem-cycle-banner">⚠ CIRCULAR NEXT POINTER DETECTED (' +
                escapeHtml(mem.cycleFromAddr || '?') + ' → ' + escapeHtml(mem.cycleToAddr || '?') + ')</div>';
        }

        if (count === 0) {
            var emptyPtr = mem.kind === 'stack' ? 'top' : (mem.kind === 'queue' ? 'head / tail' : 'Head');
            html += '<div class="mem-empty-chain">' +
                '<span class="ptr-badge ptr-head">' + emptyPtr + '</span>' +
                '<span class="mem-arrow">→</span>' +
                '<span class="mem-null-term">null</span>' +
                '<span class="mem-empty-hint">Run Main() or Step to allocate heap nodes</span>' +
            '</div>';
        } else {
            html += '<div class="mem-chain-row">';
            for (var i = 0; i < count; i++) {
                var n = mem.nodes[i];
                html += this._buildNodeCard(n);

                // Arrow to next
                if (i < count - 1) {
                    html += '<div class="mem-arrow-connector"><span class="arrow-shaft"></span><span class="arrow-head">▶</span></div>';
                } else if (mem.cycleDetected) {
                    html += '<div class="mem-arrow-connector arrow-cycle"><span class="arrow-cycle-tag">↻ ' + escapeHtml(mem.cycleToAddr || 'LOOP') + '</span></div>';
                } else {
                    html += '<div class="mem-arrow-connector"><span class="arrow-shaft"></span><span class="arrow-head">▶</span></div>' +
                        '<div class="mem-null-term">null</div>';
                }
            }
            html += '</div>';
        }

        // Secondary row: Detached newly-allocated nodes (e.g. newNode before wiring) or Popped / Dequeued node
        var hasStaging = (mem.detachedNodes && mem.detachedNodes.length > 0) || mem.poppedNode || mem.dequeuedNode;
        if (hasStaging) {
            html += '<div class="mem-staging-row">';
            if (mem.detachedNodes) {
                for (var d = 0; d < mem.detachedNodes.length; d++) {
                    html += '<div class="mem-staging-group"><span class="staging-label">HEAP ALLOC</span>' +
                        this._buildNodeCard(mem.detachedNodes[d]) + '</div>';
                }
            }
            if (mem.poppedNode) {
                html += '<div class="mem-detached-pill pill-popped">Popped O(1): <strong>"' +
                    escapeHtml(mem.poppedNode.value) + '"</strong> <span>(' + escapeHtml(mem.poppedNode.addr) + ')</span></div>';
            }
            if (mem.dequeuedNode) {
                html += '<div class="mem-detached-pill pill-dequeued">Dequeued O(1): <strong>"' +
                    escapeHtml(mem.dequeuedNode.value) + '"</strong> <span>(' + escapeHtml(mem.dequeuedNode.addr) + ')</span></div>';
            }
            html += '</div>';
        }

        html += '</div>';
        this.viewportEl.innerHTML = html;
    };

    MemoryVisualizer.prototype._buildNodeCard = function (node) {
        var hlClass = node.highlight ? (' hl-' + node.highlight) : '';
        var badgesHtml = '';
        if (node.badges && node.badges.length > 0) {
            badgesHtml = '<div class="node-badges">' +
                node.badges.map(function (b) {
                    return '<span class="' + badgeClass(b) + '">' + escapeHtml(b) + '</span>';
                }).join('') +
                '</div>';
        } else {
            badgesHtml = '<div class="node-badges node-badges-empty"></div>';
        }

        var sprName = CQ.Sprites.getSpriteNameForLabel(node.value);
        var iconHtml = sprName
            ? '<img class="mem-pixel-icon-sm" src="' + CQ.Sprites.getDataUrl(sprName) + '" alt="" />'
            : '';

        var nextText = node.nextAddr ? escapeHtml(node.nextAddr) : '<span class="mem-null">null</span>';

        return '<div class="mem-node-wrapper">' +
            badgesHtml +
            '<div class="mem-node-card' + hlClass + '">' +
                '<div class="mem-node-header">' +
                    '<span class="mem-addr">' + escapeHtml(node.addr) + '</span>' +
                    '<span class="mem-node-type">' + escapeHtml(node.className || 'Node') + '</span>' +
                '</div>' +
                '<div class="mem-node-split">' +
                    '<div class="mem-node-data">' +
                        '<span class="compartment-lbl">DATA</span>' +
                        '<div class="compartment-val">' + iconHtml + '<span>"' + escapeHtml(node.value) + '"</span></div>' +
                    '</div>' +
                    '<div class="mem-node-next">' +
                        '<span class="compartment-lbl">NEXT →</span>' +
                        '<div class="compartment-ptr">' + nextText + '</div>' +
                    '</div>' +
                '</div>' +
            '</div>' +
        '</div>';
    };

    CQ.MemoryVisualizer = MemoryVisualizer;
})(window.CodeQuest);
