import { useEffect, useRef, useState } from 'react';
import { ClipPlayer } from '../game/audio/clips';
import type { CommsMessage } from '../shared/events';

const clips = [
  'squelch', 'uplink', 'success', 'warning',
  'voice-low-1', 'voice-low-2', 'voice-search-1', 'voice-search-2', 'voice-urgent-1', 'voice-urgent-2',
];

export function useCompanionAudio(messages: readonly CommsMessage[], missionTime: number | undefined) {
  const player = useRef<ClipPlayer | null>(null);
  const seen = useRef<readonly CommsMessage[]>([]);
  const nextVoice = useRef(0);
  const take = useRef(0);
  const [audible, setAudible] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => () => {
    const audio = player.current;
    player.current = null;
    if (audio) void audio.context.close().catch(() => {});
  }, []);

  useEffect(() => {
    if (seen.current === messages) return;
    const previousId = seen.current.at(-1)?.id;
    seen.current = messages;
    const audio = player.current;
    if (!audible || !audio || missionTime === undefined || audio.context.currentTime < nextVoice.current) return;

    // A newly paired phone gets the whole transcript. Only voice recent arrivals.
    const newMessages = messages.slice(messages.findIndex((message) => message.id === previousId) + 1);
    const intercept = newMessages.reverse().find((message) => message.from === 'intercept' && message.time >= missionTime - 1.5);
    if (!intercept) return;

    const tone = /has visual|close in|seal the exits|prisoner is out/i.test(intercept.text) ? 'urgent'
      : /movement|check it out|man down/i.test(intercept.text) ? 'search' : 'low';
    const variant = take.current++ % 2 + 1;
    nextVoice.current = audio.context.currentTime + 0.95;
    audio.play('squelch', { gain: 0.43, cutoff: 3100 });
    audio.play(`voice-${tone}-${variant}`, { gain: 0.84, cutoff: 1850 }, 0.08);
  }, [audible, messages, missionTime]);

  async function toggle() {
    if (audible) {
      player.current?.mute(true);
      setAudible(false);
      return;
    }
    if (loading) return;
    setLoading(true);
    try {
      const audio = player.current ?? new ClipPlayer();
      player.current = audio;
      await Promise.all([audio.resume(), audio.load(clips)]);
      if (player.current !== audio) return;
      audio.mute(false);
      audio.play('uplink', { gain: 0.52 });
      setAudible(true);
    } catch (error) {
      console.warn('[ghostlink phone audio]', error);
    } finally {
      setLoading(false);
    }
  }

  function hackResult(accepted: boolean) {
    if (audible) player.current?.play(accepted ? 'success' : 'warning', { gain: 0.57 });
  }

  return { audible, loading, toggle, hackResult };
}
