"use strict";

const nameInput = document.querySelector("#display-name");
const nameDisplay = document.querySelector("#name-display");
const footerName = document.querySelector("#footer-name");
const titleInput = document.querySelector("#track-title");
const artistInput = document.querySelector("#track-artist");
const driveVideo = document.querySelector(".drive-visual");
const playButton = document.querySelector("#play-button");
const videoTrackButton = document.querySelector("#video-track-button");
const sampleButton = document.querySelector("#sample-button");
const statusText = document.querySelector("#player-status");
const volumeInput = document.querySelector("#volume");
const volumeLabel = document.querySelector("#volume-label");
const seekInput = document.querySelector("#seek");
const elapsedText = document.querySelector("#elapsed");
const durationText = document.querySelector("#duration");
const playerCard = document.querySelector(".player-card");
const root = document.documentElement;
const lyricsInput = document.querySelector("#lyrics-input");
const lyricsCount = document.querySelector("#lyrics-count");
const lyricsIndex = document.querySelector("#lyrics-index");
const currentLyric = document.querySelector("#current-lyric");
const nextLyric = document.querySelector("#next-lyric");
const lyricProgressBar = document.querySelector("#lyric-progress-bar");
const previousLyricButton = document.querySelector("#previous-lyric");
const nextLyricButton = document.querySelector("#next-lyric-button");
const showLyricsButton = document.querySelector("#show-lyrics");
const instagramInput = document.querySelector("#instagram-handle");
const instagramLink = document.querySelector("#instagram-link");
const instagramPlaceholder = document.querySelector("#instagram-placeholder");
const githubInput = document.querySelector("#github-handle");
const githubLink = document.querySelector("#github-link");
const githubPlaceholder = document.querySelector("#github-placeholder");
const siteSettingsStatus = document.querySelector("#site-settings-status");

let audioContext;
let masterGain;
let synthSource;
let synthGain;
let lyricsRefreshTimer;
let synthElapsed = 0;
let synthStartedAt = 0;
let isPlaying = false;
let selectedAudio = "video";
let lyrics = [];
let lyricsAreTimed = false;
let lastDisplayedLyricIndex = -1;
let autoplayAttempted = false;

const chordRoots = [110, 82.41, 98, 73.42];
const chordIntervals = [1, 1.25, 1.5, 2];
const synthStepDuration = 2.4;
const synthLoopDuration = chordRoots.length * synthStepDuration;
let synthBuffer;

function setName(value) {
  const cleanName = value.trim().slice(0, 28);
  nameDisplay.textContent = cleanName || "you";
  footerName.textContent = (cleanName || "you").toLocaleUpperCase();
  document.title = `${cleanName || "Your"}'s Afterglow`;
}

nameInput.addEventListener("input", () => setName(nameInput.value));

function connectProfile(input, link, placeholder, baseURL, pattern) {
  const updateLink = () => {
    const handle = input.value.trim().replace(/^[@/]+/, "");
    const valid = pattern.test(handle);
    link.hidden = !valid;
    placeholder.hidden = valid;
    if (!valid) {
      link.removeAttribute("href");
      return;
    }
    link.href = `${baseURL}/${encodeURIComponent(handle)}`;
    link.textContent = handle;
  };
  input.addEventListener("input", updateLink);
  updateLink();
}

connectProfile(instagramInput, instagramLink, instagramPlaceholder, "https://www.instagram.com", /^[A-Za-z0-9._]{1,30}$/);
connectProfile(githubInput, githubLink, githubPlaceholder, "https://github.com", /^[A-Za-z0-9-]{1,39}$/);
driveVideo.volume = Number(volumeInput.value) / 100;

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "00:00";
  const safeSeconds = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(safeSeconds / 60)).padStart(2, "0")}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

function setStatus(message) {
  statusText.textContent = message;
}

function setSiteSettingsStatus(message) {
  siteSettingsStatus.textContent = message;
  siteSettingsStatus.hidden = !message;
}

