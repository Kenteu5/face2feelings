/**
 * ============================================================
 * Face2Feeling — Main Application Script (Phase 1)
 * ============================================================
 *
 * PHASE 1 FEATURES:
 *   1. iPhone-style recording flow (Start → Pause/Stop → Analyze)
 *   2. Real VADER sentiment analysis via Flask backend
 *   3. Reflective feedback based on VADER results
 *   4. Audio emotion is PLACEHOLDER only
 *
 * SYSTEM FLOW:
 *   User starts recording
 *     → Speech-to-Text captures live transcript (EN / TL)
 *     → User stops recording
 *     → User clicks "Analyze"
 *     → Transcript sent to Flask /analyze
 *     → VADER returns compound, pos, neu, neg scores
 *     → Results displayed + reflective feedback generated
 *     → Audio emotion: placeholder (future Teachable Machine)
 *
 * WHY ANALYZE AFTER STOP?
 *   We analyze after recording stops to ensure complete context
 *   and avoid partial or misleading sentiment interpretation.
 *
 * ============================================================
 */

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Lucide icons
  if (window.lucide) {
    lucide.createIcons();
  }

  /* ──────────────────────────────────────────────────────────
     1. HEADER — Scroll shadow & active nav link tracking
     ────────────────────────────────────────────────────────── */
  const header = document.getElementById('header');

  window.addEventListener('scroll', () => {
    header.classList.toggle('scrolled', window.scrollY > 10);
  });

  const sections = document.querySelectorAll('section[id]');
  const navLinks = document.querySelectorAll('.nav-link');

  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const id = entry.target.getAttribute('id');
        navLinks.forEach((link) => {
          link.classList.toggle(
            'active',
            link.getAttribute('href') === `#${id}`
          );
        });
      }
    });
  }, { root: null, rootMargin: '-40% 0px -60% 0px', threshold: 0 });

  sections.forEach((s) => sectionObserver.observe(s));

  /* ──────────────────────────────────────────────────────────
     2. MOBILE NAVIGATION TOGGLE
     ────────────────────────────────────────────────────────── */
  const mobileToggle = document.querySelector('.mobile-toggle');
  const mobileNav = document.getElementById('mobileNav');

  mobileToggle.addEventListener('click', () => {
    const isOpen = mobileNav.classList.toggle('open');
    mobileToggle.setAttribute('aria-expanded', isOpen);
    mobileNav.setAttribute('aria-hidden', !isOpen);
  });

  mobileNav.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      mobileNav.classList.remove('open');
      mobileToggle.setAttribute('aria-expanded', 'false');
      mobileNav.setAttribute('aria-hidden', 'true');
    });
  });

  /* ──────────────────────────────────────────────────────────
     3. STT LANGUAGE SELECTOR
     ────────────────────────────────────────────────────────── */
  let selectedLang = 'en-US';

  document.querySelectorAll('input[name="sttLang"]').forEach((radio) => {
    radio.addEventListener('change', (e) => {
      selectedLang = e.target.value;
      // If recording, restart recognition with new language
      if (recognition && recordingState === 'recording') {
        recognition.stop();
        needsRestart = true;
      }
    });
  });

  /* ──────────────────────────────────────────────────────────
     4. RECORDING STATE MACHINE
     ────────────────────────────────────────────────────────── 
     States: idle → recording → paused → stopped → analyzed
     
     idle:      Start button visible
     recording: Pause + Stop visible, STT active, timer running
     paused:    Resume + Stop visible, STT stopped, timer paused
     stopped:   Analyze + New Recording visible, STT stopped
     analyzed:  Results shown, New Recording visible
  */

  // DOM references
  const micVisualizer = document.getElementById('micVisualizer');
  const micLabel = document.getElementById('micLabel');
  const recordingTimer = document.getElementById('recordingTimer');
  const timerDot = document.getElementById('timerDot');
  const timerText = document.getElementById('timerText');
  const transcriptBox = document.getElementById('transcriptBox');
  const transcriptHint = document.getElementById('transcriptHint');

  // Buttons
  const btnStart = document.getElementById('btnStart');
  const btnPause = document.getElementById('btnPause');
  const btnStop = document.getElementById('btnStop');
  const btnResume = document.getElementById('btnResume');
  const btnAnalyze = document.getElementById('btnAnalyze');
  const btnNewRecording = document.getElementById('btnNewRecording');

  // Result elements
  const sentimentLabel = document.getElementById('sentimentLabel');
  const sentimentBar = document.getElementById('sentimentBar');
  const sentimentConf = document.getElementById('sentimentConf');
  const posLabel = document.getElementById('posLabel');
  const posBar = document.getElementById('posBar');
  const neuLabel = document.getElementById('neuLabel');
  const neuBar = document.getElementById('neuBar');
  const negLabel = document.getElementById('negLabel');
  const negBar = document.getElementById('negBar');
  const awaitingOverlay = document.getElementById('awaitingOverlay');
  const feedbackText = document.getElementById('feedbackText');
  const audioEmotionLabel = document.getElementById('audioEmotionLabel');
  const toneBar = document.getElementById('toneBar');
  const toneConf = document.getElementById('toneConf');
  const alignmentLabel = document.getElementById('alignmentLabel');

  // State
  let recordingState = 'idle'; // idle | recording | paused | stopped | analyzed
  let finalTranscript = '';
  let needsRestart = false;

  // Timer
  let timerInterval = null;
  let timerSeconds = 0;

  function startTimer() {
    timerSeconds = 0;
    timerText.textContent = '00:00';
    recordingTimer.classList.add('visible');
    timerDot.className = 'timer-dot recording';
    timerInterval = setInterval(() => {
      timerSeconds++;
      const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
      const s = String(timerSeconds % 60).padStart(2, '0');
      timerText.textContent = `${m}:${s}`;
    }, 1000);
  }

  function pauseTimer() {
    clearInterval(timerInterval);
    timerDot.className = 'timer-dot paused';
  }

  function resumeTimer() {
    timerDot.className = 'timer-dot recording';
    timerInterval = setInterval(() => {
      timerSeconds++;
      const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
      const s = String(timerSeconds % 60).padStart(2, '0');
      timerText.textContent = `${m}:${s}`;
    }, 1000);
  }

  function stopTimer() {
    clearInterval(timerInterval);
    timerDot.className = 'timer-dot stopped';
  }

  function resetTimer() {
    clearInterval(timerInterval);
    timerSeconds = 0;
    timerText.textContent = '00:00';
    recordingTimer.classList.remove('visible');
    timerDot.className = 'timer-dot';
  }

  /** Show/hide buttons based on state */
  function updateControls(state) {
    recordingState = state;

    // Hide all first
    btnStart.style.display = 'none';
    btnPause.style.display = 'none';
    btnStop.style.display = 'none';
    btnResume.style.display = 'none';
    btnAnalyze.style.display = 'none';
    btnNewRecording.style.display = 'none';

    // Update mic visualizer classes
    micVisualizer.className = 'mic-visualizer';

    switch (state) {
      case 'idle':
        btnStart.style.display = 'inline-flex';
        micLabel.textContent = 'Tap Start Recording to begin';
        resetTimer();
        break;

      case 'recording':
        btnPause.style.display = 'inline-flex';
        btnStop.style.display = 'inline-flex';
        micVisualizer.classList.add('recording');
        micLabel.textContent = selectedLang === 'fil-PH'
          ? 'Nag-rerecord… (Tagalog)'
          : 'Recording… (English)';
        break;

      case 'paused':
        btnResume.style.display = 'inline-flex';
        btnStop.style.display = 'inline-flex';
        micVisualizer.classList.add('paused');
        micLabel.textContent = 'Paused — tap Resume or Stop';
        break;

      case 'stopped':
        btnAnalyze.style.display = 'inline-flex';
        btnNewRecording.style.display = 'inline-flex';
        micVisualizer.classList.add('stopped');
        micLabel.textContent = 'Recording complete — ready to analyze';
        transcriptHint.textContent = 'Tap "Analyze Transcript" to run VADER sentiment analysis.';
        break;

      case 'analyzing':
        micVisualizer.classList.add('analyzing');
        micLabel.textContent = 'Analyzing with VADER…';
        break;

      case 'analyzed':
        btnNewRecording.style.display = 'inline-flex';
        micVisualizer.classList.add('stopped');
        micLabel.textContent = 'Analysis complete';
        transcriptHint.textContent = 'Start a new recording to analyze again.';
        break;
    }

    lucide.createIcons();
  }

  /* ──────────────────────────────────────────────────────────
     5. SPEECH RECOGNITION
     ────────────────────────────────────────────────────────── */
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  let recognition = null;

  if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let interimTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript + ' ';
        } else {
          interimTranscript += transcript;
        }
      }

      // Live transcript display while recording
      transcriptBox.innerHTML = `
        <p>${finalTranscript}</p>
        <p style="color: var(--clr-gray-400); font-style: italic;">${interimTranscript}</p>
      `;
    };

    recognition.onerror = (event) => {
      console.warn('Speech recognition error:', event.error);
      if (event.error === 'not-allowed') {
        transcriptBox.innerHTML = `
          <p class="transcript-placeholder">
            Microphone access was denied. Please allow microphone permissions.
          </p>`;
        updateControls('idle');
      }
    };

    recognition.onend = () => {
      // If language was changed while recording, restart with new lang
      if (needsRestart && recordingState === 'recording') {
        needsRestart = false;
        recognition.lang = selectedLang;
        recognition.start();
        return;
      }

      // If still in recording state but recognition ended (browser limit),
      // restart it to keep continuous capture
      if (recordingState === 'recording') {
        try {
          recognition.lang = selectedLang;
          recognition.start();
        } catch (e) {
          console.warn('Could not restart recognition:', e);
        }
      }
    };
  }

  /* ──────────────────────────────────────────────────────────
     6. BUTTON EVENT HANDLERS
     ────────────────────────────────────────────────────────── */

  // START RECORDING
  btnStart.addEventListener('click', () => {
    if (!SpeechRecognition) {
      transcriptBox.innerHTML = `
        <p class="transcript-placeholder">
          Sorry, your browser does not support speech recognition.
          Please try Chrome or Edge.
        </p>`;
      return;
    }

    // Reset transcript
    finalTranscript = '';
    transcriptBox.innerHTML = `<p class="transcript-placeholder">Listening…</p>`;

    // Reset results
    resetResults();

    // Start recognition
    recognition.lang = selectedLang;
    recognition.start();

    // Update UI
    updateControls('recording');
    startTimer();
  });

  // PAUSE
  btnPause.addEventListener('click', () => {
    if (recognition) {
      recognition.stop();
    }
    updateControls('paused');
    pauseTimer();
  });

  // RESUME
  btnResume.addEventListener('click', () => {
    if (recognition) {
      recognition.lang = selectedLang;
      recognition.start();
    }
    updateControls('recording');
    resumeTimer();
  });

  // STOP
  btnStop.addEventListener('click', () => {
    if (recognition) {
      recognition.stop();
    }
    updateControls('stopped');
    stopTimer();

    console.log('[Face2Feeling] Recording stopped. Final transcript:', finalTranscript.trim());

    // Show the final transcript cleanly (remove interim)
    if (finalTranscript.trim()) {
      transcriptBox.innerHTML = `<p>${finalTranscript.trim()}</p>`;
    } else {
      console.warn('[Face2Feeling] No speech was detected during recording.');
      transcriptBox.innerHTML = `
        <p class="transcript-placeholder">
          No speech was detected. Try recording again.
        </p>`;
    }
  });

  // ANALYZE TRANSCRIPT
  // BUG FIX: Changed fetch URL from '/api/sentiment' to '/analyze'
  // to match the Flask backend route. The mismatch caused a 404,
  // which was caught silently — so no result ever appeared.
  btnAnalyze.addEventListener('click', async () => {
    const text = finalTranscript.trim();
    console.log('[Face2Feeling] Analyze button clicked');
    console.log('[Face2Feeling] Transcript length:', text.length);

    // BUG FIX: Show clear warning if transcript is empty
    if (!text) {
      console.warn('[Face2Feeling] No transcript available for analysis.');
      transcriptBox.innerHTML = `
        <p class="transcript-placeholder">
          No transcript available for analysis. Please record again.
        </p>`;
      micLabel.textContent = 'No transcript available for analysis.';
      updateControls('idle');
      return;
    }

    // Show "Analyzing sentiment…" status to the user
    updateControls('analyzing');
    micLabel.textContent = 'Analyzing sentiment…';
    console.log('[Face2Feeling] Sending transcript to /analyze:', text.substring(0, 80));

    try {
      // BUG FIX: Endpoint changed from '/api/sentiment' to '/analyze'
      const response = await fetch('/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text }),
      });

      console.log('[Face2Feeling] Server response status:', response.status);

      if (!response.ok) {
        const errBody = await response.text();
        console.error('[Face2Feeling] Server error body:', errBody);
        throw new Error(`Server error: ${response.status}`);
      }

      const data = await response.json();
      console.log('[Face2Feeling] VADER result:', data);

      // data = { sentiment, label, compound, pos, neu, neg, scores }
      displayResults(data);
      generateFeedback(data);
      generatePlaceholderAudioEmotion(data);

      // Hide the awaiting overlay
      awaitingOverlay.classList.add('hidden');

      // Show the sentiment result to the user
      micLabel.textContent = `Sentiment Result: ${data.sentiment || data.label}`;
      updateControls('analyzed');
    } catch (error) {
      console.error('[Face2Feeling] VADER analysis failed:', error);
      micLabel.textContent = 'Analysis failed — is the server running?';
      transcriptHint.textContent =
        'Make sure the Flask server is running: python server.py';
      // BUG FIX: Show error in transcript area so user can see it
      transcriptBox.innerHTML = `
        <p>${text}</p>
        <p style="color: var(--clr-danger); margin-top: var(--sp-3); font-size: 0.875rem;">
          ⚠ Could not reach the analysis server. Is it running at localhost:5000?
        </p>`;
      updateControls('stopped');
    }
  });

  // NEW RECORDING
  btnNewRecording.addEventListener('click', () => {
    finalTranscript = '';
    transcriptBox.innerHTML = `
      <p class="transcript-placeholder">
        Your spoken words (English or Tagalog) will appear here…
      </p>`;
    transcriptHint.textContent =
      'Analysis runs after you stop recording — for complete context.';
    resetResults();
    updateControls('idle');
  });

  /* ──────────────────────────────────────────────────────────
     7. DISPLAY VADER RESULTS
     ────────────────────────────────────────────────────────── */

  function displayResults(data) {
    // Overall sentiment
    sentimentLabel.textContent = data.label;
    sentimentLabel.className = 'result-value sentiment-value ' +
      data.label.toLowerCase();

    // Compound bar: map -1..+1 to 0..100%
    const compoundPercent = ((data.compound + 1) / 2 * 100).toFixed(0);
    sentimentBar.style.width = compoundPercent + '%';
    sentimentConf.textContent = `Compound: ${data.compound.toFixed(4)}`;

    // Positive
    posLabel.textContent = (data.pos * 100).toFixed(1) + '%';
    posBar.style.width = (data.pos * 100) + '%';

    // Neutral
    neuLabel.textContent = (data.neu * 100).toFixed(1) + '%';
    neuBar.style.width = (data.neu * 100) + '%';

    // Negative
    negLabel.textContent = (data.neg * 100).toFixed(1) + '%';
    negBar.style.width = (data.neg * 100) + '%';
  }

  function resetResults() {
    sentimentLabel.textContent = '—';
    sentimentLabel.className = 'result-value sentiment-value';
    sentimentBar.style.width = '0%';
    sentimentConf.textContent = 'Compound: —';
    posLabel.textContent = '—';
    posBar.style.width = '0%';
    neuLabel.textContent = '—';
    neuBar.style.width = '0%';
    negLabel.textContent = '—';
    negBar.style.width = '0%';
    awaitingOverlay.classList.remove('hidden');
    feedbackText.textContent =
      'Complete a recording and analyze it to receive personalized reflective feedback.';
    audioEmotionLabel.textContent = '—';
    toneBar.style.width = '0%';
    toneConf.textContent = 'Confidence: —';
    alignmentLabel.innerHTML = '—';
    alignmentLabel.className = 'result-value alignment-value';
  }

  /* ──────────────────────────────────────────────────────────
     8. REFLECTIVE FEEDBACK GENERATION (Rule-based, from VADER)
     ────────────────────────────────────────────────────────── 
     
     Generates calm, therapy-inspired feedback based on the
     VADER compound score and sentiment label.
     
     This is NOT a diagnosis — only gentle reflective prompts.
  */

  function generateFeedback(data) {
    const { compound, label, pos, neg } = data;
    let message = '';

    if (label === 'Positive' && compound >= 0.5) {
      message =
        '"Your words carry a strong sense of positivity and warmth. ' +
        'This emotional clarity is a beautiful sign of genuine well-being. ' +
        'Take a moment to appreciate this feeling."';
    } else if (label === 'Positive') {
      message =
        '"Your words lean positive. There\'s a gentle optimism in what ' +
        'you\'re expressing. Acknowledging these moments of lightness ' +
        'can help sustain them."';
    } else if (label === 'Negative' && compound <= -0.5) {
      message =
        '"Your words suggest you may be carrying something heavy right now. ' +
        'It takes courage to express difficult feelings. Remember that ' +
        'acknowledging pain is the first step toward healing."';
    } else if (label === 'Negative') {
      message =
        '"There\'s some weight in your words. It\'s okay to feel this way — ' +
        'emotions are signals, not sentences. Consider what your feelings ' +
        'might be trying to tell you."';
    } else if (label === 'Neutral' && pos > 0.1 && neg > 0.1) {
      message =
        '"Your words contain a mix of positive and negative elements, ' +
        'yet the overall tone is balanced. This complexity is natural — ' +
        'most real emotions exist in shades, not extremes."';
    } else {
      message =
        '"You seem calm and measured in your expression. This neutral ' +
        'tone can reflect composure or contemplation. A good moment ' +
        'for quiet introspection."';
    }

    feedbackText.textContent = message;
  }

  /* ──────────────────────────────────────────────────────────
     9. PLACEHOLDER: Audio Emotion Detection
     ──────────────────────────────────────────────────────────
     
     Audio emotion detection will be implemented in a future
     phase using Teachable Machine Audio model. For now, we
     generate a placeholder emotion based on the VADER result
     to demonstrate the UI flow.
     
     FUTURE IMPLEMENTATION:
       const modelURL = 'https://teachablemachine.withgoogle.com/models/YOUR_MODEL/';
       const model = await speechCommands.create(
         'BROWSER_FFT', undefined,
         modelURL + 'model.json',
         modelURL + 'metadata.json'
       );
       await model.ensureModelLoaded();
       model.listen(result => {
         const scores = result.scores;
         const labels = model.wordLabels();
         const topIdx = scores.indexOf(Math.max(...scores));
         audioEmotionLabel.textContent = labels[topIdx];
       }, { probabilityThreshold: 0.7 });
  */

  function generatePlaceholderAudioEmotion(data) {
    // Map VADER result to a simulated vocal emotion (placeholder)
    let emotion = 'Neutral';
    let confidence = 50;

    if (data.label === 'Positive' && data.compound >= 0.5) {
      emotion = 'Happy';
      confidence = 72;
    } else if (data.label === 'Positive') {
      emotion = 'Calm';
      confidence = 65;
    } else if (data.label === 'Negative' && data.compound <= -0.5) {
      emotion = 'Sad';
      confidence = 68;
    } else if (data.label === 'Negative') {
      emotion = 'Tense';
      confidence = 58;
    } else {
      emotion = 'Calm';
      confidence = 60;
    }

    audioEmotionLabel.textContent = emotion + ' (simulated)';
    toneBar.style.width = confidence + '%';
    toneConf.textContent = `Confidence: ${confidence}% (placeholder)`;

    // Alignment: compare VADER sentiment with placeholder emotion
    const positiveEmotions = ['Happy', 'Calm'];
    const negativeEmotions = ['Sad', 'Tense', 'Angry', 'Fearful'];

    let aligned = false;
    if (data.label === 'Positive' && positiveEmotions.includes(emotion)) {
      aligned = true;
    } else if (data.label === 'Negative' && negativeEmotions.includes(emotion)) {
      aligned = true;
    } else if (data.label === 'Neutral' && emotion === 'Calm') {
      aligned = true;
    }

    if (aligned) {
      alignmentLabel.innerHTML =
        '<i data-lucide="check-circle" class="icon-sm"></i> Aligned (simulated)';
      alignmentLabel.className = 'result-value alignment-value aligned';
    } else {
      alignmentLabel.innerHTML =
        '<i data-lucide="alert-circle" class="icon-sm"></i> Misaligned (simulated)';
      alignmentLabel.className = 'result-value alignment-value misaligned';
    }

    lucide.createIcons();
  }

  /* ──────────────────────────────────────────────────────────
     10. SMOOTH SCROLL for anchor links
     ────────────────────────────────────────────────────────── */
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const target = document.querySelector(anchor.getAttribute('href'));
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });

  // Initialize in idle state
  updateControls('idle');
});
