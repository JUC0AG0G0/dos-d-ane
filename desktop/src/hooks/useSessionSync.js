import {useCallback, useEffect, useRef, useState} from 'react';
import {createCaptureSampler} from '../capture-sampler.js';
import {alertCopy, createPostureAlerts} from '../posture-alerts.js';
import {colorFor, createSessionRecorder} from '../session-recorder.js';

const SEND_POINTS_KEY = 'dosdane.sendPoints';
const TICK_MS = 5000;

function readSendPoints() {
  try {
    return localStorage.getItem(SEND_POINTS_KEY) !== 'false';
  } catch {
    return true;
  }
}

function eventBody(event) {
  return {
    clientId: event.clientId,
    type: event.type,
    phase: event.phase,
    startedAt: new Date(event.startedAt).toISOString(),
    ...(event.phase === 'end' && {endedAt: new Date(event.endedAt).toISOString()}),
    headAngleAvg: event.angles?.head ?? null,
    trunkAngleAvg: event.angles?.trunk ?? null,
    causes: event.causes,
  };
}

/**
 * Enregistre la session de posture sur le compte, comme le Raspberry Pi :
 * session serveur, alertes (avec rappel Windows), résumés de 5 min et points
 * du squelette. Sans serveur, le suivi et les rappels restent locaux.
 */
export function useSessionSync() {
  const bridge = window.desktop?.analysis;
  const [recording, setRecording] = useState('off'); // off | starting | saved | local
  const [recordingError, setRecordingError] = useState(null);
  const [sync, setSync] = useState({pending: 0, status: 'idle'});
  const [score, setScore] = useState(null);
  const [sendPoints, setSendPointsState] = useState(readSendPoints);
  const live = useRef(null); // {id, paused, recorder, alerts, sampler}
  const sendPointsRef = useRef(sendPoints);

  useEffect(() => {
    if (!bridge) return undefined;
    bridge.sync().then(value => value && setSync(value));
    return bridge.onSync(setSync);
  }, [bridge]);

  const setSendPoints = useCallback(value => {
    sendPointsRef.current = value;
    setSendPointsState(value);
    try {
      localStorage.setItem(SEND_POINTS_KEY, String(value));
    } catch {
      // Stockage indisponible : le choix vaut pour cette session seulement.
    }
  }, []);

  const notify = useCallback(async event => {
    const copy = alertCopy[event.name] ?? alertCopy.LATERAL;
    let body = copy.advice;
    const tip = event.type ? await bridge?.tip(event.type).catch(() => null) : null;
    if (tip?.text) body = `${copy.advice} ${tip.text}`;
    window.desktop?.notify(`Dos d’âne · ${copy.title.toLowerCase()}`, body);
  }, [bridge]);

  const handleEvents = useCallback(events => {
    const id = live.current?.id;
    for (const event of events) {
      if (event.phase === 'start') notify(event);
      if (id && event.type) bridge?.event(id, eventBody(event));
    }
  }, [bridge, notify]);

  const sendSummary = useCallback(summary => {
    if (!summary) return;
    setScore(summary.score);
    const id = live.current?.id;
    if (id) bridge?.summary(id, summary);
  }, [bridge]);

  // Fin de période ou de pause : on clôt les alertes et la période entamée.
  const closePeriod = useCallback(() => {
    const current = live.current;
    if (!current) return;
    const now = Date.now();
    handleEvents(current.alerts.close(now));
    sendSummary(current.recorder.flush(now));
    current.sampler.reset();
  }, [handleEvents, sendSummary]);

  const begin = useCallback(async () => {
    live.current = {
      id: null,
      paused: false,
      recorder: createSessionRecorder(),
      alerts: createPostureAlerts(),
      sampler: createCaptureSampler(),
    };
    setScore(null);
    setRecordingError(null);
    if (!bridge) {
      setRecording('local');
      return;
    }
    const session = live.current;
    setRecording('starting');
    const result = await bridge.begin().catch(() => ({ok: false, offline: true}));
    if (live.current !== session) {
      // Session arrêtée pendant la création : on ferme celle du serveur.
      if (result.ok) bridge.end(result.id);
      return;
    }
    session.id = result.ok ? result.id : null;
    // Pause faite pendant « Connexion au compte… » : on la transmet maintenant.
    if (result.ok && session.paused) bridge.pause(result.id);
    setRecording(result.ok ? 'saved' : 'local');
    setRecordingError(result.ok ? null : {message: result.error ?? null, offline: result.offline === true});
  }, [bridge]);

  const pause = useCallback(() => {
    closePeriod();
    if (!live.current) return;
    live.current.paused = true;
    if (live.current.id) bridge?.pause(live.current.id);
  }, [bridge, closePeriod]);

  const resume = useCallback(() => {
    if (!live.current) return;
    live.current.paused = false;
    if (live.current.id) bridge?.resume(live.current.id);
  }, [bridge]);

  const end = useCallback(() => {
    if (!live.current) return;
    closePeriod();
    if (live.current.id) bridge?.end(live.current.id);
    live.current = null;
    setRecording('off');
    setRecordingError(null);
  }, [bridge, closePeriod]);

  // L'appli quitte ou se déconnecte : dernier résumé, fin des alertes, stop.
  useEffect(() => bridge?.onClosing?.(() => end()), [bridge, end]);

  // Appelé pour chaque image analysée (boucle de suivi, hors rendu React).
  const observe = useCallback((assessment, width, height) => {
    const current = live.current;
    if (!current) return;
    const now = Date.now();
    current.recorder.observe(colorFor(assessment), now);
    sendSummary(current.recorder.tick(now));
    handleEvents(current.alerts.observe(assessment, now));
    if (current.id && sendPointsRef.current) {
      const capture = current.sampler.sample(assessment?.landmarks, width, height, now);
      if (capture) bridge?.capture(current.id, capture);
    }
  }, [bridge, handleEvents, sendSummary]);

  // Résumé de 5 min et score affiché même quand aucune image n'arrive.
  useEffect(() => {
    if (recording === 'off') return undefined;
    const id = setInterval(() => {
      const current = live.current;
      if (!current) return;
      sendSummary(current.recorder.tick(Date.now()));
      const partial = current.recorder.peek();
      if (partial !== null) setScore(partial);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [recording, sendSummary]);

  return {
    recording, recordingError, sync, score, sendPoints, setSendPoints,
    begin, pause, resume, end, observe,
  };
}