async function attemptSoundtrackAutoplay() {
  if (autoplayAttempted || selectedAudio !== "video") return;
  autoplayAttempted = true;
  driveVideo.volume = Number(volumeInput.value) / 100;
  driveVideo.muted = false;
  try {
    await driveVideo.play();
    if (driveVideo.paused || driveVideo.muted) {
      driveVideo.muted = true;
      updatePlayState(false);
      setStatus("Your browser stopped sound autoplay. Press Play to hear the clip soundtrack.");
      try {
        await driveVideo.play();
      } catch {
        setStatus("The background clip could not start. Reload the page or try another browser.");
      }
      return;
    }
    updatePlayState(true);
    setStatus("Playing the clip and its soundtrack together.");
  } catch (error) {
    driveVideo.muted = true;
    updatePlayState(false);
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      setStatus("Your browser blocked sound autoplay. Press Play to hear the clip soundtrack.");
    } else {
      setStatus(error instanceof Error
        ? `Soundtrack autoplay failed: ${error.message}`
        : "Soundtrack autoplay failed. Press Play to try again.");
    }
    try {
      await driveVideo.play();
    } catch {
      setStatus("The background clip could not start. Reload the page or try another browser.");
    }
  }
}

async function attemptAmbientAutoplay() {
  if (autoplayAttempted || selectedAudio !== "sample") return;
  autoplayAttempted = true;
  driveVideo.muted = true;
  try {
    await ensureAudioGraph();
    if (audioContext.state !== "running") throw new Error("Audio playback is waiting for a Play click.");
    startSynth();
    updatePlayState(true);
    setStatus("Playing the original ambient loop.");
  } catch (error) {
    stopSynth();
    updatePlayState(false);
    setStatus(error instanceof DOMException && error.name === "NotAllowedError"
      ? "Your browser blocked sound autoplay. Press Play to hear the original ambient loop."
      : error instanceof Error
        ? error.message
        : "Sound autoplay failed. Press Play to try again.");
  }
}

async function ensureAudioGraph() {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error("This browser does not support Web Audio.");
    audioContext = new AudioContextClass();
    masterGain = audioContext.createGain();
    masterGain.gain.value = Number(volumeInput.value) / 100;
    masterGain.connect(audioContext.destination);
  }
  if (audioContext.state === "suspended") await audioContext.resume();
}

function updatePlayState(playing) {
  isPlaying = playing;
  playButton.classList.toggle("playing", playing);
  playerCard.classList.toggle("playing", playing);
  playButton.setAttribute("aria-label", playing ? "Pause audio" : "Play audio");
  playButton.setAttribute("aria-pressed", String(playing));
  updateLyricsDisplay();
}

function synthEnvelope(time, duration) {
  if (time < 0 || time >= duration) return 0;
  const attack = Math.pow(0.0001, Math.max(0, (0.18 - time) / 0.18));
  const release = Math.pow(0.0001, Math.max(0, (time - 0.18) / (duration - 0.18)));
  return attack * release;
}

function createSynthBuffer() {
  const sampleRate = audioContext.sampleRate;
  const frameCount = Math.round(synthLoopDuration * sampleRate);
  const buffer = audioContext.createBuffer(1, frameCount, sampleRate);
  const samples = buffer.getChannelData(0);

  for (let frame = 0; frame < frameCount; frame += 1) {
    const time = frame / sampleRate;
    const chordIndex = Math.floor(time / synthStepDuration);
    const chordStart = chordIndex * synthStepDuration;
    const rootNote = chordRoots[chordIndex];
    const chordTime = time - chordStart;
    let sample = 0;

    for (const [index, interval] of chordIntervals.entries()) {
      const phase = 2 * Math.PI * rootNote * interval * chordTime;
      const wave = index === 0
        ? (2 / Math.PI) * Math.asin(Math.sin(phase))
        : Math.sin(phase);
      sample += wave *
        synthEnvelope(chordTime, 2.45) * (index === 0 ? 0.075 : 0.032);
    }

    for (const [offset, duration, frequency, volume] of [
      [0.42, 0.6, rootNote * 2, 0.018],
      [1.16, 0.42, rootNote * 3, 0.013]
    ]) {
      const noteTime = chordTime - offset;
      sample += Math.sin(2 * Math.PI * frequency * noteTime) * synthEnvelope(noteTime, duration) * volume;
    }

    const edgeFade = Math.max(0, Math.min(1, time / 0.02, (synthLoopDuration - time) / 0.02));
    samples[frame] = sample * edgeFade * 0.75;
  }
  return buffer;
}

