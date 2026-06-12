/* ============================================================
   Lightweight SCORM 1.2 wrapper
   Finds the LMS API in parent frames / opener, with a safe
   no-op fallback so the module also runs standalone (preview).
   ============================================================ */
var SCORM = (function () {
  var api = null;
  var connected = false;

  function scanForAPI(win) {
    var tries = 0;
    while (win && tries < 10) {
      if (win.API) return win.API;
      if (win.parent && win.parent !== win) { win = win.parent; tries++; continue; }
      break;
    }
    return null;
  }

  function findAPI() {
    var found = scanForAPI(window);
    if (!found && window.opener) found = scanForAPI(window.opener);
    return found;
  }

  return {
    init: function () {
      api = findAPI();
      if (!api) {
        console.info('[SCORM] No LMS API found — running in standalone preview mode.');
        return false;
      }
      connected = (api.LMSInitialize('') === 'true');
      if (connected) {
        // Mark as incomplete the moment the learner opens the quiz
        api.LMSSetValue('cmi.core.lesson_status', 'incomplete');
        api.LMSCommit('');
      }
      return connected;
    },

    set: function (key, value) {
      if (!connected) return;
      try { api.LMSSetValue(key, String(value)); } catch (e) { /* ignore */ }
    },

    get: function (key) {
      if (!connected) return '';
      try { return api.LMSGetValue(key); } catch (e) { return ''; }
    },

    commit: function () {
      if (connected) api.LMSCommit('');
    },

    /* Record one answered question as a SCORM interaction (visible in
       LMS reporting). Silently skipped if the LMS doesn't support it. */
    recordInteraction: function (index, questionId, learnerChoice, correctChoice, isCorrect) {
      if (!connected) return;
      try {
        var p = 'cmi.interactions.' + index;
        api.LMSSetValue(p + '.id', questionId);
        api.LMSSetValue(p + '.type', 'choice');
        api.LMSSetValue(p + '.student_response', String(learnerChoice));
        api.LMSSetValue(p + '.correct_responses.0.pattern', String(correctChoice));
        api.LMSSetValue(p + '.result', isCorrect ? 'correct' : 'wrong');
      } catch (e) { /* optional feature */ }
    },

    /* Final score + pass/fail status */
    finish: function (scorePercent, passed) {
      if (!connected) return;
      try {
        api.LMSSetValue('cmi.core.score.min', '0');
        api.LMSSetValue('cmi.core.score.max', '100');
        api.LMSSetValue('cmi.core.score.raw', String(Math.round(scorePercent)));
        api.LMSSetValue('cmi.core.lesson_status', passed ? 'passed' : 'failed');
        api.LMSCommit('');
      } catch (e) { /* never block the quiz on LMS errors */ }
    },

    terminate: function () {
      if (!connected) return;
      try { api.LMSCommit(''); api.LMSFinish(''); } catch (e) { /* ignore */ }
      connected = false;
    }
  };
})();

window.addEventListener('beforeunload', function () { SCORM.terminate(); });
