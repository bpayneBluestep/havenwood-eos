import {forwardRef, useCallback, useEffect, useRef, useState} from 'react'
import type {ForwardedRef, InputHTMLAttributes, TextareaHTMLAttributes} from 'react'
import {transcribeVoiceDictation} from '../api'

const SAMPLE_RATE = 24_000
const MAX_SECONDS = 60

type TextTarget = HTMLInputElement | HTMLTextAreaElement | HTMLElement
type CaretSnapshot =
  | {kind: 'text'; start: number | null; end: number | null}
  | {kind: 'range'; range: Range | null}
type PartialInsertion =
  | {kind: 'text'; target: HTMLInputElement | HTMLTextAreaElement; original: string; start: number; end: number}
  | {kind: 'rich'; target: HTMLElement; node: Text; before: string; after: string}

function getTargetLabel(target: TextTarget | null, label?: string): string {
  if (label?.trim()) return label.trim()
  if (!target) return 'text field'
  const aria = target.getAttribute('aria-label')
  if (aria) return aria
  const describedBy = target.getAttribute('aria-labelledby')
  if (describedBy) {
    const text = describedBy.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ').trim()
    if (text) return text
  }
  const placeholder = target.getAttribute('placeholder')
  if (placeholder) return placeholder
  const labelText = target.closest('label')?.textContent?.trim()
  return labelText || 'text field'
}

function captureCaret(target: TextTarget): CaretSnapshot {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    try {
      return {kind: 'text', start: target.selectionStart, end: target.selectionEnd}
    } catch {
      return {kind: 'text', start: null, end: null}
    }
  }
  const selection = window.getSelection()
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null
  return {kind: 'range', range: range && target.contains(range.commonAncestorContainer) ? range.cloneRange() : null}
}

/** Insert a transcript without replacing the rest of a controlled field. */
export function insertDictatedText(target: TextTarget, text: string, caret: CaretSnapshot): void {
  if (!target.isConnected || !text) return

  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    const value = target.value
    const start = caret.kind === 'text' && caret.start !== null ? caret.start : value.length
    const end = caret.kind === 'text' && caret.end !== null ? caret.end : start
    const inserted = text.trim()
    const prefix = value.slice(0, start)
    const suffix = value.slice(end)
    const separatorBefore = prefix && !/\s$/.test(prefix) ? ' ' : ''
    const separatorAfter = suffix && !/^\s/.test(suffix) ? ' ' : ''
    const nextValue = prefix + separatorBefore + inserted + separatorAfter + suffix
    const nextCaret = (prefix + separatorBefore + inserted).length
    const proto = target instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
    if (setter) setter.call(target, nextValue)
    else target.value = nextValue
    target.dispatchEvent(new Event('input', {bubbles: true}))
    target.focus()
    try { target.setSelectionRange(nextCaret, nextCaret) } catch { /* Some input types do not support selection. */ }
    return
  }

  const selection = window.getSelection()
  if (!selection) return
  let range = caret.kind === 'range' && caret.range ? caret.range.cloneRange() : null
  if (!range || !target.contains(range.commonAncestorContainer)) {
    range = document.createRange()
    range.selectNodeContents(target)
    range.collapse(false)
  }
  const before = document.createRange()
  before.selectNodeContents(target)
  before.setEnd(range.startContainer, range.startOffset)
  const after = document.createRange()
  after.selectNodeContents(target)
  after.setStart(range.endContainer, range.endOffset)
  const prefix = before.toString()
  const suffix = after.toString()
  const inserted = text.trim()
  const separatorBefore = prefix && !/\s$/.test(prefix) ? ' ' : ''
  const separatorAfter = suffix && !/^\s/.test(suffix) ? ' ' : ''
  range.deleteContents()
  const node = document.createTextNode(separatorBefore + inserted + separatorAfter)
  range.insertNode(node)
  range.setStartAfter(node)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
  target.focus()
  const inputEvent = typeof InputEvent === 'undefined'
    ? new Event('input', {bubbles: true})
    : new InputEvent('input', {bubbles: true, inputType: 'insertText', data: text})
  target.dispatchEvent(inputEvent)
}

