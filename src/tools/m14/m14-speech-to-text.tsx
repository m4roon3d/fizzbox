import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { decodeTo16kMono, transcribeAudio, type DownloadProgress } from '../../engines/ai-client';
import { isModelCached, WHISPER_MODEL } from '../../engines/engine-assets';
import { chunksToCues, serializeSubtitles, type Cue } from '../../engines/subtitles';
import { baseName, Btn, CopyBtn, DownloadBtn, DownloadNote, Field, FileDrop, formatMb, Notice, Panel, Progress, Segmented, saveData, useInitialFile } from './m14-kit';

const LANGUAGES: Array<[string, string]> = [
  ['', 'Detect automatically'],
  ['english', 'English'],
  ['hindi', 'Hindi'],
  ['kannada', 'Kannada'],
  ['tamil', 'Tamil'],
  ['telugu', 'Telugu'],
  ['malayalam', 'Malayalam'],
  ['marathi', 'Marathi'],
  ['bengali', 'Bengali'],
  ['gujarati', 'Gujarati'],
  ['punjabi', 'Punjabi'],
  ['urdu', 'Urdu'],
  ['spanish', 'Spanish'],
  ['french', 'French'],
  ['german', 'German'],
  ['portuguese', 'Portuguese'],
  ['russian', 'Russian'],
  ['japanese', 'Japanese'],
  ['korean', 'Korean'],
  ['chinese', 'Chinese'],
  ['arabic', 'Arabic'],
  ['indonesian', 'Indonesian'],
  ['vietnamese', 'Vietnamese'],
  ['dutch', 'Dutch'],
  ['polish', 'Polish']
];

export default function SpeechToText({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const [file, setFile] = useState<File | null>(null);
  const [language, setLanguage] = useState('');
  const [task, setTask] = useState<'transcribe' | 'translate'>('transcribe');
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState('');
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [text, setText] = useState('');
  const [cues, setCues] = useState<Cue[]>([]);
  const [error, setError] = useState('');
  const [cached, setCached] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const started = useRef(0);

  useEffect(() => {
    void isModelCached(WHISPER_MODEL).then(setCached);
  }, []);
  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setElapsed(Math.round((Date.now() - started.current) / 1000)), 500);
    return () => clearInterval(t);
  }, [recording]);

  const pick = (f: File) => {
    setFile(f);
    setText('');
    setCues([]);
    setError('');
  };
  useInitialFile(initialFile, onClearInitialFile, pick);

  const startRecording = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const parts: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = rec.mimeType || 'audio/webm';
        pick(new File(parts, `recording-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.${type.includes('mp4') ? 'm4a' : 'webm'}`, { type }));
        setRecording(false);
      };
      recorder.current = rec;
      started.current = Date.now();
      setElapsed(0);
      rec.start();
      setRecording(true);
    } catch {
      setError('fizzbox. couldn\'t use the microphone. Allow microphone access for this site or app, then try again.');
    }
  };

  const run = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    setText('');
    setCues([]);
    try {
      setPhase('Reading the audio');
      const { samples, seconds } = await decodeTo16kMono(file);
      if (seconds < 0.3) throw new Error('This file has no audio long enough to transcribe');
      setPhase(cached ? `Transcribing ${formatDuration(seconds)} of audio` : 'Getting the speech model ready');
      const out = await transcribeAudio(
        samples,
        { language: language || undefined, task, timestamps: true },
        (p) => {
          setProgress(p);
          if (p.total && p.loaded >= p.total) setPhase(`Transcribing ${formatDuration(seconds)} of audio`);
        }
      );
      setCached(true);
      setText(out.text.trim());
      setCues(chunksToCues(out.chunks ?? [], seconds));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(/decode/i.test(msg) ? 'This browser can\'t read the audio in that file. Try an MP3, WAV or M4A.' : `${msg}.`);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const downloading = progress && progress.total > 0 && progress.loaded < progress.total;
  const stem = baseName(file?.name ?? 'transcript');

  return (
    <div className="space-y-4" data-testid="speech-to-text">
      <Panel title="Audio or video">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-stretch">
          <FileDrop accept="audio/*,video/*,.m4a,.mp3,.wav,.ogg,.flac,.webm,.mp4" onFiles={(f) => pick(f[0])} label="Choose a recording" hint="Voice notes, meetings, lectures, videos." testId="stt-pick" />
          <div className="flex flex-col items-center justify-center gap-2 p-4 fz-surface">
            {recording ? (
              <Btn primary onClick={() => recorder.current?.stop()}>
                <Square className="w-4 h-4" aria-hidden="true" /> Stop ({formatDuration(elapsed)})
              </Btn>
            ) : (
              <Btn onClick={() => void startRecording()}>
                <Mic className="w-4 h-4" aria-hidden="true" /> Record
              </Btn>
            )}
          </div>
        </div>
        {file && <p className="text-xs text-[var(--ink-muted)]">{file.name}, {formatMb(file.size)}</p>}
        <div className="flex flex-wrap gap-3 items-end">
          <Field label="Spoken language" htmlFor="stt-lang">
            <select id="stt-lang" className="fz-select" value={language} onChange={(e) => setLanguage(e.target.value)}>
              {LANGUAGES.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </Field>
          <Segmented label="Output" value={task} onChange={setTask} options={[{ id: 'transcribe', label: 'Same language' }, { id: 'translate', label: 'Translate to English' }]} />
          <Btn primary disabled={!file || busy || recording} onClick={() => void run()} testId="stt-run">
            Transcribe
          </Btn>
        </div>
        <DownloadNote mb={WHISPER_MODEL.approxMb} what="the Whisper speech model" cached={cached} />
        {busy && <Progress value={downloading ? progress!.loaded / progress!.total : null} label={downloading ? `Downloading the model, ${formatMb(progress!.loaded)} of ${formatMb(progress!.total)}` : phase} />}
        {busy && !downloading && <p className="text-xs text-[var(--ink-muted)]">Transcribing takes about as long as the recording on a laptop, and longer on a phone. Keep this page open.</p>}
        {error && <Notice tone="error">{error}</Notice>}
      </Panel>
      {(text || cues.length > 0) && (
        <Panel
          title="Transcript"
          actions={
            <>
              <CopyBtn text={text} />
              <DownloadBtn testId="stt-txt" onClick={() => saveData(text + '\n', `${stem}.txt`, 'text/plain')}>TXT</DownloadBtn>
              {cues.length > 0 && <DownloadBtn primary={false} onClick={() => saveData(serializeSubtitles(cues, 'srt'), `${stem}.srt`, 'application/x-subrip')}>SRT</DownloadBtn>}
              {cues.length > 0 && <DownloadBtn primary={false} onClick={() => saveData(serializeSubtitles(cues, 'vtt'), `${stem}.vtt`, 'text/vtt')}>VTT</DownloadBtn>}
            </>
          }
        >
          <textarea aria-label="Transcript" className="fz-input text-sm h-64 leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} data-testid="stt-text" />
          <p className="text-xs text-[var(--ink-muted)]">Whisper base is a small model, so check names and numbers. Subtitle files keep the timings it found.</p>
        </Panel>
      )}
    </div>
  );
}

function formatDuration(s: number): string {
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return m ? `${m}m ${r}s` : `${r}s`;
}
