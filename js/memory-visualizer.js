/* ==========================================================================
   CodeQuest: C# Data Structures Edition (V2.0)
   Sleek Dynamic Memory Visualizer with Show Memory Addresses Toggle
   Automatically adapts between Contiguous Array Cards & Head → Next Node Chains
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

    function MemoryVisualizer(viewportEl, chipEl, sizeEl) {
        this.viewportEl = viewportEl;
        this.chipEl = chipEl;
        this.sizeEl = sizeEl;
        this.showAddresses = false;
        this.lastMemState = null;
    }

    MemoryVisualizer.prototype.setShowAddresses = function (show) {
        this.showAddresses = !!show;
        this.viewportEl.classList.toggle('show-addresses', this.showAddresses);
        if (this.lastMemState) {
            this.render(this.lastMemState);
        }
    };

    MemoryVisualizer.prototype.render = function (memState) {
        if (!memState) return;
        this.lastMemState = memState;
        this.viewportEl.classList.toggle('show-addresses', this.showAddresses);

        if (memState.kind === 'array') {
            this._renderArray(memState);
        } else {
            this._renderLinked(memState);
        }
    };

    MemoryVisualizer.prototype._renderArray = function (mem) {
        if (this.chipEl) this.chipEl.textContent = 'Contiguous Array';
        if (this.sizeEl) this.sizeEl.textContent = 'Size ' + mem.size + ' / ' + mem.capacity;

        var html = '<div class="mem-array-wrap">';

        if (mem.shiftArrow) {
            html += '<div class="mem-shift-banner">' +
                'Shift: <strong>[' + mem.shiftArrow.from + ']</strong> → <strong>[' + mem.shiftArrow.to + ']</strong> ("' +
                escapeHtml(mem.shiftArrow.value) + '")</div>';
        }

        html += '<div class="mem-array-row">';
        for (var i = 0; i < mem.slots.length; i++) {
            var slot = mem.slots[i];
            var cls = 'mem-slot state-' + (slot.state || 'idle');
            var spriteHtml = '';
            if (slot.value !== null && slot.value !== undefined) {
                var sprName = CQ.Sprites.getSpriteNameForLabel(slot.value);
                spriteHtml = '<img class="mem-pixel-icon" src="' + CQ.Sprites.getDataUrl(sprName) + '" alt="" />';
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
        if (this.chipEl) {
            this.chipEl.textContent = mem.kind === 'stack'
                ? 'LIFO Linked Stack'
                : (mem.kind === 'queue' ? 'FIFO Linked Queue' : 'Head → Next Chain');
        }
        if (this.sizeEl) {
            var unit = mem.kind === 'stack' ? 'Depth' : (mem.kind === 'queue' ? 'Queued' : 'Nodes');
            this.sizeEl.textContent = unit + ': ' + count + (mem.cycleDetected ? ' · CYCLE!' : '');
        }

        var html = '<div class="mem-linked-wrap">';

        if (mem.cycleDetected) {
            html += '<div class="mem-cycle-banner">⚠ Circular Next pointer detected!</div>';
        }

        if (count === 0) {
            var emptyPtr = mem.kind === 'stack' ? 'top' : (mem.kind === 'queue' ? 'head / tail' : 'Head');
            html += '<div class="mem-empty-chain">' +
                '<span class="ptr-badge ptr-head">' + emptyPtr + '</span>' +
                '<span class="mem-arrow">→</span>' +
                '<span class="mem-null-term" style="margin-top:0">null</span>' +
                '<span class="mem-empty-hint">Write your C# logic and press Run Main() or Step</span>' +
            '</div>';
        } else {
            html += '<div class="mem-chain-row">';
            for (var i = 0; i < count; i++) {
                var n = mem.nodes[i];
                html += this._buildNodeCard(n);

                if (i < count - 1) {
                    html += '<div class="mem-arrow-connector"><span class="arrow-shaft"></span><span class="arrow-head">▶</span></div>';
                } else if (mem.cycleDetected) {
                    html += '<div class="mem-arrow-connector"><span class="arrow-cycle-tag">↻ LOOP</span></div>';
                } else {
                    html += '<div class="mem-arrow-connector"><span class="arrow-shaft"></span><span class="arrow-head">▶</span></div>' +
                        '<div class="mem-null-term">null</div>';
                }
            }
            html += '</div>';
        }

        var hasStaging = (mem.detachedNodes && mem.detachedNodes.length > 0) || mem.poppedNode || mem.dequeuedNode;
        if (hasStaging) {
            html += '<div class="mem-staging-row">';
            if (mem.detachedNodes) {
                for (var d = 0; d < mem.detachedNodes.length; d++) {
                    html += '<div class="mem-staging-group"><span class="staging-label">NEW NODE</span>' +
                        this._buildNodeCard(mem.detachedNodes[d]) + '</div>';
                }
            }
            if (mem.poppedNode) {
                html += '<div class="mem-detached-pill">Popped: <strong>"' +
                    escapeHtml(mem.poppedNode.value) + '"</strong>' +
                    '<span class="mem-addr"> (' + escapeHtml(mem.poppedNode.addr) + ')</span></div>';
            }
            if (mem.dequeuedNode) {
                html += '<div class="mem-detached-pill">Dequeued: <strong>"' +
                    escapeHtml(mem.dequeuedNode.value) + '"</strong>' +
                    '<span class="mem-addr"> (' + escapeHtml(mem.dequeuedNode.addr) + ')</span></div>';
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
            badgesHtml = '<div class="node-badges"></div>';
        }

        var sprName = CQ.Sprites.getSpriteNameForLabel(node.value);
        var iconHtml = sprName
            ? '<img class="mem-pixel-icon-sm" src="' + CQ.Sprites.getDataUrl(sprName) + '" alt="" />'
            : '';

        var nextDisplay = node.nextAddr
            ? (this.showAddresses ? escapeHtml(node.nextAddr) : 'Next →')
            : '<span class="mem-null">null</span>';

        return '<div class="mem-node-wrapper">' +
            badgesHtml +
            '<div class="mem-node-card' + hlClass + '">' +
                '<div class="mem-node-header">' +
                    '<span class="mem-node-type">' + escapeHtml(node.className || 'Node') + '</span>' +
                    '<span class="mem-addr">' + escapeHtml(node.addr) + '</span>' +
                '</div>' +
                '<div class="mem-node-split">' +
                    '<div class="mem-node-data">' +
                        iconHtml +
                        '<span>"' + escapeHtml(node.value) + '"</span>' +
                    '</div>' +
                    '<div class="mem-node-next">' +
                        '<span>' + nextDisplay + '</span>' +
                    '</div>' +
                '</div>' +
            '</div>' +
        '</div>';
    };

    CQ.MemoryVisualizer = MemoryVisualizer;
})(window.CodeQuest);
