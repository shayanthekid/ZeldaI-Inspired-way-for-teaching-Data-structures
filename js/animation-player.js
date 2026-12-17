/* ==========================================================================
   CodeQuest: C# Data Structures Edition (V2.5)
   Promise-Based Record-and-Tween Animation Queue Player
   Decouples C# execution from smooth VisuAlgo visual transitions
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    var BASE_TWEEN_MS = 460; // 350ms–600ms VisuAlgo sweet spot at 1x speed

    function AnimationPlayer(callbacks) {
        this.cb = callbacks || {};
        this.frames = [];
        this.result = null;
        this.cursor = 0;
        this.speed = 1.0; // 0.5 | 1 | 2
        this.isPlaying = false;
        this.isBusy = false;
        this._token = { cancelled: false };
        this._pauseTimer = null;
    }

    AnimationPlayer.prototype.setSpeed = function (multiplier) {
        this.speed = multiplier || 1.0;
    };

    AnimationPlayer.prototype.hasTrace = function () {
        return this.frames && this.frames.length > 0;
    };

    AnimationPlayer.prototype.isFinished = function () {
        return this.hasTrace() && this.cursor >= this.frames.length;
    };

    AnimationPlayer.prototype.loadTrace = function (trace) {
        this.cancelAll();
        this.frames = (trace && trace.frames) ? trace.frames : [];
        this.result = trace ? trace.result : null;
        this.cursor = 0;
    };

    AnimationPlayer.prototype.cancelAll = function () {
        this._token.cancelled = true;
        this._token = { cancelled: false };
        this.isPlaying = false;
        this.isBusy = false;
        if (this._pauseTimer) {
            clearTimeout(this._pauseTimer);
            this._pauseTimer = null;
        }
        if (this.cb.onCancel) this.cb.onCancel();
        if (this.cb.onStateChange) this.cb.onStateChange({ isPlaying: false, isBusy: false });
    };

    AnimationPlayer.prototype.pause = function () {
        this.isPlaying = false;
        if (this._pauseTimer) {
            clearTimeout(this._pauseTimer);
            this._pauseTimer = null;
        }
        if (this.cb.onStateChange) this.cb.onStateChange({ isPlaying: false, isBusy: this.isBusy });
    };

    AnimationPlayer.prototype._sleep = function (ms, token) {
        var self = this;
        return new Promise(function (resolve) {
            if (token.cancelled || ms <= 0) { resolve(); return; }
            self._pauseTimer = setTimeout(function () {
                self._pauseTimer = null;
                resolve();
            }, ms);
        });
    };

    AnimationPlayer.prototype.stepOnce = function () {
        var self = this;
        if (this.isBusy || this.isFinished() || !this.hasTrace()) {
            return Promise.resolve(false);
        }

        var token = this._token;
        var frame = this.frames[this.cursor];
        this.cursor++;
        this.isBusy = true;

        var weight = frame.weight || 1.0;
        var durationMs = Math.round((BASE_TWEEN_MS * weight) / this.speed);

        if (this.cb.onStateChange) {
            this.cb.onStateChange({ isPlaying: this.isPlaying, isBusy: true, frame: frame });
        }

        var p = this.cb.onPlayFrame
            ? this.cb.onPlayFrame(frame, durationMs, token)
            : Promise.resolve();

        return Promise.resolve(p).then(function () {
            if (token.cancelled) return false;
            self.isBusy = false;

            if (frame.kind === 'error') {
                self.isPlaying = false;
                if (self.cb.onComplete) self.cb.onComplete(self.result, true);
                if (self.cb.onStateChange) self.cb.onStateChange({ isPlaying: false, isBusy: false });
                return false;
            }

            if (self.cursor >= self.frames.length || frame.kind === 'complete') {
                self.isPlaying = false;
                self.cursor = self.frames.length;
                if (self.cb.onComplete) self.cb.onComplete(self.result, false);
                if (self.cb.onStateChange) self.cb.onStateChange({ isPlaying: false, isBusy: false });
                return false;
            }

            if (self.cb.onStateChange) {
                self.cb.onStateChange({ isPlaying: self.isPlaying, isBusy: false });
            }
            return true;
        });
    };

    AnimationPlayer.prototype.play = function () {
        var self = this;
        if (this.isPlaying || this.isFinished() || !this.hasTrace()) return;
        this.isPlaying = true;
        var token = this._token;

        if (this.cb.onStateChange) {
            this.cb.onStateChange({ isPlaying: true, isBusy: this.isBusy });
        }

        function pump() {
            if (!self.isPlaying || token.cancelled || self.isFinished()) {
                self.isPlaying = false;
                if (self.cb.onStateChange) self.cb.onStateChange({ isPlaying: false, isBusy: self.isBusy });
                return;
            }
            self.stepOnce().then(function (hasMore) {
                if (!hasMore || !self.isPlaying || token.cancelled) return;
                var gapMs = Math.round(70 / self.speed);
                return self._sleep(gapMs, token).then(function () {
                    if (self.isPlaying && !token.cancelled) pump();
                });
            });
        }

        pump();
    };

    CQ.AnimationPlayer = AnimationPlayer;
})(window.CodeQuest);
