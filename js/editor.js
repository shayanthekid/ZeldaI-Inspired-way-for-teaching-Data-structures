/* ==========================================================================
   CodeQuest: C# Data Structures Edition
   Zero-Dependency C# Code Editor with Line Numbers, Syntax Highlighting,
   and Active-Line Execution Highlight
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
        'TurnNode', 'TurnQueue', 'Program', 'Game', 'Console', 'System'
    ]);

    var LINE_HEIGHT = 20; // Must match CSS line-height: 20px exactly!
    var PAD_TOP = 12;     // Must match CSS padding-top: 12px exactly!

    function escapeHtml(text) {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    /**
     * Single-pass C# syntax highlighter (safe against overlapping replacements).
     */
    function highlightCSharp(code) {
        var tokenRegex = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
        var out = '';
        var lastIndex = 0;
        var match;

        while ((match = tokenRegex.exec(code)) !== null) {
            if (match.index > lastIndex) {
                out += escapeHtml(code.slice(lastIndex, match.index));
            }
            var tok = match[0];
            var nextChar = code[match.index + tok.length];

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

        if (lastIndex < code.length) {
            out += escapeHtml(code.slice(lastIndex));
        }

        // Preserve trailing newline height in <pre>
        if (code.endsWith('\n')) {
            out += ' ';
        }
        return out;
    }

    function CSharpEditor(opts) {
        this.textarea = opts.textarea;
        this.highlightEl = opts.highlightEl;
        this.highlightCodeEl = opts.highlightCodeEl;
        this.gutterEl = opts.gutterEl;
        this.activeLineBar = opts.activeLineBar;
        this.onChange = opts.onChange || function () {};

        this.activeLine = null;
        this.isErrorLine = false;

        this._bindEvents();
    }

    CSharpEditor.prototype._bindEvents = function () {
        var self = this;

        this.textarea.addEventListener('input', function () {
            self.render();
            self.onChange(self.getValue());
        });

        this.textarea.addEventListener('scroll', function () {
            self._syncScroll();
        });

        this.textarea.addEventListener('keydown', function (e) {
            if (e.key === 'Tab') {
                e.preventDefault();
                var start = self.textarea.selectionStart;
                var end = self.textarea.selectionEnd;
                var val = self.textarea.value;
                self.textarea.value = val.substring(0, start) + '    ' + val.substring(end);
                self.textarea.selectionStart = self.textarea.selectionEnd = start + 4;
                self.render();
                self.onChange(self.getValue());
            }
        });
    };

    CSharpEditor.prototype.getValue = function () {
        return this.textarea.value;
    };

    CSharpEditor.prototype.setValue = function (code) {
        this.textarea.value = code;
        this.textarea.scrollTop = 0;
        this.textarea.scrollLeft = 0;
        this.clearActiveLine();
        this.render();
    };

    CSharpEditor.prototype.setActiveLine = function (lineNum, isError) {
        this.activeLine = lineNum;
        this.isErrorLine = !!isError;
        this._renderActiveLine();
        this._renderGutter();

        // Scroll active line into comfortable view
        if (lineNum && lineNum > 0) {
            var targetTop = PAD_TOP + (lineNum - 1) * LINE_HEIGHT;
            var viewTop = this.textarea.scrollTop;
            var viewH = this.textarea.clientHeight;
            if (targetTop < viewTop + 24 || targetTop > viewTop + viewH - 44) {
                this.textarea.scrollTop = Math.max(0, targetTop - Math.floor(viewH / 2));
                this._syncScroll();
            }
        }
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
        this._renderActiveLine();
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
    };

    CSharpEditor.prototype._renderActiveLine = function () {
        if (!this.activeLine || this.activeLine < 1) {
            this.activeLineBar.classList.add('hidden');
            return;
        }
        var topPx = PAD_TOP + (this.activeLine - 1) * LINE_HEIGHT - this.textarea.scrollTop;
        this.activeLineBar.style.top = topPx + 'px';
        this.activeLineBar.classList.remove('hidden');
        if (this.isErrorLine) {
            this.activeLineBar.classList.add('is-error');
        } else {
            this.activeLineBar.classList.remove('is-error');
        }
    };

    CSharpEditor.prototype._syncScroll = function () {
        this.highlightEl.scrollTop = this.textarea.scrollTop;
        this.highlightEl.scrollLeft = this.textarea.scrollLeft;
        this.gutterEl.scrollTop = this.textarea.scrollTop;
        this._renderActiveLine();
    };

    CQ.CSharpEditor = CSharpEditor;
})(window.CodeQuest);
