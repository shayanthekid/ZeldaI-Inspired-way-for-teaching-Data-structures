/* ==========================================================================
   CodeQuest: C# Data Structures Edition
   Main Application Controller
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    var currentModule = CQ.MODULES[0];
    var codeByModule = {};
    var completedModules = {};
    var runner = null;
    var runTimer = null;
    var isRunning = false;
    var stepDelayMs = 260;

    var dungeon = null;
    var memVis = null;
    var editor = null;

    // DOM elements
    var els = {};

    function initDomRefs() {
        els.brandIcon = document.getElementById('brand-icon');
        els.tabs = document.querySelectorAll('.module-tab');
        els.hudComplexity = document.getElementById('hud-complexity');
        els.hudComplexityVal = document.getElementById('hud-complexity-value');
        els.hudOpsVal = document.getElementById('hud-ops-value');

        // Left pane
        els.missionBadge = document.getElementById('mission-badge');
        els.missionTitle = document.getElementById('mission-title');
        els.missionNarrative = document.getElementById('mission-narrative');
        els.missionObjective = document.getElementById('mission-objective');
        els.checklistEl = document.getElementById('mission-checklist');
        els.checklistProgress = document.getElementById('checklist-progress');
        els.bigoTheoryBadge = document.getElementById('bigo-theoretical-badge');
        els.bigoTheory = document.getElementById('bigo-theoretical');
        els.bigoObserved = document.getElementById('bigo-observed');
        els.bigoExplanation = document.getElementById('bigo-explanation');
        els.statShifts = document.getElementById('stat-shifts');
        els.statHops = document.getElementById('stat-hops');
        els.statRewires = document.getElementById('stat-rewires');
        els.statAllocs = document.getElementById('stat-allocs');
        els.statSteps = document.getElementById('stat-steps');
        els.btnHintToggle = document.getElementById('btn-hint-toggle');
        els.hintChevron = document.getElementById('hint-chevron');
        els.missionHint = document.getElementById('mission-hint');

        // Center pane
        els.canvas = document.getElementById('dungeon-canvas');
        els.stageActionLabel = document.getElementById('stage-action-label');
        els.victoryOverlay = document.getElementById('victory-overlay');
        els.victoryTitle = document.getElementById('victory-title');
        els.victorySubtitle = document.getElementById('victory-subtitle');
        els.victoryBigo = document.getElementById('victory-bigo');
        els.victoryOps = document.getElementById('victory-ops');
        els.btnNextModule = document.getElementById('btn-next-module');
        els.btnDismissVictory = document.getElementById('btn-dismiss-victory');
        els.memoryViewport = document.getElementById('memory-viewport');
        els.memLayoutType = document.getElementById('mem-layout-type');
        els.memSizeInfo = document.getElementById('mem-size-info');
        els.memVarsInfo = document.getElementById('mem-vars-info');

        // Right pane
        els.editorFilename = document.getElementById('editor-filename');
        els.btnRun = document.getElementById('btn-run');
        els.btnStep = document.getElementById('btn-step');
        els.btnReset = document.getElementById('btn-reset');
        els.speedBtns = document.querySelectorAll('.speed-btn');
        els.btnPracticeMode = document.getElementById('btn-practice-mode');
        els.btnRestoreCode = document.getElementById('btn-restore-code');
        els.consoleOutput = document.getElementById('console-output');
        els.execLineBadge = document.getElementById('exec-line-badge');
        els.btnClearConsole = document.getElementById('btn-clear-console');
    }

    function drawBrandIcon() {
        if (!els.brandIcon) return;
        var ctx = els.brandIcon.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, 28, 28);
        CQ.Sprites.drawSprite(ctx, 'sword', 2, 2, 24);
    }

    function stopAutoRun() {
        if (runTimer) {
            clearInterval(runTimer);
            runTimer = null;
        }
        isRunning = false;
        els.btnRun.innerHTML = '<span class="btn-icon">▶</span> Run Main()';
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

    function updateComplexityBadge(label, tone) {
        els.hudComplexityVal.textContent = label || '—';
        els.hudComplexity.classList.remove('complexity-o1', 'complexity-on', 'complexity-mixed', 'complexity-neutral');
        els.hudComplexity.classList.add('complexity-' + (tone || 'neutral'));
    }

    function updateMetricsUI(metrics) {
        if (!metrics) {
            els.hudOpsVal.textContent = '0';
            els.statShifts.textContent = '0';
            els.statHops.textContent = '0';
            els.statRewires.textContent = '0';
            els.statAllocs.textContent = '0';
            els.statSteps.textContent = '0';
            els.bigoObserved.textContent = '—';
            updateComplexityBadge(currentModule.theoreticalBigO, currentModule.complexityClass);
            return;
        }

        els.hudOpsVal.textContent = String(metrics.totalOps);
        els.statShifts.textContent = String(metrics.arrayShifts);
        els.statHops.textContent = String(metrics.pointerHops);
        els.statRewires.textContent = String(metrics.pointerRewires);
        els.statAllocs.textContent = String(metrics.allocations);
        els.statSteps.textContent = String(metrics.stepsExecuted);
        els.bigoObserved.textContent = metrics.complexity || '—';
        updateComplexityBadge(metrics.complexity || currentModule.theoreticalBigO, metrics.complexityTone || 'neutral');
    }

    function renderChecklist(resultsMap) {
        var list = currentModule.checklist;
        var passedCount = 0;
        var html = '';

        for (var i = 0; i < list.length; i++) {
            var item = list[i];
            var status = resultsMap ? resultsMap[item.id] : null; // true | false | null
            if (status === true) passedCount++;
            var cls = status === true ? 'check-pass' : (status === false ? 'check-fail' : 'check-pending');
            var icon = status === true ? '✓' : (status === false ? '✕' : '○');
            html += '<li class="checklist-item ' + cls + '">' +
                '<span class="check-icon">' + icon + '</span>' +
                '<span class="check-label">' + item.label + '</span>' +
            '</li>';
        }

        els.checklistEl.innerHTML = html;
        els.checklistProgress.textContent = passedCount + ' / ' + list.length;
    }

    function loadModule(moduleId) {
        stopAutoRun();
        currentModule = CQ.getModuleById(moduleId);

        // Update active tab
        for (var i = 0; i < els.tabs.length; i++) {
            var tab = els.tabs[i];
            var active = tab.getAttribute('data-module') === currentModule.id;
            tab.classList.toggle('active', active);
            tab.setAttribute('aria-selected', active ? 'true' : 'false');
        }

        // Update Left Pane
        els.missionBadge.textContent = currentModule.badge;
        els.missionTitle.textContent = currentModule.title;
        els.missionNarrative.textContent = currentModule.narrative;
        els.missionObjective.textContent = currentModule.objective;
        els.bigoTheoryBadge.textContent = currentModule.theoreticalBigO;
        els.bigoTheoryBadge.className = 'bigo-tag tag-' + currentModule.complexityClass;
        els.bigoTheory.textContent = currentModule.theoreticalBigO;
        els.bigoExplanation.textContent = currentModule.bigoExplanation;
        els.missionHint.textContent = currentModule.hint;
        els.missionHint.classList.add('hidden');
        els.hintChevron.textContent = '▸';
        els.btnHintToggle.setAttribute('aria-expanded', 'false');

        // Update Editor
        els.editorFilename.textContent = currentModule.fileName;
        if (!codeByModule[currentModule.id]) {
            codeByModule[currentModule.id] = currentModule.starterCode;
        }
        editor.setValue(codeByModule[currentModule.id]);

        // Reset runtime, dungeon, memory, checklist, console
        resetExecution(true);
    }

    function resetExecution(clearLog) {
        stopAutoRun();
        runner = null;
        editor.clearActiveLine();
        els.victoryOverlay.classList.add('hidden');
        els.execLineBadge.textContent = 'IDLE';
        els.execLineBadge.className = 'exec-line-badge';
        els.stageActionLabel.textContent = 'READY — PRESS RUN MAIN() OR STEP';

        dungeon.resetState(currentModule.id);
        memVis.render(currentModule.initialMemory, currentModule);
        updateMetricsUI(null);
        renderChecklist(null);

        if (clearLog) {
            clearConsole();
            appendConsole('info', 'Loaded ' + currentModule.fileName + ' (' + currentModule.title + '). Press Run Main() or Step to execute.');
        } else {
            appendConsole('info', 'Runtime state reset. Ready for next run.');
        }
    }

    function ensureRunner() {
        if (runner && !runner.isDone()) return true;

        // Fresh compile & reset visual stage
        els.victoryOverlay.classList.add('hidden');
        dungeon.resetState(currentModule.id);
        memVis.render(currentModule.initialMemory, currentModule);
        updateMetricsUI(null);
        renderChecklist(null);
        clearConsole();

        var code = editor.getValue();
        codeByModule[currentModule.id] = code;
        runner = CQ.CSharpEngine.createRunner(code, currentModule.id);

        if (runner.compileError) {
            var err = runner.compileError;
            editor.setActiveLine(err.line, true);
            els.execLineBadge.textContent = 'COMPILE ERR L' + err.line;
            els.execLineBadge.className = 'exec-line-badge badge-error';
            els.stageActionLabel.textContent = 'COMPILE ERROR ON LINE ' + err.line;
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
        els.execLineBadge.textContent = isErr ? ('ERR · LINE ' + step.line) : ('LINE ' + step.line);
        els.execLineBadge.className = 'exec-line-badge ' + (isErr ? 'badge-error' : 'badge-running');

        updateMetricsUI(step.metrics);
        memVis.render(step.memoryState, currentModule);
        dungeon.handleStepEvent(step);

        // Log to console
        var logKind = step.kind;
        if (logKind === 'array_shift' || logKind === 'array_write') logKind = 'mutation';
        else if (logKind === 'pointer_write' || logKind === 'pointer_hop' || logKind === 'alloc') logKind = 'pointer';
        else if (logKind === 'game_bridge') logKind = 'bridge';
        else if (logKind === 'complete') logKind = 'summary';

        appendConsole(logKind, step.message, step.kind === 'error' || step.kind === 'complete' ? null : step.stepNumber);
        els.stageActionLabel.textContent = step.message.slice(0, 68);

        if (isErr) {
            stopAutoRun();
            evaluateModuleCompletion(true);
            return;
        }

        if (step.kind === 'complete' || runner.isDone()) {
            stopAutoRun();
            els.execLineBadge.textContent = 'DONE';
            els.execLineBadge.className = 'exec-line-badge badge-done';
            evaluateModuleCompletion(false);
        }
    }

    function evaluateModuleCompletion(hadError) {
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
        appendConsole(
            'summary',
            'Big O Summary → Measured: ' + m.complexity + ' (Theoretical: ' + currentModule.theoreticalBigO + ') | ' +
            'Ops: ' + m.totalOps + ', Shifts: ' + m.arrayShifts + ', Hops: ' + m.pointerHops + ', Rewires: ' + m.pointerRewires
        );

        if (allPassed) {
            completedModules[currentModule.id] = true;
            var statusDot = document.getElementById('status-' + currentModule.id);
            if (statusDot) {
                statusDot.classList.add('done');
                statusDot.textContent = '✓';
                statusDot.title = 'Completed';
            }

            appendConsole('victory', '★ ALL ASSERTIONS PASSED! ' + currentModule.victoryTitle);
            els.stageActionLabel.textContent = '★ QUEST COMPLETE — ' + m.complexity;
            dungeon.triggerVictory();

            // Show Victory Banner after brief celebration beat
            els.victoryTitle.textContent = currentModule.victoryTitle;
            els.victorySubtitle.textContent = currentModule.victorySubtitle;
            els.victoryBigo.textContent = 'BIG O: ' + m.complexity;
            els.victoryBigo.className = 'victory-bigo-badge tag-' + (m.complexityTone || currentModule.complexityClass);
            els.victoryOps.textContent = m.totalOps + ' OPS';

            var nextIdx = (currentModule.number) % CQ.MODULES.length;
            var nextMod = CQ.MODULES[nextIdx];
            els.btnNextModule.textContent = currentModule.number < CQ.MODULES.length
                ? ('Next: ' + nextMod.number + '. ' + nextMod.shortTitle + ' →')
                : 'Replay Module 1 →';

            setTimeout(function () {
                if (runner && runner.isDone()) {
                    els.victoryOverlay.classList.remove('hidden');
                }
            }, 550);
        } else if (!hadError) {
            appendConsole('error', 'Some checklist assertions did not pass. Review the Left Pane checklist and try again!');
            els.stageActionLabel.textContent = 'CHECKLIST INCOMPLETE — CHECK LEFT PANE';
        }
    }

    function toggleRunMain() {
        if (isRunning) {
            stopAutoRun();
            els.stageActionLabel.textContent = 'PAUSED — CLICK STEP OR RUN MAIN()';
            return;
        }

        if (!ensureRunner()) return;

        isRunning = true;
        els.btnRun.innerHTML = '<span class="btn-icon">⏸</span> Pause';
        els.btnRun.classList.add('is-running');

        // Immediately execute first step, then interval
        executeSingleStep();
        if (isRunning && runner && !runner.isDone()) {
            runTimer = setInterval(function () {
                if (!isRunning) return;
                executeSingleStep();
            }, stepDelayMs);
        }
    }

    function bindUIEvents() {
        // Module Tabs
        for (var i = 0; i < els.tabs.length; i++) {
            els.tabs[i].addEventListener('click', function () {
                var id = this.getAttribute('data-module');
                if (id && id !== currentModule.id) {
                    loadModule(id);
                }
            });
        }

        // Action Buttons
        els.btnRun.addEventListener('click', toggleRunMain);
        els.btnStep.addEventListener('click', function () {
            if (isRunning) stopAutoRun();
            executeSingleStep();
        });
        els.btnReset.addEventListener('click', function () {
            resetExecution(false);
        });

        // Speed Buttons
        for (var s = 0; s < els.speedBtns.length; s++) {
            els.speedBtns[s].addEventListener('click', function () {
                for (var k = 0; k < els.speedBtns.length; k++) els.speedBtns[k].classList.remove('active');
                this.classList.add('active');
                stepDelayMs = Number(this.getAttribute('data-speed')) || 260;
                if (isRunning) {
                    clearInterval(runTimer);
                    runTimer = setInterval(function () {
                        if (isRunning) executeSingleStep();
                    }, stepDelayMs);
                }
            });
        }

        // Practice Mode / Restore Starter Template
        els.btnPracticeMode.addEventListener('click', function () {
            codeByModule[currentModule.id] = currentModule.practiceCode;
            editor.setValue(currentModule.practiceCode);
            resetExecution(true);
            appendConsole('info', 'Practice TODO mode enabled — implement the missing C# logic and run!');
        });

        els.btnRestoreCode.addEventListener('click', function () {
            codeByModule[currentModule.id] = currentModule.starterCode;
            editor.setValue(currentModule.starterCode);
            resetExecution(true);
            appendConsole('info', 'Restored starter C# template for ' + currentModule.fileName + '.');
        });

        // Console Clear
        els.btnClearConsole.addEventListener('click', clearConsole);

        // Hint Drawer
        els.btnHintToggle.addEventListener('click', function () {
            var isHidden = els.missionHint.classList.toggle('hidden');
            els.hintChevron.textContent = isHidden ? '▸' : '▾';
            els.btnHintToggle.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
        });

        // Victory Actions
        els.btnDismissVictory.addEventListener('click', function () {
            els.victoryOverlay.classList.add('hidden');
        });
        els.btnNextModule.addEventListener('click', function () {
            var nextIdx = currentModule.number % CQ.MODULES.length;
            loadModule(CQ.MODULES[nextIdx].id);
        });

        // Keyboard Shortcuts
        document.addEventListener('keydown', function (e) {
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
            els.memLayoutType,
            els.memSizeInfo,
            els.memVarsInfo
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
