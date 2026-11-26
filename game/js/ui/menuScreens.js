class MenuScreens {
  // Manages title, mission briefing, pause, and debrief screens with mouse-clickable buttons.
  constructor(callbacks, catalog) {
    this.callbacks = callbacks || {};
    this.catalog = catalog || (window.TW && TW.MISSION_CATALOG) || [];
    this.currentMission = null;

    const el = function (id) { return document.getElementById(id); };
    this.refs = {
      title: el('menu'),
      briefing: el('briefing-screen'),
      pause: el('pause-screen'),
      debrief: el('debrief-screen'),

      briefingTag: el('briefing-tag'),
      briefingTitle: el('briefing-title'),
      briefingDesc: el('briefing-desc'),
      briefingMeta: el('briefing-meta'),
      btnBriefingFly: el('btn-briefing-fly'),
      btnBriefingBack: el('btn-briefing-back'),

      btnPauseResume: el('btn-pause-resume'),
      btnPauseRestart: el('btn-pause-restart'),
      btnPauseTitle: el('btn-pause-title'),

      debriefStatus: el('debrief-status'),
      debriefMission: el('debrief-mission'),
      debriefGrade: el('debrief-grade'),
      debriefDetail: el('debrief-detail'),
      btnDebriefRetry: el('btn-debrief-retry'),
      btnDebriefTitle: el('btn-debrief-title'),
    };

    this._syncMissionLabels();
    this._bindEvents();
  }

  setCallbacks(callbacks) {
    this.callbacks = Object.assign({}, this.callbacks, callbacks || {});
  }

  _syncMissionLabels() {
    if (!this.refs.title || !this.catalog.length) return;
    for (let i = 0; i < this.catalog.length; i++) {
      const m = this.catalog[i];
      const btn = this.refs.title.querySelector('[data-mission="' + m.id + '"]');
      if (btn) {
        btn.innerHTML = '<b>Mission ' + m.id + '</b><i>' + m.name + '</i>';
      }
    }
  }

  _bindEvents() {
    const self = this;

    if (this.refs.title) {
      const buttons = this.refs.title.querySelectorAll('.mission-btn');
      buttons.forEach(function (btn) {
        btn.addEventListener('click', function () {
          const id = parseInt(btn.getAttribute('data-mission'), 10) || 0;
          btn.blur();
          if (id === 0) {
            if (typeof self.callbacks.onStartFreeFlight === 'function') {
              self.callbacks.onStartFreeFlight();
            }
          } else {
            if (typeof self.callbacks.onSelectMission === 'function') {
              self.callbacks.onSelectMission(id);
            }
          }
        });
      });
    }

    if (this.refs.btnBriefingFly) {
      this.refs.btnBriefingFly.addEventListener('click', function () {
        self.refs.btnBriefingFly.blur();
        if (typeof self.callbacks.onLaunchMission === 'function') {
          self.callbacks.onLaunchMission(self.currentMission);
        }
      });
    }

    if (this.refs.btnBriefingBack) {
      this.refs.btnBriefingBack.addEventListener('click', function () {
        self.refs.btnBriefingBack.blur();
        self.showTitle();
        if (typeof self.callbacks.onReturnTitle === 'function') {
          self.callbacks.onReturnTitle();
        }
      });
    }

    if (this.refs.btnPauseResume) {
      this.refs.btnPauseResume.addEventListener('click', function () {
        self.refs.btnPauseResume.blur();
        if (typeof self.callbacks.onResume === 'function') {
          self.callbacks.onResume();
        }
      });
    }

    if (this.refs.btnPauseRestart) {
      this.refs.btnPauseRestart.addEventListener('click', function () {
        self.refs.btnPauseRestart.blur();
        if (typeof self.callbacks.onRestart === 'function') {
          self.callbacks.onRestart();
        }
      });
    }

    if (this.refs.btnPauseTitle) {
      this.refs.btnPauseTitle.addEventListener('click', function () {
        self.refs.btnPauseTitle.blur();
        if (typeof self.callbacks.onReturnTitle === 'function') {
          self.callbacks.onReturnTitle();
        }
      });
    }

    if (this.refs.btnDebriefRetry) {
      this.refs.btnDebriefRetry.addEventListener('click', function () {
        self.refs.btnDebriefRetry.blur();
        if (typeof self.callbacks.onRestart === 'function') {
          self.callbacks.onRestart();
        }
      });
    }

    if (this.refs.btnDebriefTitle) {
      this.refs.btnDebriefTitle.addEventListener('click', function () {
        self.refs.btnDebriefTitle.blur();
        if (typeof self.callbacks.onReturnTitle === 'function') {
          self.callbacks.onReturnTitle();
        }
      });
    }
  }

  hideAll() {
    if (this.refs.title) this.refs.title.classList.add('hidden');
    if (this.refs.briefing) this.refs.briefing.classList.add('hidden');
    if (this.refs.pause) this.refs.pause.classList.add('hidden');
    if (this.refs.debrief) this.refs.debrief.classList.add('hidden');
  }

  showTitle() {
    this.hideAll();
    if (this.refs.title) this.refs.title.classList.remove('hidden');
  }

  showBriefing(mission) {
    this.hideAll();
    this.currentMission = mission || null;
    if (!this.refs.briefing || !mission) return;

    if (this.refs.briefingTag) {
      this.refs.briefingTag.textContent = 'MISSION ' + mission.id + ' · FLIGHT BRIEFING';
    }
    if (this.refs.briefingTitle) {
      this.refs.briefingTitle.textContent = mission.name || 'Mission';
    }
    if (this.refs.briefingDesc) {
      this.refs.briefingDesc.textContent = mission.briefing || '';
    }
    if (this.refs.briefingMeta) {
      const items = [
        'START FUEL: ' + (mission.fuelStart !== undefined ? mission.fuelStart : 100) + '%',
        'TIME LIMIT: ' + (mission.timeLimit ? mission.timeLimit + ' s' : 'None'),
      ];
      if (mission.type === 'ringCourse') items.push('TARGET: 8 Golden Rings');
      else if (mission.type === 'supplyDrop') items.push('DROP: B key / Space (>40 m)');
      else if (mission.type === 'islandHop') items.push('DESTINATION: Hill Strip (2.5 km E)');
      this.refs.briefingMeta.innerHTML = items.map(function (t) { return '<span>' + t + '</span>'; }).join('');
    }
    this.refs.briefing.classList.remove('hidden');
  }

  showPause() {
    this.hideAll();
    if (this.refs.pause) this.refs.pause.classList.remove('hidden');
  }

  showDebrief(result) {
    this.hideAll();
    if (!this.refs.debrief) return;
    const res = result || { success: false, grade: 'F', detail: 'Mission ended', missionName: '' };

    if (this.refs.debriefStatus) {
      this.refs.debriefStatus.textContent = res.success ? 'MISSION COMPLETE' : 'MISSION FAILED';
      this.refs.debriefStatus.classList.toggle('success', !!res.success);
      this.refs.debriefStatus.classList.toggle('failed', !res.success);
    }
    if (this.refs.debriefMission) {
      this.refs.debriefMission.textContent = res.missionName || '';
    }
    if (this.refs.debriefGrade) {
      this.refs.debriefGrade.textContent = 'GRADE ' + (res.grade || (res.success ? 'B' : 'F'));
      this.refs.debriefGrade.classList.toggle('failed', !res.success);
    }
    if (this.refs.debriefDetail) {
      this.refs.debriefDetail.textContent = res.summaryLine || res.detail || '';
    }
    this.refs.debrief.classList.remove('hidden');
  }
}

window.TW = window.TW || {};
TW.MenuScreens = MenuScreens;
