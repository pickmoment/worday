import { useEffect, useRef } from 'react'
import type { WritingSound } from '../domain/types'

// A short, uneven stroke of filtered noise. Vary pressure and pitch between strokes.
function createPen(context: AudioContext) {
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate)
  const samples = noise.getChannelData(0)
  let pressure = 0.7
  for (let i = 0; i < samples.length; i++) {
    if (i % 180 === 0) pressure = 0.25 + Math.random() * 0.75
    samples[i] = (Math.random() * 2 - 1) * pressure
  }

  const active = new Set<AudioBufferSourceNode>()
  function strokeAt(t: number, ink: boolean, touchdown: boolean) {
    const duration = (ink ? 0.105 : 0.055) + Math.random() * 0.055
    const stroke = context.createBufferSource()
    stroke.buffer = noise
    const tone = context.createBiquadFilter()
    tone.type = 'bandpass'
    const volume = context.createGain()
    volume.gain.setValueAtTime(0, t)
    if (ink) {
      // Brief nib contact after a pause, then a quieter glide on successive letters.
      const pitch = 1250 + Math.random() * 550
      tone.frequency.setValueAtTime(touchdown ? 3500 : pitch, t)
      tone.frequency.exponentialRampToValueAtTime(pitch, t + 0.012)
      tone.frequency.exponentialRampToValueAtTime(pitch * 0.65, t + duration)
      tone.Q.value = 1.5
      if (touchdown) volume.gain.linearRampToValueAtTime(0.085, t + 0.003)
      volume.gain.linearRampToValueAtTime(0.045, t + 0.015)
      volume.gain.linearRampToValueAtTime(0.072, t + duration * 0.43)
    } else {
      tone.frequency.setValueAtTime(1650 + Math.random() * 1200, t)
      tone.frequency.linearRampToValueAtTime(900 + Math.random() * 900, t + duration)
      tone.Q.value = 0.85
      volume.gain.linearRampToValueAtTime(0.095, t + 0.008)
      volume.gain.linearRampToValueAtTime(0.035, t + duration * 0.55)
    }
    volume.gain.linearRampToValueAtTime(0, t + duration)
    stroke.connect(tone).connect(volume).connect(context.destination)
    active.add(stroke)
    stroke.onended = () => active.delete(stroke)
    stroke.start(t, Math.random() * 0.8, duration)
  }

  let last = -1
  return (sound: WritingSound, preview: boolean) => {
    if (preview || sound === 'off') active.forEach((node) => node.stop())
    const t = context.currentTime
    if (sound === 'off' || (!preview && t - last < 0.035)) return
    const ink = sound === 'fountain'
    strokeAt(t, ink, preview || t - last > 0.25)
    if (preview) {
      strokeAt(t + 0.13, ink, false)
      strokeAt(t + 0.24, ink, false)
    }
    last = t
  }
}

export function useWritingSound() {
  const pen = useRef<{ context: AudioContext; write: ReturnType<typeof createPen> } | null>(null)
  useEffect(
    () => () => {
      const audio = pen.current
      pen.current = null
      if (audio) void audio.context.close().catch(() => {})
    },
    [],
  )

  return (sound: WritingSound, preview = false) => {
    if (!window.AudioContext || (sound === 'off' && !pen.current)) return
    try {
      if (!pen.current) {
        const context = new AudioContext()
        pen.current = { context, write: createPen(context) }
      }
      const { context, write } = pen.current
      if (context.state === 'suspended') void context.resume().catch(() => {})
      write(sound, preview)
    } catch {
      // Audio may be unavailable. Writing must still work.
    }
  }
}
