/* ==========================================================================
   CodeQuest: C# Data Structures Edition
   Zero-Dependency C# Code Editor with Pixel-Locked Caret Alignment,
   Line Numbers, Syntax Highlighting, and Flush Active-Line Highlight
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    var CS_KEYWORDS = new Set([
        'using', 'namespace', 'class', 'struct',
        'public', 'private', 'protected', 'internal', 'static', 'readonly', 'const',
        'void', 'new', 'null', 'true', 'false', 'this',
        'if', 'else', 'for', 'while', 'do', 'return', 'break', 'continue'
    ]);

    var CS_TYPES = new Set([
        'int', 'string', 'bool', 'double', 'float', 'char', 'long', 'var', 'object',
        'InventoryArray', 'Node', 'LinkedList', 'ActionNode', 'UndoStack',
        'TurnNode', 'TurnQueue', 'SearchLab', 'BinarySearchArray', 'BinarySearchList',
        'IntNode', 'Program', 'Game', 'Console', 'System'
    ]);

    var DEFAULT_LINE_HEIGHT = 22; // Matches CSS --editor-line-height: 22px
    var DEFAULT_PAD_TOP = 12;     // Matches CSS --editor-pad-top: 12px

    function escapeHtml(text) {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    /**
     * Single-pass C# syntax highlighter (strictly preserves exact character count
     * and line breaks with zero bold/italic width changes).
     */
    function highlightCSharp(code) {
        var normalized = code.replace(/\r\n?/g, '\n');
        var tokenRegex = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
        var out = '';
        var lastIndex = 0;
        var match;

        while ((match = tokenRegex.exec(normalized)) !== null) {
            if (match.index > lastIndex) {
                out += escapeHtml(normalized.slice(lastIndex, match.index));
            }
            var tok = match[0];
            var nextChar = normalized[match.index + tok.length];

            if (tok.indexOf('//') === 0 || tok.indexOf('/*') === 0) {
                out += '<span class="tok-comment">' + escapeHtml(tok) + '</span>';
            } else if (tok[0] === '"' || tok[0] === "'") {
                out += '<span class="tok-string">' + escapeHtml(tok) + '</span>';
            } else if (tok[0] >= '0' && tok[0] <= '9') {
                out += '<span class="tok-number">' + escapeHtml(tok) + '</span>';
            } else if (CS_KEYWORDS.has(tok)) {
                out += '<span class="tok-keyword">' + escapeHtml(tok) + '</span>';
            } else if (CS_TYPES.has(tok)) {
                var cls = tok === 'Game' ? 'tok-bridge' : 'tok-type';
                out += '<span class="' + cls + '">' + escapeHtml(tok) + '</span>';
            } else if (nextChar === '(') {
                out += '<span class="tok-method">' + escapeHtml(tok) + '</span>';
            } else {
                out += escapeHtml(tok);
            }

            lastIndex = tokenRegex.lastIndex;
        }

        if (lastIndex < normalized.length) {
            out += escapeHtml(normalized.slice(lastIndex));
        }

        // Keep exact trailing blank-line height identical to <textarea>
        if (normalized.endsWith('\n')) {
            out += '\u200b';
        }
        return out;
    }

    function CSharpEditor(opts) {
        this.textarea = opts.textarea;
        this.highlightEl = opts.highlightEl;
        this.highlightCodeEl = opts.highlightCodeEl;
        this.gutterEl = opts.gutterEl;
        this.activeLineBar = opts.activeLineBar;
        this.caretLineBar = opts.caretLineBar || document.getElementById('caret-line-bar');
        this.onChange = opts.onChange || function () {};

        this.activeLine = null;
        this.isErrorLine = false;
        this.caretLine = null;
        this.isFocused = false;
        this._syncRaf = null;

        this._bindEvents();
    }

    CSharpEditor.prototype._getMetrics = function () {
        var lh = DEFAULT_LINE_HEIGHT;
        var pt = DEFAULT_PAD_TOP;
        if (typeof window !== 'undefined' && window.getComputedStyle) {
            var cs = window.getComputedStyle(this.textarea);
            var parsedLh = parseFloat(cs.lineHeight);
            var parsedPt = parseFloat(cs.paddingTop);
            if (!isNaN(parsedLh) && parsedLh > 0) lh = parsedLh;
            if (!isNaN(parsedPt) && parsedPt >= 0) pt = parsedPt;
        }
        return { lineHeight: lh, padTop: pt };
    };

    CSharpEditor.prototype._computeCaretLine = function () {
        var pos = this.textarea.selectionStart || 0;
        var before = this.textarea.value.slice(0, pos);
        return before.split('\n').length;
    };

    CSharpEditor.prototype._scheduleSync = function () {
        var self = this;
        if (this._syncRaf) return;
        this._syncRaf = requestAnimationFrame(function () {
            self._syncRaf = null;
            self._syncScroll();
        });
    };

    CSharpEditor.prototype._bindEvents = function () {
        var self = this;

        this.textarea.addEventListener('input', function () {
            // Clear stale step-execution highlight immediately when editing so typing stays crisp & unobstructed
            if (self.activeLine !== null) {
                self.clearActiveLine();
            }
            self.caretLine = self._computeCaretLine();
            self.render();
            self.onChange(self.getValue());
        });

        this.textarea.addEventListener('scroll', function () {
            self._syncScroll();
        });

        this.textarea.addEventListener('focus', function () {
            self.isFocused = true;
            self.caretLine = self._computeCaretLine();
            self._renderCaretLine();
            self._syncScroll();
        });

        this.textarea.addEventListener('blur', function () {
            self.isFocused = false;
            self._renderCaretLine();
        });

        this.textarea.addEventListener('click', function () {
            self.caretLine = self._computeCaretLine();
            self._renderCaretLine();
            self._syncScroll();
        });

        this.textarea.addEventListener('keyup', function () {
            self.caretLine = self._computeCaretLine();
            self._renderCaretLine();
            self._syncScroll();
        });

        this.textarea.addEventListener('keydown', function (e) {
            if (e.key === 'Tab') {
                e.preventDefault();
                if (self.activeLine !== null) self.clearActiveLine();
                var start = self.textarea.selectionStart;
                var end = self.textarea.selectionEnd;
                var val = self.textarea.value;
                self.textarea.value = val.substring(0, start) + '    ' + val.substring(end);
                self.textarea.selectionStart = self.textarea.selectionEnd = start + 4;
                self.caretLine = self._computeCaretLine();
                self.render();
                self.onChange(self.getValue());
            } else {
                self._scheduleSync();
            }
        });

        // Keep layers locked on viewport or pane resize
        if (typeof ResizeObserver !== 'undefined') {
            this._resizeObserver = new ResizeObserver(function () {
                self._syncScroll();
            });
            this._resizeObserver.observe(this.textarea);
        }
        window.addEventListener('resize', function () {
            self._syncScroll();
        });
    };

    CSharpEditor.prototype.getValue = function () {
        return this.textarea.value;
    };

    CSharpEditor.prototype.setValue = function (code) {
        this.textarea.value = String(code || '').replace(/\r\n?/g, '\n');
        this.textarea.scrollTop = 0;
        this.textarea.scrollLeft = 0;
        this.clearActiveLine();
        this.caretLine = 1;
        this.render();
        this._scheduleSync();
    };

    CSharpEditor.prototype.setActiveLine = function (lineNum, isError) {
        this.activeLine = lineNum;
        this.isErrorLine = !!isError;

        if (lineNum && lineNum > 0) {
            var m = this._getMetrics();
            var targetTop = m.padTop + (lineNum - 1) * m.lineHeight;
            var viewTop = this.textarea.scrollTop;
            var viewH = this.textarea.clientHeight;
            if (viewH > 0 && (targetTop < viewTop + m.lineHeight || targetTop > viewTop + viewH - m.lineHeight * 2)) {
                this.textarea.scrollTop = Math.max(0, Math.round(targetTop - viewH / 2 + m.lineHeight / 2));
            }
        }

        this._renderGutter();
        this._syncScroll();
    };

    CSharpEditor.prototype.clearActiveLine = function () {
        this.activeLine = null;
        this.isErrorLine = false;
        this.activeLineBar.classList.add('hidden');
        this.activeLineBar.classList.remove('is-error');
        this._renderGutter();
    };

    CSharpEditor.prototype.render = function () {
        var code = this.textarea.value;
        this.highlightCodeEl.innerHTML = highlightCSharp(code);
        this._renderGutter();
        this._syncScroll();
    };

    CSharpEditor.prototype._renderGutter = function () {
        var lineCount = this.textarea.value.split('\n').length;
        var html = '';
        for (var i = 1; i <= lineCount; i++) {
            var cls = 'gutter-line';
            var marker = '';
            if (this.activeLine === i) {
                cls += this.isErrorLine ? ' gutter-error' : ' gutter-active';
                marker = this.isErrorLine ? '✕' : '▶';
            }
            html += '<div class="' + cls + '"><span class="gutter-marker">' + marker + '</span><span>' + i + '</span></div>';
        }
        this.gutterEl.innerHTML = html;
        this.gutterEl.scrollTop = this.textarea.scrollTop;
    };

    CSharpEditor.prototype._renderActiveLine = function () {
        if (!this.activeLine || this.activeLine < 1) {
            this.activeLineBar.classList.add('hidden');
            return;
        }
        var m = this._getMetrics();
        var topPx = m.padTop + (this.activeLine - 1) * m.lineHeight - this.textarea.scrollTop;

        // Hide bar cleanly when scrolled completely out of visible area
        if (topPx + m.lineHeight < 0 || topPx > this.textarea.clientHeight) {
            this.activeLineBar.classList.add('hidden');
            return;
        }

        this.activeLineBar.style.height = m.lineHeight + 'px';
        this.activeLineBar.style.transform = 'translate3d(0,' + topPx + 'px,0)';
        this.activeLineBar.classList.remove('hidden');
        this.activeLineBar.classList.toggle('is-error', this.isErrorLine);
    };

    CSharpEditor.prototype._renderCaretLine = function () {
        if (!this.caretLineBar) return;
        if (!this.isFocused || !this.caretLine || this.caretLine < 1 || this.caretLine === this.activeLine) {
            this.caretLineBar.classList.add('hidden');
            return;
        }
        var m = this._getMetrics();
        var topPx = m.padTop + (this.caretLine - 1) * m.lineHeight - this.textarea.scrollTop;
        if (topPx + m.lineHeight < 0 || topPx > this.textarea.clientHeight) {
            this.caretLineBar.classList.add('hidden');
            return;
        }
        this.caretLineBar.style.height = m.lineHeight + 'px';
        this.caretLineBar.style.transform = 'translate3d(0,' + topPx + 'px,0)';
        this.caretLineBar.classList.remove('hidden');
    };

    CSharpEditor.prototype._syncScroll = function () {
        this.highlightEl.scrollTop = this.textarea.scrollTop;
        this.highlightEl.scrollLeft = this.textarea.scrollLeft;
        this.gutterEl.scrollTop = this.textarea.scrollTop;
        this._renderActiveLine();
        this._renderCaretLine();
    };

    CQ.CSharpEditor = CSharpEditor;
})(window.CodeQuest);