function startSynth() {
  if (!synthBuffer) synthBuffer = createSynthBuffer();
  const source = audioContext.createBufferSource();
  const gain = audioContext.createGain();
  source.buffer = synthBuffer;
  source.loop = true;
  source.connect(gain);
  gain.connect(masterGain);
  const now = audioContext.currentTime;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(1, now + 0.025);
  source.start(now, synthElapsed % synthLoopDuration);
  synthSource = source;
  synthGain = gain;
  synthStartedAt = now;
  lyricsRefreshTimer = window.setInterval(updateLyricsDisplay, 250);
}

function stopSynth() {
  if (lyricsRefreshTimer !== undefined) {
    clearInterval(lyricsRefreshTimer);
    lyricsRefreshTimer = undefined;
  }
  if (!synthSource || !synthGain) return;

  const source = synthSource;
  const gain = synthGain;
  synthSource = undefined;
  synthGain = undefined;
  const now = audioContext.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(0, now + 0.025);
  source.addEventListener("ended", () => {
    source.disconnect();
    gain.disconnect();
  }, { once: true });
  source.stop(now + 0.03);
}

async function startPlayback() {
  if (selectedAudio === "video") {
    try {
      driveVideo.volume = Number(volumeInput.value) / 100;
      driveVideo.muted = false;
      await driveVideo.play();
      if (driveVideo.paused || driveVideo.muted) throw new Error("The browser did not start audio playback.");
      updatePlayState(true);
      setStatus("Playing the clip soundtrack.");
    } catch (error) {
      driveVideo.muted = true;
      updatePlayState(false);
      setStatus(error instanceof Error ? error.message : "Audio could not start. Press Play to try again.");
    }
    return;
  }

  try {
    await ensureAudioGraph();
    startSynth();
    setStatus("Playing an original, locally generated ambient loop.");
    updatePlayState(true);
  } catch (error) {
    updatePlayState(false);
    setStatus(error instanceof Error ? error.message : "Audio could not start. Try another browser.");
  }
}

function pausePlayback() {
  if (selectedAudio === "video") driveVideo.muted = true;
  else {
    if (audioContext && synthStartedAt) synthElapsed += audioContext.currentTime - synthStartedAt;
    synthStartedAt = 0;
    stopSynth();
  }
  updatePlayState(false);
  setStatus("Paused. Press play whenever you’re ready.");
}

function selectTrack(track, announce = true) {
  if (track !== "sample" && track !== "video") throw new Error("Unsupported track selection.");
  if (isPlaying) pausePlayback();
  stopSynth();
  driveVideo.muted = true;
  selectedAudio = track;
  synthElapsed = 0;
  synthStartedAt = 0;

  if (track === "sample") {
    titleInput.value = "Original loop";
    artistInput.value = "An original after-hours loop";
    seekInput.disabled = true;
    seekInput.value = "0";
    elapsedText.textContent = "00:00";
    durationText.textContent = "LIVE";
    sampleButton.classList.add("selected");
    videoTrackButton.classList.remove("selected");
    if (announce) setStatus("Original loop selected. Press Play to hear it.");
  } else {
    titleInput.value = "Clip soundtrack";
    artistInput.value = "Audio from supplied video";
    seekInput.disabled = !Number.isFinite(driveVideo.duration);
    if (Number.isFinite(driveVideo.duration)) {
      seekInput.value = String((driveVideo.currentTime / driveVideo.duration) * 100);
      durationText.textContent = formatTime(driveVideo.duration);
      elapsedText.textContent = formatTime(driveVideo.currentTime);
    }
    videoTrackButton.classList.add("selected");
    sampleButton.classList.remove("selected");
    if (announce) setStatus("Clip soundtrack selected. Press Play to hear the audio from your video.");
  }
  updatePlayState(false);
}

