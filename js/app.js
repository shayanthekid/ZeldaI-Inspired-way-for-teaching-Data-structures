/* ==========================================================================
   CodeQuest: C# Data Structures Edition (V2.5 — Record-and-Tween Controller)
   Main Application Controller wiring C# Trace Recorder, AnimationPlayer,
   VisuAlgo Memory Visualizer, Synchronized Dungeon Canvas & Hints Modal
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    var currentModule = CQ.MODULES[0];
    var searchStructure = 'array';   // 'array' | 'linkedlist'
    var searchApproach = 'iterative'; // 'iterative' | 'recursive'
    var codeByModule = {};
    var searchBenchmarks = {};       // key -> measured totalOps
    var hintsRevealedByModule = {};
    var completedModules = {};

    var player = null;
    var dungeon = null;
    var memVis = null;
    var editor = null;
    var els = {};

    function initDomRefs() {
        els.brandIcon = document.getElementById('brand-icon');
        els.tabs = document.querySelectorAll('.module-tab');
        els.hudComplexity = document.getElementById('hud-complexity');
        els.hudComplexityVal = document.getElementById('hud-complexity-value');
        els.hudOpsVal = document.getElementById('hud-ops-value');
        els.btnHowToPlay = document.getElementById('btn-how-to-play');

        // Left pane
        els.missionKicker = document.getElementById('mission-kicker');
        els.missionTitle = document.getElementById('mission-title');
        els.missionProblem = document.getElementById('mission-problem');
        els.btnHintToggle = document.getElementById('btn-hint-toggle');
        els.hintCount = document.getElementById('hint-count');
        els.hintModal = document.getElementById('hint-modal');
        els.hintModalTitle = document.getElementById('hint-modal-title');
        els.hintModalCount = document.getElementById('hint-modal-count');
        els.hintModalBody = document.getElementById('hint-modal-body');
        els.hintEmptyMsg = document.getElementById('hint-empty-msg');
        els.hintList = document.getElementById('hint-list');
        els.btnNextHint = document.getElementById('btn-next-hint');
        els.btnCloseHint = document.getElementById('btn-close-hint');
        els.btnDoneHint = document.getElementById('btn-done-hint');
        els.checklistEl = document.getElementById('mission-checklist');
        els.checklistProgress = document.getElementById('checklist-progress');

        els.bigoCard = document.getElementById('bigo-card');
        els.bigoBadge = document.getElementById('bigo-badge');
        els.bigoIdleMsg = document.getElementById('bigo-idle-msg');
        els.bigoLive = document.getElementById('bigo-live');
        els.bigoTakeaway = document.getElementById('bigo-takeaway');
        els.statShifts = document.getElementById('stat-shifts');
        els.statHops = document.getElementById('stat-hops');
        els.statRewires = document.getElementById('stat-rewires');
        els.statAllocs = document.getElementById('stat-allocs');

        // Center pane
        els.canvas = document.getElementById('dungeon-canvas');
        els.victoryOverlay = document.getElementById('victory-overlay');
        els.victoryTitle = document.getElementById('victory-title');
        els.victorySubtitle = document.getElementById('victory-subtitle');
        els.victoryBigo = document.getElementById('victory-bigo');
        els.victoryOps = document.getElementById('victory-ops');
        els.victoryCompare = document.getElementById('victory-compare');
        els.btnNextModule = document.getElementById('btn-next-module');
        els.btnDismissVictory = document.getElementById('btn-dismiss-victory');
        els.memoryViewport = document.getElementById('memory-viewport');
        els.memStructureChip = document.getElementById('mem-structure-chip');
        els.memSizeInfo = document.getElementById('mem-size-info');
        els.toggleHexAddr = document.getElementById('toggle-hex-addr');
        els.stepCaptionPill = document.getElementById('step-caption-pill');
        els.captionStepNum = document.getElementById('caption-step-num');
        els.captionText = document.getElementById('caption-text');

        // Right pane
        els.editorFilename = document.getElementById('editor-filename');
        els.execLineBadge = document.getElementById('exec-line-badge');
        els.btnResetCode = document.getElementById('btn-reset-code');
        els.searchModeBar = document.getElementById('search-mode-bar');
        els.structureToggleGroup = document.getElementById('structure-toggle-group');
        els.approachToggleGroup = document.getElementById('approach-toggle-group');
        els.structureBtns = document.querySelectorAll('[data-structure]');
        els.approachBtns = document.querySelectorAll('[data-approach]');
        els.btnRun = document.getElementById('btn-run');
        els.btnStep = document.getElementById('btn-step');
        els.btnReset = document.getElementById('btn-reset');
        els.speedBtns = document.querySelectorAll('.speed-pill');
        els.consoleOutput = document.getElementById('console-output');
        els.btnClearConsole = document.getElementById('btn-clear-console');

        // Modal
        els.helpModal = document.getElementById('help-modal');
        els.btnCloseHelp = document.getElementById('btn-close-help');
        els.btnGotIt = document.getElementById('btn-got-it');
    }

    function drawBrandIcon() {
        if (!els.brandIcon) return;
        var ctx = els.brandIcon.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, 26, 26);
        CQ.Sprites.drawSprite(ctx, 'sword', 1, 1, 24);
    }

    function clearConsole() {
        els.consoleOutput.innerHTML = '';
    }

    function appendConsole(kind, text, stepNum) {
        var row = document.createElement('div');
        row.className = 'console-line log-' + (kind || 'info');

        var prefix = '';
        if (typeof stepNum === 'number' && stepNum > 0) {
            prefix = '<span class="log-step">#' + String(stepNum).padStart(2, '0') + '</span>';
        } else {
            var tag = kind === 'error' ? 'ERR' : (kind === 'victory' ? 'WIN' : (kind === 'summary' ? 'BIG-O' : 'SYS'));
            prefix = '<span class="log-tag">' + tag + '</span>';
        }

        row.innerHTML = prefix + '<span class="log-msg"></span>';
        row.querySelector('.log-msg').textContent = text;
        els.consoleOutput.appendChild(row);
        els.consoleOutput.scrollTop = els.consoleOutput.scrollHeight;
    }

    /* --- Floating Step Caption Pill --- */
    function setCaption(badge, text, tone) {
        els.captionStepNum.textContent = badge || 'READY';
        els.captionText.textContent = text || '';
        els.stepCaptionPill.className = 'step-caption-pill tone-' + (tone || 'neutral');
    }

    function captionToneForKind(kind) {
        if (kind === 'error') return 'red';
        if (kind === 'array_shift' || kind === 'pointer_hop' || kind === 'bs_mid') return 'amber';
        if (kind === 'alloc' || kind === 'call_push' || kind === 'call_pop') return 'violet';
        if (kind === 'array_write' || kind === 'pointer_write' || kind === 'chain_align' ||
            kind === 'stack_push' || kind === 'stack_pop' || kind === 'queue_enqueue' ||
            kind === 'queue_dequeue' || kind === 'game_bridge' || kind === 'complete') return 'green';
        if (kind === 'array_read' || kind === 'compare' || kind === 'pointer_init' || kind === 'bs_narrow') return 'cyan';
        return 'neutral';
    }

    function getActiveCodeKey() {
        if (!currentModule.isSearchModule) return currentModule.id;
        return currentModule.id + ':' + searchStructure + (currentModule.supportsApproachToggle ? (':' + searchApproach) : '');
    }

    function getActiveTemplate() {
        if (currentModule.getTemplate) {
            return currentModule.getTemplate(searchStructure, searchApproach);
        }
        return currentModule.starterCode;
    }

    function getActiveInitialMemory() {
        if (currentModule.getInitialMemory) {
            return currentModule.getInitialMemory(searchStructure);
        }
        return currentModule.initialMemory;
    }

    function getActiveFilename() {
        if (currentModule.id === 'binarysearch') {
            return searchStructure === 'linkedlist' ? 'BinarySearchList.cs' : 'BinarySearchArray.cs';
        }
        return currentModule.fileName;
    }

    function syncSearchModeBarUI() {
        var showBar = !!currentModule.supportsStructureToggle;
        els.searchModeBar.classList.toggle('hidden', !showBar);
        els.approachToggleGroup.classList.toggle('hidden', !currentModule.supportsApproachToggle);

        for (var i = 0; i < els.structureBtns.length; i++) {
            els.structureBtns[i].classList.toggle('active', els.structureBtns[i].getAttribute('data-structure') === searchStructure);
        }
        for (var j = 0; j < els.approachBtns.length; j++) {
            els.approachBtns[j].classList.toggle('active', els.approachBtns[j].getAttribute('data-approach') === searchApproach);
        }
    }

    function renderSearchComparisonBanner(metrics) {
        if (!currentModule.isSearchModule || !els.victoryCompare) {
            if (els.victoryCompare) els.victoryCompare.classList.add('hidden');
            return;
        }

        var activeKey = currentModule.id === 'linearsearch'
            ? (metrics.structureKind === 'linkedlist' ? 'linear-list' : 'linear-array')
            : (metrics.structureKind === 'linkedlist'
                ? 'binary-list'
                : (metrics.usedRecursion ? 'binary-rec-array' : 'binary-iter-array'));

        searchBenchmarks[activeKey] = metrics.totalOps;

        var rowsHtml = CQ.BIGO_SEARCH_TABLE.map(function (row) {
            var isCur = row.key === activeKey;
            var opsVal = searchBenchmarks[row.key] !== undefined
                ? (searchBenchmarks[row.key] + ' ops')
                : ('~' + row.typicalOps + ' ops');
            return '<tr class="' + (isCur ? 'is-active-row' : '') + '">' +
                '<td>' + row.algo + '</td>' +
                '<td>' + row.ds + '</td>' +
                '<td>' + row.time + '</td>' +
                '<td>' + opsVal + (isCur ? ' ★' : '') + '</td>' +
            '</tr>';
        }).join('');

        els.victoryCompare.innerHTML =
            '<div class="compare-title">Side-by-Side Search Ops Comparison</div>' +
            '<table class="compare-table">' +
                '<thead><tr><th>Algorithm</th><th>Structure</th><th>Time</th><th>Ops</th></tr></thead>' +
                '<tbody>' + rowsHtml + '</tbody>' +
            '</table>';
        els.victoryCompare.classList.remove('hidden');
    }

    /* --- Progressive Hint Popup Modal (0/3) --- */
    function renderHintsUI() {
        var hints = currentModule.hints || [];
        var revealed = hintsRevealedByModule[currentModule.id] || 0;
        var total = hints.length;

        var countText = '(' + revealed + '/' + total + ')';
        els.hintCount.textContent = countText;
        els.hintModalCount.textContent = countText;
        els.hintModalTitle.textContent = '💡 Hints · ' + currentModule.shortTitle;

        els.hintEmptyMsg.classList.toggle('hidden', revealed > 0);

        var html = '';
        for (var i = 0; i < revealed; i++) {
            html += '<li class="hint-item">' +
                '<span class="hint-item-num">CLUE ' + (i + 1) + ' OF ' + total + '</span>' +
                hints[i] +
            '</li>';
        }
        els.hintList.innerHTML = html;

        if (revealed >= total) {
            els.btnNextHint.textContent = 'All Clues Revealed (' + total + '/' + total + ')';
            els.btnNextHint.disabled = true;
        } else {
            els.btnNextHint.textContent = 'Reveal Clue ' + (revealed + 1) + ' of ' + total;
            els.btnNextHint.disabled = false;
        }
    }

    function openHintModal() {
        renderHintsUI();
        els.hintModal.classList.remove('hidden');
    }

    function closeHintModal() {
        els.hintModal.classList.add('hidden');
    }

    /* --- Neutral vs Live Big O Card & Top HUD --- */
    function updateComplexityUI(metrics) {
        if (!metrics) {
            els.hudComplexityVal.textContent = 'O(?)';
            els.hudComplexity.className = 'hud-pill complexity-pill complexity-neutral';
            els.hudOpsVal.textContent = '0';

            els.bigoBadge.textContent = 'O(?)';
            els.bigoBadge.className = 'bigo-badge badge-neutral';
            els.bigoIdleMsg.classList.remove('hidden');
            els.bigoLive.classList.add('hidden');
            return;
        }

        var label = metrics.complexity || 'O(?)';
        var tone = metrics.complexityTone || 'neutral';

        els.hudComplexityVal.textContent = label;
        els.hudComplexity.className = 'hud-pill complexity-pill complexity-' + tone;
        els.hudOpsVal.textContent = String(metrics.totalOps);

        els.bigoBadge.textContent = label;
        els.bigoBadge.className = 'bigo-badge badge-' + tone;
        els.bigoIdleMsg.classList.add('hidden');
        els.bigoLive.classList.remove('hidden');

        els.statShifts.textContent = String(metrics.arrayShifts);
        els.statHops.textContent = String(metrics.pointerHops);
        els.statRewires.textContent = String(metrics.pointerRewires);
        els.statAllocs.textContent = String(metrics.allocations);
        els.bigoTakeaway.textContent = metrics.takeaway || '';
    }

    function renderChecklist(resultsMap) {
        var list = currentModule.checklist;
        var passedCount = 0;
        var html = '';

        for (var i = 0; i < list.length; i++) {
            var item = list[i];
            var status = resultsMap ? resultsMap[item.id] : null;
            if (status === true) passedCount++;
            var cls = status === true ? 'goal-pass' : (status === false ? 'goal-fail' : 'goal-pending');
            var icon = status === true ? '✓' : (status === false ? '✕' : '○');
            html += '<li class="goal-item ' + cls + '">' +
                '<span class="goal-icon">' + icon + '</span>' +
                '<span>' + item.label + '</span>' +
            '</li>';
        }

        els.checklistEl.innerHTML = html;
        els.checklistProgress.textContent = passedCount + ' / ' + list.length;
    }

    function updateRunButtonUI(state) {
        if (state && state.isPlaying) {
            els.btnRun.innerHTML = '<span>⏸</span> Pause';
            els.btnRun.classList.add('is-running');
        } else {
            els.btnRun.innerHTML = '<span>▶</span> Run Main()';
            els.btnRun.classList.remove('is-running');
        }
    }

    function loadModule(moduleId) {
        if (player) player.cancelAll();
        currentModule = CQ.getModuleById(moduleId);

        for (var i = 0; i < els.tabs.length; i++) {
            var tab = els.tabs[i];
            var active = tab.getAttribute('data-module') === currentModule.id;
            tab.classList.toggle('active', active);
            tab.setAttribute('aria-selected', active ? 'true' : 'false');
        }

        els.missionKicker.textContent = 'MODULE ' + currentModule.number + ' · ' + currentModule.shortTitle.toUpperCase();
        els.missionTitle.textContent = currentModule.title;
        els.missionProblem.textContent = currentModule.problemStatement;

        closeHintModal();
        renderHintsUI();
        syncSearchModeBarUI();

        var codeKey = getActiveCodeKey();
        els.editorFilename.textContent = getActiveFilename();
        if (!codeByModule[codeKey]) {
            codeByModule[codeKey] = getActiveTemplate();
        }
        editor.setValue(codeByModule[codeKey]);

        resetExecution(true);
    }

    function resetExecution(clearLog) {
        if (player) {
            player.cancelAll();
            player.loadTrace(null);
        }
        memVis.resetVisualCaches();
        editor.clearActiveLine();
        els.victoryOverlay.classList.add('hidden');
        els.execLineBadge.textContent = 'Ready';
        els.execLineBadge.className = 'line-indicator';
        setCaption('READY', 'Write your C# logic and press Run Main() or Step', 'neutral');

        dungeon.resetState(currentModule.id);
        memVis.render(getActiveInitialMemory());
        updateComplexityUI(null);
        renderChecklist(null);
        updateRunButtonUI({ isPlaying: false });

        if (clearLog) {
            clearConsole();
            appendConsole('info', 'Loaded ' + getActiveFilename() + '. Implement the TODOs and press Run Main() or Step.');
        } else {
            appendConsole('info', 'Execution & animations reset.');
        }
    }

    /**
     * Record Phase: Synchronously compile & record all VisuAlgo Animation Frames
     * whenever starting a fresh run or step session.
     */
    function ensureRecordedTrace() {
        if (player.hasTrace() && !player.isFinished()) {
            return true;
        }

        player.cancelAll();
        memVis.resetVisualCaches();
        els.victoryOverlay.classList.add('hidden');
        dungeon.resetState(currentModule.id);
        memVis.render(getActiveInitialMemory());
        updateComplexityUI(null);
        renderChecklist(null);
        clearConsole();

        var code = editor.getValue();
        codeByModule[getActiveCodeKey()] = code;
        var trace = CQ.CSharpEngine.recordTrace(code, currentModule.id);

        if (trace.compileError) {
            var err = trace.compileError;
            editor.setActiveLine(err.line, true);
            els.execLineBadge.textContent = 'Error L' + err.line;
            els.execLineBadge.className = 'line-indicator is-error';
            setCaption('COMPILE ERR', 'Line ' + err.line + ': ' + err.message, 'red');
            appendConsole('error', err.kind + ' (Line ' + err.line + '): ' + err.message);
            return false;
        }

        player.loadTrace(trace);
        return true;
    }

    /**
     * Tween Phase: Plays a single recorded Animation Frame across Editor,
     * Floating Caption Pill, Console, 2D Dungeon Canvas, and Memory Visualizer!
     */
    function handlePlayFrame(frame, durationMs, token) {
        var isErr = frame.kind === 'error';
        editor.setActiveLine(frame.line, isErr);
        els.execLineBadge.textContent = isErr ? ('Error L' + frame.line) : ('Line ' + frame.line);
        els.execLineBadge.className = 'line-indicator ' + (isErr ? 'is-error' : 'is-running');

        var stepTag = isErr
            ? 'ERROR'
            : ('STEP ' + (frame.frameIndex + 1) + '/' + player.frames.length);
        setCaption(stepTag, frame.caption || frame.message, captionToneForKind(frame.kind));

        updateComplexityUI(frame.metrics);

        var logKind = frame.kind;
        if (logKind === 'array_shift' || logKind === 'array_write' || logKind === 'array_read' || logKind === 'bs_mid' || logKind === 'bs_narrow') logKind = 'mutation';
        else if (logKind === 'pointer_write' || logKind === 'pointer_hop' || logKind === 'pointer_init' ||
                 logKind === 'alloc' || logKind === 'chain_align' || logKind === 'stack_push' ||
                 logKind === 'stack_pop' || logKind === 'queue_enqueue' || logKind === 'queue_dequeue' ||
                 logKind === 'call_push' || logKind === 'call_pop') logKind = 'pointer';
        else if (logKind === 'game_bridge') logKind = 'bridge';
        else if (logKind === 'complete') logKind = 'summary';

        appendConsole(logKind, frame.caption || frame.message, (isErr || frame.kind === 'complete') ? null : frame.stepNumber);

        // Synchronize 2D Dungeon Canvas + Memory Visualizer smooth tweens!
        dungeon.animateFrame(frame, durationMs);
        return memVis.animateFrame(frame, durationMs, token);
    }

    function evaluateOutcome(finalRes, hadError) {
        if (!finalRes) return;
        var resultsMap = {};
        var allPassed = !hadError;

        for (var i = 0; i < currentModule.checklist.length; i++) {
            var item = currentModule.checklist[i];
            var ok = false;
            if (!hadError) {
                try { ok = !!item.check(finalRes); } catch (e) { ok = false; }
            }
            resultsMap[item.id] = ok;
            if (!ok) allPassed = false;
        }

        renderChecklist(resultsMap);

        var m = finalRes.metrics;
        updateComplexityUI(m);
        appendConsole('summary', m.takeaway);

        if (!hadError) {
            els.execLineBadge.textContent = 'Done';
            els.execLineBadge.className = 'line-indicator is-done';
        }

        if (allPassed) {
            completedModules[currentModule.id] = true;
            var checkEl = document.getElementById('status-' + currentModule.id);
            if (checkEl) {
                checkEl.classList.add('done');
                checkEl.textContent = '✓';
            }

            setCaption('★ COMPLETE', currentModule.victoryTitle + ' (' + m.complexity + ')', 'green');
            appendConsole('victory', '★ Mini Goals complete! ' + currentModule.victoryTitle);
            dungeon.triggerVictory();

            els.victoryTitle.textContent = currentModule.victoryTitle;
            els.victorySubtitle.textContent = m.takeaway;
            els.victoryBigo.textContent = 'Time: ' + m.complexity;
            els.victoryBigo.className = 'victory-pill badge-' + (m.complexityTone || 'o1');
            els.victoryOps.textContent = m.totalOps + ' Ops';
            renderSearchComparisonBanner(m);

            var nextIdx = currentModule.number % CQ.MODULES.length;
            var nextMod = CQ.MODULES[nextIdx];
            els.btnNextModule.textContent = currentModule.number < CQ.MODULES.length
                ? ('Next: [' + nextMod.number + '] ' + nextMod.shortTitle + ' →')
                : 'Replay [1] Arrays →';

            setTimeout(function () {
                if (player && player.isFinished()) {
                    els.victoryOverlay.classList.remove('hidden');
                }
            }, 520);
        } else if (!hadError) {
            appendConsole('info', 'Not quite there yet — check the Mini Goals on the left or open Hints!');
        }
    }

    function toggleRunMain() {
        if (player.isPlaying) {
            player.pause();
            return;
        }
        if (!ensureRecordedTrace()) return;
        player.play();
    }

    function handleStepClick() {
        if (player.isPlaying) player.pause();
        if (player.isBusy) return;
        if (!ensureRecordedTrace()) return;
        player.stepOnce();
    }

    function openHelpModal() { els.helpModal.classList.remove('hidden'); }
    function closeHelpModal() { els.helpModal.classList.add('hidden'); }

    function bindUIEvents() {
        for (var i = 0; i < els.tabs.length; i++) {
            els.tabs[i].addEventListener('click', function () {
                var id = this.getAttribute('data-module');
                if (id && id !== currentModule.id) loadModule(id);
            });
        }

        els.btnRun.addEventListener('click', toggleRunMain);
        els.btnStep.addEventListener('click', handleStepClick);
        els.btnReset.addEventListener('click', function () { resetExecution(false); });

        els.btnResetCode.addEventListener('click', function () {
            var k = getActiveCodeKey();
            var tpl = getActiveTemplate();
            codeByModule[k] = tpl;
            editor.setValue(tpl);
            resetExecution(true);
            appendConsole('info', 'Starter template restored.');
        });

        // Search Structure Toggle (Array | Linked List)
        for (var st = 0; st < els.structureBtns.length; st++) {
            els.structureBtns[st].addEventListener('click', function () {
                var nextStruct = this.getAttribute('data-structure');
                if (nextStruct && nextStruct !== searchStructure) {
                    codeByModule[getActiveCodeKey()] = editor.getValue();
                    searchStructure = nextStruct;
                    syncSearchModeBarUI();
                    var k = getActiveCodeKey();
                    els.editorFilename.textContent = getActiveFilename();
                    if (!codeByModule[k]) codeByModule[k] = getActiveTemplate();
                    editor.setValue(codeByModule[k]);
                    resetExecution(true);
                }
            });
        }

        // Binary Search Approach Toggle (Iterative | Recursive)
        for (var ap = 0; ap < els.approachBtns.length; ap++) {
            els.approachBtns[ap].addEventListener('click', function () {
                var nextAp = this.getAttribute('data-approach');
                if (nextAp && nextAp !== searchApproach) {
                    codeByModule[getActiveCodeKey()] = editor.getValue();
                    searchApproach = nextAp;
                    syncSearchModeBarUI();
                    var k = getActiveCodeKey();
                    if (!codeByModule[k]) codeByModule[k] = getActiveTemplate();
                    editor.setValue(codeByModule[k]);
                    resetExecution(true);
                }
            });
        }

        // Speed selector: 0.5x, 1x, 2x
        for (var s = 0; s < els.speedBtns.length; s++) {
            els.speedBtns[s].addEventListener('click', function () {
                for (var k = 0; k < els.speedBtns.length; k++) els.speedBtns[k].classList.remove('active');
                this.classList.add('active');
                player.setSpeed(Number(this.getAttribute('data-speed')) || 1.0);
            });
        }

        // Progressive Hint Popup Modal
        els.btnHintToggle.addEventListener('click', openHintModal);
        els.btnCloseHint.addEventListener('click', closeHintModal);
        els.btnDoneHint.addEventListener('click', closeHintModal);
        els.hintModal.addEventListener('click', function (e) { if (e.target === els.hintModal) closeHintModal(); });

        els.btnNextHint.addEventListener('click', function () {
            var cur = hintsRevealedByModule[currentModule.id] || 0;
            if (cur < currentModule.hints.length) {
                hintsRevealedByModule[currentModule.id] = cur + 1;
                renderHintsUI();
                els.hintModalBody.scrollTop = els.hintModalBody.scrollHeight;
            }
        });

        // Show Memory Addresses Toggle (hidden by default)
        els.toggleHexAddr.checked = false;
        els.toggleHexAddr.addEventListener('change', function () {
            memVis.setShowAddresses(this.checked);
        });

        els.btnClearConsole.addEventListener('click', clearConsole);

        els.btnDismissVictory.addEventListener('click', function () { els.victoryOverlay.classList.add('hidden'); });
        els.btnNextModule.addEventListener('click', function () {
            loadModule(CQ.MODULES[currentModule.number % CQ.MODULES.length].id);
        });

        els.btnHowToPlay.addEventListener('click', openHelpModal);
        els.btnCloseHelp.addEventListener('click', closeHelpModal);
        els.btnGotIt.addEventListener('click', closeHelpModal);
        els.helpModal.addEventListener('click', function (e) { if (e.target === els.helpModal) closeHelpModal(); });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                if (!els.hintModal.classList.contains('hidden')) { closeHintModal(); return; }
                if (!els.helpModal.classList.contains('hidden')) { closeHelpModal(); return; }
            }
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                toggleRunMain();
            } else if (e.key === 'F10') {
                e.preventDefault();
                handleStepClick();
            }
        });
    }

    function bootstrap() {
        initDomRefs();
        drawBrandIcon();

        dungeon = new CQ.DungeonRenderer(els.canvas);
        memVis = new CQ.MemoryVisualizer(els.memoryViewport, els.memStructureChip, els.memSizeInfo);

        player = new CQ.AnimationPlayer({
            onPlayFrame: handlePlayFrame,
            onComplete: evaluateOutcome,
            onCancel: function () {
                memVis.cancelAnimations();
                dungeon.cancelTweens();
            },
            onStateChange: updateRunButtonUI
        });

        editor = new CQ.CSharpEditor({
            textarea: document.getElementById('code-textarea'),
            highlightEl: document.getElementById('editor-highlight'),
            highlightCodeEl: document.getElementById('editor-highlight-code'),
            gutterEl: document.getElementById('editor-gutter'),
            activeLineBar: document.getElementById('active-line-bar'),
            caretLineBar: document.getElementById('caret-line-bar'),
            onChange: function (newCode) {
                codeByModule[getActiveCodeKey()] = newCode;
                if (player && (player.isPlaying || player.hasTrace())) {
                    player.cancelAll();
                    player.loadTrace(null);
                }
                editor.clearActiveLine();
                els.execLineBadge.textContent = 'Edited';
                els.execLineBadge.className = 'line-indicator';
            }
        });

        bindUIEvents();
        loadModule('arrays');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootstrap);
    } else {
        bootstrap();
    }
})(window.CodeQuest);