/** Replace the partial transcript while the model streams its response. */
export function replaceDictatedText(target: TextTarget, text: string, caret: CaretSnapshot, current: PartialInsertion | null): PartialInsertion {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    const start = caret.kind === 'text' && caret.start !== null ? caret.start : target.value.length
    const end = caret.kind === 'text' && caret.end !== null ? caret.end : start
    const insertion = current?.kind === 'text' && current.target === target
      ? current
      : {kind:'text' as const,target,original:target.value,start,end}
    const prefix = insertion.original.slice(0, insertion.start)
    const suffix = insertion.original.slice(insertion.end)
    const before = prefix && !/\s$/.test(prefix) ? ' ' : ''
    const after = suffix && !/^\s/.test(suffix) ? ' ' : ''
    const nextValue = prefix + before + text + after + suffix
    const nextCaret = (prefix + before + text).length
    const proto = target instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
    if (setter) setter.call(target, nextValue)
    else target.value = nextValue
    target.dispatchEvent(new Event('input', {bubbles:true}))
    target.focus()
    try { target.setSelectionRange(nextCaret, nextCaret) } catch { /* Some input types do not support selection. */ }
    return insertion
  }

  let insertion = current?.kind === 'rich' && current.target === target && current.node.isConnected ? current : null
  if (!insertion) {
    let range = caret.kind === 'range' && caret.range ? caret.range.cloneRange() : null
    if (!range || !target.contains(range.commonAncestorContainer)) {
      range = document.createRange()
      range.selectNodeContents(target)
      range.collapse(false)
    }
    const beforeRange = document.createRange()
    beforeRange.selectNodeContents(target)
    beforeRange.setEnd(range.startContainer, range.startOffset)
    const afterRange = document.createRange()
    afterRange.selectNodeContents(target)
    afterRange.setStart(range.endContainer, range.endOffset)
    const prefix = beforeRange.toString()
    const suffix = afterRange.toString()
    const before = prefix && !/\s$/.test(prefix) ? ' ' : ''
    const after = suffix && !/^\s/.test(suffix) ? ' ' : ''
    range.deleteContents()
    const node = document.createTextNode('')
    range.insertNode(node)
    insertion = {kind:'rich',target,node,before,after}
  }
  insertion.node.nodeValue = insertion.before + text + insertion.after
  const selection = window.getSelection()
  if (selection) {
    const range = document.createRange()
    range.setStart(insertion.node, (insertion.before + text).length)
    range.collapse(true)
    selection.removeAllRanges()
    selection.addRange(range)
  }
  target.focus()
  target.dispatchEvent(new Event('input', {bubbles:true}))
  return insertion
}

function setRef<T>(ref: ForwardedRef<T>, value: T | null): void {
  if (typeof ref === 'function') ref(value)
  else if (ref) (ref as {current: T | null}).current = value
}

function chooseRecordingType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return undefined
  for (const type of ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm']) {
    if (MediaRecorder.isTypeSupported(type)) return type
  }
  return undefined
}