playButton.addEventListener("click", () => {
  if (isPlaying) pausePlayback();
  else void startPlayback();
});

sampleButton.addEventListener("click", () => selectTrack("sample"));
videoTrackButton.addEventListener("click", () => selectTrack("video"));

driveVideo.addEventListener("loadedmetadata", () => {
  if (selectedAudio !== "video" || !Number.isFinite(driveVideo.duration)) return;
  seekInput.disabled = false;
  durationText.textContent = formatTime(driveVideo.duration);
  void attemptSoundtrackAutoplay();
});
driveVideo.addEventListener("pause", () => {
  if (selectedAudio !== "video" || !isPlaying) return;
  driveVideo.muted = true;
  updatePlayState(false);
  setStatus("The clip paused. Press Play to resume the soundtrack.");
});
driveVideo.addEventListener("timeupdate", () => {
  if (selectedAudio !== "video") return;
  elapsedText.textContent = formatTime(driveVideo.currentTime);
  if (Number.isFinite(driveVideo.duration) && driveVideo.duration > 0) {
    seekInput.value = String((driveVideo.currentTime / driveVideo.duration) * 100);
  }
  updateLyricsDisplay();
});
driveVideo.addEventListener("error", () => {
  setStatus("The supplied video could not be played. Reload the page or try another browser.");
});
seekInput.addEventListener("input", () => {
  if (selectedAudio === "video" && Number.isFinite(driveVideo.duration)) {
    driveVideo.currentTime = (Number(seekInput.value) / 100) * driveVideo.duration;
  }
});

function parseLyrics(text) {
  return text.split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const timed = line.match(/^(\d{1,2}):([0-5]\d)\s*[|–-]\s*(.+)$/);
      return timed
        ? { text: timed[3].trim(), time: Number(timed[1]) * 60 + Number(timed[2]) }
        : { text: line, time: undefined };
    });
}

lyricsInput.addEventListener("input", () => {
  const parsed = parseLyrics(lyricsInput.value);
  lyricsCount.textContent = `${parsed.length} ${parsed.length === 1 ? "LINE" : "LINES"} · NOT SAVED`;
});

showLyricsButton.addEventListener("click", () => {
  const parsed = parseLyrics(lyricsInput.value);
  if (!parsed.length) {
    lyricsCount.textContent = "ADD YOUR WORDS FIRST";
    lyricsInput.focus();
    return;
  }
  lyrics = parsed;
  lyricsAreTimed = parsed.every(line => Number.isFinite(line.time));
  lastDisplayedLyricIndex = -1;
  updateLyricsDisplay();
  lyricsCount.textContent = `${lyrics.length} ${lyrics.length === 1 ? "LINE" : "LINES"} · ${lyricsAreTimed ? "TIMED" : "READY"} · NOT SAVED`;
  showLyricsButton.textContent = "Refresh lyrics mode ↗";
});

function playbackSeconds() {
  if (selectedAudio === "video") return driveVideo.currentTime || 0;
  if (isPlaying && audioContext && synthStartedAt) return synthElapsed + audioContext.currentTime - synthStartedAt;
  return synthElapsed;
}

function activeLyricIndex(seconds) {
  if (!lyrics.length) return 0;
  if (lyricsAreTimed) {
    let active = 0;
    for (let index = 0; index < lyrics.length; index += 1) {
      if (lyrics[index].time <= seconds) active = index;
      else break;
    }
    return active;
  }
  const trackDuration = driveVideo.duration;
  if (selectedAudio === "video" && Number.isFinite(trackDuration) && trackDuration > 0) {
    return Math.min(lyrics.length - 1, Math.floor((seconds / trackDuration) * lyrics.length));
  }
  if (selectedAudio === "sample" && isPlaying) return Math.floor(seconds / 4) % lyrics.length;
  return 0;
}

