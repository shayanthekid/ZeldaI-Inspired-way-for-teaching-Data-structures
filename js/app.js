/* ==========================================================================
   CodeQuest: C# Data Structures Edition (V2.0 — Visual & Discovery Overhaul)
   Main Application Controller
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    var currentModule = CQ.MODULES[0];
    var codeByModule = {};
    var hintsRevealedByModule = {};
    var completedModules = {};
    var runner = null;
    var runTimer = null;
    var isRunning = false;
    var stepDelayMs = 240;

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
        els.btnNextModule = document.getElementById('btn-next-module');
        els.btnDismissVictory = document.getElementById('btn-dismiss-victory');
        els.memoryViewport = document.getElementById('memory-viewport');
        els.memStructureChip = document.getElementById('mem-structure-chip');
        els.memSizeInfo = document.getElementById('mem-size-info');
        els.toggleHexAddr = document.getElementById('toggle-hex-addr');

        // Right pane
        els.editorFilename = document.getElementById('editor-filename');
        els.execLineBadge = document.getElementById('exec-line-badge');
        els.btnResetCode = document.getElementById('btn-reset-code');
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

    function stopAutoRun() {
        if (runTimer) {
            clearInterval(runTimer);
            runTimer = null;
        }
        isRunning = false;
        els.btnRun.innerHTML = '<span>▶</span> Run Main()';
        els.btnRun.classList.remove('is-running');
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
            // Neutral state until code runs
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

    function loadModule(moduleId) {
        stopAutoRun();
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

        // Close hint modal on module switch & sync revealed count
        closeHintModal();
        renderHintsUI();

        els.editorFilename.textContent = currentModule.fileName;
        if (!codeByModule[currentModule.id]) {
            codeByModule[currentModule.id] = currentModule.starterCode;
        }
        editor.setValue(codeByModule[currentModule.id]);

        resetExecution(true);
    }

    function resetExecution(clearLog) {
        stopAutoRun();
        runner = null;
        editor.clearActiveLine();
        els.victoryOverlay.classList.add('hidden');
        els.execLineBadge.textContent = 'Ready';
        els.execLineBadge.className = 'line-indicator';

        dungeon.resetState(currentModule.id);
        memVis.render(currentModule.initialMemory);
        updateComplexityUI(null);
        renderChecklist(null);

        if (clearLog) {
            clearConsole();
            appendConsole('info', 'Loaded ' + currentModule.fileName + '. Implement the TODOs and press Run Main() or Step.');
        } else {
            appendConsole('info', 'Execution reset.');
        }
    }

    function ensureRunner() {
        if (runner && !runner.isDone()) return true;

        els.victoryOverlay.classList.add('hidden');
        dungeon.resetState(currentModule.id);
        memVis.render(currentModule.initialMemory);
        updateComplexityUI(null);
        renderChecklist(null);
        clearConsole();

        var code = editor.getValue();
        codeByModule[currentModule.id] = code;
        runner = CQ.CSharpEngine.createRunner(code, currentModule.id);

        if (runner.compileError) {
            var err = runner.compileError;
            editor.setActiveLine(err.line, true);
            els.execLineBadge.textContent = 'Error L' + err.line;
            els.execLineBadge.className = 'line-indicator is-error';
            appendConsole('error', err.kind + ' (Line ' + err.line + '): ' + err.message);
            runner = null;
            return false;
        }

        return true;
    }

    function executeSingleStep() {
        if (!ensureRunner()) {
            stopAutoRun();
            return;
        }

        var res = runner.step();
        if (!res || !res.value) {
            stopAutoRun();
            return;
        }

        var step = res.value;
        var isErr = step.kind === 'error';

        editor.setActiveLine(step.line, isErr);
        els.execLineBadge.textContent = isErr ? ('Error L' + step.line) : ('Line ' + step.line);
        els.execLineBadge.className = 'line-indicator ' + (isErr ? 'is-error' : 'is-running');

        updateComplexityUI(step.metrics);
        memVis.render(step.memoryState);
        dungeon.handleStepEvent(step);

        var logKind = step.kind;
        if (logKind === 'array_shift' || logKind === 'array_write') logKind = 'mutation';
        else if (logKind === 'pointer_write' || logKind === 'pointer_hop' || logKind === 'alloc') logKind = 'pointer';
        else if (logKind === 'game_bridge') logKind = 'bridge';
        else if (logKind === 'complete') logKind = 'summary';

        appendConsole(logKind, step.message, step.kind === 'error' || step.kind === 'complete' ? null : step.stepNumber);

        if (isErr) {
            stopAutoRun();
            evaluateOutcome(true);
            return;
        }

        if (step.kind === 'complete' || runner.isDone()) {
            stopAutoRun();
            els.execLineBadge.textContent = 'Done';
            els.execLineBadge.className = 'line-indicator is-done';
            evaluateOutcome(false);
        }
    }

    function evaluateOutcome(hadError) {
        if (!runner) return;
        var finalRes = runner.getResult();
        var resultsMap = {};
        var allPassed = !hadError;

        for (var i = 0; i < currentModule.checklist.length; i++) {
            var item = currentModule.checklist[i];
            var ok = false;
            if (!hadError) {
                try {
                    ok = !!item.check(finalRes);
                } catch (e) {
                    ok = false;
                }
            }
            resultsMap[item.id] = ok;
            if (!ok) allPassed = false;
        }

        renderChecklist(resultsMap);

        var m = finalRes.metrics;
        updateComplexityUI(m);
        appendConsole('summary', m.takeaway);

        if (allPassed) {
            completedModules[currentModule.id] = true;
            var checkEl = document.getElementById('status-' + currentModule.id);
            if (checkEl) {
                checkEl.classList.add('done');
                checkEl.textContent = '✓';
            }

            appendConsole('victory', '★ Mini Goals complete! ' + currentModule.victoryTitle);
            dungeon.triggerVictory();

            els.victoryTitle.textContent = currentModule.victoryTitle;
            els.victorySubtitle.textContent = m.takeaway;
            els.victoryBigo.textContent = 'Time: ' + m.complexity;
            els.victoryBigo.className = 'victory-pill badge-' + (m.complexityTone || 'o1');
            els.victoryOps.textContent = m.totalOps + ' Ops';

            var nextIdx = currentModule.number % CQ.MODULES.length;
            var nextMod = CQ.MODULES[nextIdx];
            els.btnNextModule.textContent = currentModule.number < CQ.MODULES.length
                ? ('Next: [' + nextMod.number + '] ' + nextMod.shortTitle + ' →')
                : 'Replay [1] Arrays →';

            setTimeout(function () {
                if (runner && runner.isDone()) {
                    els.victoryOverlay.classList.remove('hidden');
                }
            }, 500);
        } else if (!hadError) {
            appendConsole('info', 'Not quite there yet — check the Mini Goals on the left or reveal a hint!');
        }
    }

    function toggleRunMain() {
        if (isRunning) {
            stopAutoRun();
            return;
        }
        if (!ensureRunner()) return;

        isRunning = true;
        els.btnRun.innerHTML = '<span>⏸</span> Pause';
        els.btnRun.classList.add('is-running');

        executeSingleStep();
        if (isRunning && runner && !runner.isDone()) {
            runTimer = setInterval(function () {
                if (!isRunning) return;
                executeSingleStep();
            }, stepDelayMs);
        }
    }

    function openHelpModal() {
        els.helpModal.classList.remove('hidden');
    }

    function closeHelpModal() {
        els.helpModal.classList.add('hidden');
    }

    function bindUIEvents() {
        for (var i = 0; i < els.tabs.length; i++) {
            els.tabs[i].addEventListener('click', function () {
                var id = this.getAttribute('data-module');
                if (id && id !== currentModule.id) loadModule(id);
            });
        }

        els.btnRun.addEventListener('click', toggleRunMain);
        els.btnStep.addEventListener('click', function () {
            if (isRunning) stopAutoRun();
            executeSingleStep();
        });
        els.btnReset.addEventListener('click', function () {
            resetExecution(false);
        });

        els.btnResetCode.addEventListener('click', function () {
            codeByModule[currentModule.id] = currentModule.starterCode;
            editor.setValue(currentModule.starterCode);
            resetExecution(true);
            appendConsole('info', 'Starter template restored.');
        });

        for (var s = 0; s < els.speedBtns.length; s++) {
            els.speedBtns[s].addEventListener('click', function () {
                for (var k = 0; k < els.speedBtns.length; k++) els.speedBtns[k].classList.remove('active');
                this.classList.add('active');
                stepDelayMs = Number(this.getAttribute('data-speed')) || 240;
                if (isRunning) {
                    clearInterval(runTimer);
                    runTimer = setInterval(function () {
                        if (isRunning) executeSingleStep();
                    }, stepDelayMs);
                }
            });
        }

        // Progressive Hint Popup Modal
        els.btnHintToggle.addEventListener('click', openHintModal);
        els.btnCloseHint.addEventListener('click', closeHintModal);
        els.btnDoneHint.addEventListener('click', closeHintModal);
        els.hintModal.addEventListener('click', function (e) {
            if (e.target === els.hintModal) closeHintModal();
        });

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

        // Console Clear
        els.btnClearConsole.addEventListener('click', clearConsole);

        // Victory Overlay
        els.btnDismissVictory.addEventListener('click', function () {
            els.victoryOverlay.classList.add('hidden');
        });
        els.btnNextModule.addEventListener('click', function () {
            var nextIdx = currentModule.number % CQ.MODULES.length;
            loadModule(CQ.MODULES[nextIdx].id);
        });

        // How to Play Modal
        els.btnHowToPlay.addEventListener('click', openHelpModal);
        els.btnCloseHelp.addEventListener('click', closeHelpModal);
        els.btnGotIt.addEventListener('click', closeHelpModal);
        els.helpModal.addEventListener('click', function (e) {
            if (e.target === els.helpModal) closeHelpModal();
        });

        // Keyboard shortcuts
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                if (!els.hintModal.classList.contains('hidden')) {
                    closeHintModal();
                    return;
                }
                if (!els.helpModal.classList.contains('hidden')) {
                    closeHelpModal();
                    return;
                }
            }
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                toggleRunMain();
            } else if (e.key === 'F10') {
                e.preventDefault();
                if (isRunning) stopAutoRun();
                executeSingleStep();
            }
        });
    }

    function bootstrap() {
        initDomRefs();
        drawBrandIcon();

        dungeon = new CQ.DungeonRenderer(els.canvas);
        memVis = new CQ.MemoryVisualizer(
            els.memoryViewport,
            els.memStructureChip,
            els.memSizeInfo
        );
        editor = new CQ.CSharpEditor({
            textarea: document.getElementById('code-textarea'),
            highlightEl: document.getElementById('editor-highlight'),
            highlightCodeEl: document.getElementById('editor-highlight-code'),
            gutterEl: document.getElementById('editor-gutter'),
            activeLineBar: document.getElementById('active-line-bar'),
            onChange: function (newCode) {
                codeByModule[currentModule.id] = newCode;
                if (runner && !isRunning) {
                    runner = null;
                    editor.clearActiveLine();
                }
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