async function toPcm16Mono24k(blob: Blob): Promise<ArrayBuffer> {
  const AudioContextClass = window.AudioContext
  const OfflineContextClass = window.OfflineAudioContext
  if (!AudioContextClass || !OfflineContextClass) throw new Error('Audio conversion is not supported in this browser.')

  const audioContext = new AudioContextClass()
  try {
    const decoded = await audioContext.decodeAudioData(await blob.arrayBuffer())
    if (!decoded.duration || decoded.duration > MAX_SECONDS + 0.25) throw new Error('A dictation clip can be up to 60 seconds.')
    const frameCount = Math.max(1, Math.min(MAX_SECONDS * SAMPLE_RATE, Math.ceil(decoded.duration * SAMPLE_RATE)))
    const offline = new OfflineContextClass(1, frameCount, SAMPLE_RATE)
    const source = offline.createBufferSource()
    source.buffer = decoded
    source.connect(offline.destination)
    source.start(0)
    const normalized = await offline.startRendering()
    const samples = normalized.getChannelData(0)
    const output = new ArrayBuffer(samples.length * 2)
    const view = new DataView(output)
    for (let index = 0; index < samples.length; index++) {
      const sample = Math.max(-1, Math.min(1, samples[index]))
      view.setInt16(index * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
    }
    return output
  } finally {
    await audioContext.close().catch(() => undefined)
  }
}

export function VoiceDictationButton({targetRef, label, disabled = false}: {
  targetRef: {current: TextTarget | null}
  label?: string
  disabled?: boolean
}) {
  const [phase, setPhase] = useState<'idle' | 'requesting' | 'recording' | 'processing'>('idle')
  const [error, setError] = useState('')
  const [resolvedLabel, setResolvedLabel] = useState('text field')
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const cancelledRef = useRef(false)
  const caretRef = useRef<CaretSnapshot | null>(null)
  const partialInsertionRef = useRef<PartialInsertion | null>(null)
  const timeoutRef = useRef<number | null>(null)
  const mountedRef = useRef(true)

  const releaseCapture = useCallback(() => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
    timeoutRef.current = null
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null
    recorderRef.current = null
  }, [])

  const finish = useCallback(async (recorder: MediaRecorder) => {
    if (!mountedRef.current || cancelledRef.current) {
      releaseCapture()
      chunksRef.current = []
      return
    }
    setPhase('processing')
    try {
      const blob = new Blob(chunksRef.current, {type: recorder.mimeType || 'audio/webm'})
      chunksRef.current = []
      if (!blob.size) throw new Error('No audio was recorded. Try again or type your text.')
      const pcm = await toPcm16Mono24k(blob)
      const target = targetRef.current
      const caret = caretRef.current
      if (!target?.isConnected || !caret) throw new Error('This field is no longer available. Dictate again in an open field.')
      const transcript = await transcribeVoiceDictation(pcm, partial => {
        if (target.isConnected) partialInsertionRef.current = replaceDictatedText(target, partial, caret, partialInsertionRef.current)
      })
      if (!partialInsertionRef.current && target.isConnected) insertDictatedText(target, transcript, caret)
    } catch (failure) {
      if (mountedRef.current) setError(failure instanceof Error ? failure.message : 'Dictation failed. Type your text or try again.')
    } finally {
      releaseCapture()
      partialInsertionRef.current = null
      caretRef.current = null
      if (mountedRef.current) setPhase('idle')
    }
  }, [releaseCapture, targetRef])

  const cancel = useCallback(() => {
    cancelledRef.current = true
    chunksRef.current = []
    partialInsertionRef.current = null
    caretRef.current = null
    const recorder = recorderRef.current
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    releaseCapture()
    setPhase('idle')
    setError('')
  }, [releaseCapture])

  const stop = useCallback(() => {
    const recorder = recorderRef.current
    if (recorder && recorder.state === 'recording') recorder.stop()
  }, [])

  const start = useCallback(async () => {
    setError('')
    cancelledRef.current = false
    setPhase('requesting')
    const target = targetRef.current
    if (target && !caretRef.current) caretRef.current = captureCaret(target)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setPhase('idle')
      setError('Voice dictation is not supported in this browser. Type your text instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true})
      if (!mountedRef.current) { stream.getTracks().forEach(track => track.stop()); return }
      streamRef.current = stream
      chunksRef.current = []
      const mimeType = chooseRecordingType()
      const recorder = mimeType ? new MediaRecorder(stream, {mimeType}) : new MediaRecorder(stream)
      recorderRef.current = recorder
      recorder.ondataavailable = event => { if (event.data.size) chunksRef.current.push(event.data) }
      recorder.onerror = () => {
        if (mountedRef.current) setError('Recording failed. Try again or type your text.')
        cancelledRef.current = true
        releaseCapture()
        if (mountedRef.current) setPhase('idle')
      }
      recorder.onstop = () => { void finish(recorder) }
      recorder.start()
      setPhase('recording')
      timeoutRef.current = window.setTimeout(stop, (MAX_SECONDS - 0.5) * 1000)
    } catch (failure) {
      releaseCapture()
      setPhase('idle')
      setError(failure instanceof Error && failure.name === 'NotAllowedError'
        ? 'Microphone access was denied. Allow access or type your text.'
        : 'The microphone could not start. Type your text or try again.')
    }
  }, [finish, releaseCapture, stop, targetRef])

  useEffect(() => {
    mountedRef.current = true
    setResolvedLabel(getTargetLabel(targetRef.current, label))
    return () => {
      mountedRef.current = false
      cancelledRef.current = true
      const recorder = recorderRef.current
      if (recorder && recorder.state !== 'inactive') recorder.stop()
      releaseCapture()
    }
  }, [label, releaseCapture, targetRef])

  const fieldLabel = resolvedLabel
  const buttonLabel = phase === 'recording'
    ? `Stop voice dictation for ${fieldLabel}`
    : phase === 'requesting'
      ? `Requesting microphone for ${fieldLabel}`
    : phase === 'processing'
      ? `Transcribing for ${fieldLabel}`
      : `Start voice dictation for ${fieldLabel}`

  return <span className="voice-dictation">
    <button
      type="button"
      className={`voice-dictation__button${phase === 'recording' ? ' voice-dictation__button--recording' : ''}`}
      aria-label={buttonLabel}
      aria-description="Audio is sent to BlueStep's OpenAI service and is not stored by TenK."
      title={phase === 'recording' ? 'Stop recording and transcribe' : "Audio is sent to BlueStep's OpenAI service and is not stored by TenK."}
      disabled={disabled || phase === 'requesting' || phase === 'processing'}
      onPointerDown={() => { const target = targetRef.current; if (target && phase !== 'recording' && phase !== 'processing') caretRef.current = captureCaret(target) }}
      onClick={() => phase === 'recording' ? stop() : void start()}
    >
      {phase === 'recording'
        ? <><svg aria-hidden="true" viewBox="0 0 24 24" focusable="false"><rect x="6" y="6" width="12" height="12" rx="1"/></svg><span aria-hidden="true">Stop</span></>
        : <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false"><path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v4m-4 0h8"/></svg>}
    </button>
    {phase === 'recording' && <button type="button" className="voice-dictation__cancel" onClick={cancel}>Cancel</button>}
    {phase !== 'idle' && <span className="voice-dictation__status" role="status">{phase === 'requesting' ? 'Waiting for microphone access…' : phase === 'recording' ? 'Recording. Audio is sent to BlueStep OpenAI and is not stored.' : 'Transcribing…'}</span>}
    {error && <span className="voice-dictation__error" role="alert">{error}</span>}
  </span>
}