function updateLyricsDisplay() {
  if (!lyrics.length) {
    currentLyric.textContent = "Your words\nwill live here.";
    nextLyric.textContent = "A line at a time, in your own rhythm.";
    lyricsIndex.textContent = "— / —";
    lyricProgressBar.style.width = "0%";
    lastDisplayedLyricIndex = -1;
    previousLyricButton.disabled = true;
    nextLyricButton.disabled = true;
    return;
  }
  const index = activeLyricIndex(playbackSeconds());
  if (index !== lastDisplayedLyricIndex) {
    currentLyric.textContent = lyrics[index].text;
    nextLyric.textContent = lyrics[(index + 1) % lyrics.length].text;
    lyricsIndex.textContent = `${String(index + 1).padStart(2, "0")} / ${String(lyrics.length).padStart(2, "0")}`;
    lyricProgressBar.style.width = `${((index + 1) / lyrics.length) * 100}%`;
    lastDisplayedLyricIndex = index;
  }
  previousLyricButton.disabled = lyrics.length < 2;
  nextLyricButton.disabled = lyrics.length < 2;
}

previousLyricButton.addEventListener("click", () => {
  if (lyrics.length < 2) return;
  const index = activeLyricIndex(playbackSeconds());
  seekToLyric((index - 1 + lyrics.length) % lyrics.length);
});

nextLyricButton.addEventListener("click", () => {
  if (lyrics.length < 2) return;
  const index = activeLyricIndex(playbackSeconds());
  seekToLyric((index + 1) % lyrics.length);
});

function seekToLyric(index) {
  const trackDuration = driveVideo.duration;
  if (selectedAudio === "video" && Number.isFinite(trackDuration) && trackDuration > 0) {
    const time = lyricsAreTimed
      ? lyrics[index].time
      : (index / lyrics.length) * trackDuration;
    const timePosition = Math.min(time, trackDuration);
    if (selectedAudio === "video") {
      driveVideo.currentTime = timePosition;
    }
  } else {
    synthElapsed = lyricsAreTimed ? lyrics[index].time : index * 4;
    if (isPlaying && audioContext) synthStartedAt = audioContext.currentTime;
  }
  updateLyricsDisplay();
}

volumeInput.addEventListener("input", () => {
  const volume = Number(volumeInput.value);
  volumeLabel.textContent = `${volume}%`;
  root.style.setProperty("--volume", `${volume}%`);
  driveVideo.volume = volume / 100;
  if (masterGain && audioContext) masterGain.gain.setTargetAtTime(volume / 100, audioContext.currentTime, 0.04);
});

async function loadPublicSiteSettings() {
  const config = window.AFTERGLOW_CONFIG || {};
  if (!config.supabaseUrl || !config.supabaseAnonKey) return;
  if (!window.supabase?.createClient) {
    setSiteSettingsStatus("Site settings could not connect to Supabase. Built-in preview settings are shown.");
    return;
  }

  try {
    const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
    const { data, error } = await client
      .from("site_settings")
      .select("display_name, track_choice, instagram_handle, github_handle")
      .eq("id", true)
      .single();
    if (error) throw error;
    if (!data || typeof data.display_name !== "string" ||
        (data.track_choice !== "sample" && data.track_choice !== "video")) {
      throw new Error("The saved site settings are incomplete or invalid.");
    }

    nameInput.value = data.display_name;
    setName(data.display_name);
    instagramInput.value = typeof data.instagram_handle === "string" ? data.instagram_handle : "";
    githubInput.value = typeof data.github_handle === "string" ? data.github_handle : "";
    instagramInput.dispatchEvent(new Event("input"));
    githubInput.dispatchEvent(new Event("input"));
    selectTrack(data.track_choice, false);
    setSiteSettingsStatus("");
  } catch (error) {
    const detail = error instanceof Error ? ` ${error.message}` : "";
    setSiteSettingsStatus(`Site settings could not be loaded.${detail} Built-in preview settings are shown.`);
  }
}

async function initializePage() {
  await loadPublicSiteSettings();
  if (selectedAudio === "sample") {
    void attemptAmbientAutoplay();
  } else if (driveVideo.readyState >= 1 && Number.isFinite(driveVideo.duration)) {
    seekInput.disabled = false;
    durationText.textContent = formatTime(driveVideo.duration);
    void attemptSoundtrackAutoplay();
  }
}

setName(nameInput.value);
void initializePage();