export const VoiceDictationInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & {dictationLabel?: string}>(function VoiceDictationInput({dictationLabel, ...props}, forwardedRef) {
  const targetRef = useRef<HTMLInputElement | null>(null)
  const assign = (node: HTMLInputElement | null) => { targetRef.current = node; setRef(forwardedRef, node) }
  const disabled = !!props.disabled || !!props.readOnly
  return <span className="voice-entry voice-entry--input">
    <input {...props} ref={assign} className={`${props.className || ''} voice-entry__control`.trim()} />
    <VoiceDictationButton targetRef={targetRef} label={dictationLabel} disabled={disabled}/>
  </span>
})

export const VoiceDictationTextarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & {dictationLabel?: string}>(function VoiceDictationTextarea({dictationLabel, ...props}, forwardedRef) {
  const targetRef = useRef<HTMLTextAreaElement | null>(null)
  const assign = (node: HTMLTextAreaElement | null) => { targetRef.current = node; setRef(forwardedRef, node) }
  const disabled = !!props.disabled || !!props.readOnly
  return <span className="voice-entry voice-entry--textarea">
    <textarea {...props} ref={assign} className={`${props.className || ''} voice-entry__control`.trim()} />
    <VoiceDictationButton targetRef={targetRef} label={dictationLabel} disabled={disabled}/>
  </span>
})
