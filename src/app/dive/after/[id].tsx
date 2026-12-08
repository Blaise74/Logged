import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MiniProfile } from '@/components/mini-profile';
import { FishId, VoiceToText } from '@/components/pro-cards';
import { Button, Card, Chip, Field, H2, Muted, s as ui } from '@/components/ui';
import { C, themed } from '@/constants/palette';
import { newId, saveDive } from '@/lib/db';
import { fmtDuration } from '@/lib/dive-math';
import { discard, keep, mediaUri } from '@/lib/media';
import { bestShift, depthAt, exifTakenAt, secondsIntoDive } from '@/lib/photos';
import { lifeList, suggest } from '@/lib/species';
import type { Dive, DivePhoto } from '@/lib/types';
import { useDives } from '@/lib/use-dives';

const CHART_H = 170;
const THUMB = 40;
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export default function AfterDiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { dives, reload } = useDives();
  const d = dives.find((x) => x.id === id);
  const [w, setW] = useState(0);
  const [open, setOpen] = useState<DivePhoto | null>(null);
  const [caption, setCaption] = useState('');
  const [q, setQ] = useState('');
  const [notes, setNotes] = useState<string | null>(null);
  const [problem, setProblem] = useState('');

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const rec = useAudioRecorderState(recorder, 250);
  const player = useAudioPlayer(d?.voiceNote ? { uri: mediaUri(d.voiceNote.file) } : null);
  const play = useAudioPlayerStatus(player);

  const known = useMemo(() => lifeList(dives).map((x) => x.name), [dives]);
  const firstSeen = useMemo(() => {
    const l = lifeList(dives.filter((x) => x.start < (d?.start ?? '')));
    return new Set(l.map((x) => x.name.toLowerCase()));
  }, [dives, d?.start]);

  if (!d) return <View style={{ flex: 1, backgroundColor: 'transparent', padding: 20 }}><Muted>Dive not found.</Muted></View>;

  const save = async (patch: Partial<Dive>) => { await saveDive(db, { ...d, ...patch }); await reload(); };
  const shift = d.photoShiftMin ?? 0;
  const photos = d.photos ?? [];
  const placed = photos.map((p) => ({ p, t: secondsIntoDive(p.takenAt, d, shift) }));
  const maxDepth = Math.max(d.maxDepth, 1);
  const end = d.samples.length ? d.samples[d.samples.length - 1].t || d.durationSec : d.durationSec;
  const X = (t: number) => Math.min(Math.max((t / end) * w - THUMB / 2, 0), w - THUMB);
  const Y = (t: number) => 2 + ((depthAt(d.samples, t) ?? 0) / maxDepth) * (CHART_H - 4);
  const species = d.species ?? [];

  const addPhotos = async () => {
    setProblem('');
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 40, exif: true, quality: 0.85 });
    if (res.canceled) return;
    try {
      const added: DivePhoto[] = res.assets.map((a) => ({ id: newId(), file: keep(a.uri, 'dive-photos'), takenAt: exifTakenAt(a.exif, d.start) }));
      const all = [...photos, ...added];
      // A first batch that misses the dive usually means the camera clock is on another time zone.
      const auto = d.photoShiftMin === undefined ? bestShift(all.map((p) => p.takenAt).filter((x): x is string => !!x), d) : shift;
      await save({ photos: all, photoShiftMin: auto });
    } catch (e) {
      setProblem(`Couldn't save those photos: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const startRec = async () => {
    setProblem('');
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) { setProblem('Logged needs the microphone to record a voice note. You can allow it in Settings.'); return; }
    player.pause();
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
  };
  const stopRec = async () => {
    const dur = Math.round(rec.durationMillis / 1000);
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (!recorder.uri) { setProblem("The recording didn't save. Try again."); return; }
    const file = keep(recorder.uri, 'voice', 'm4a');
    if (d.voiceNote) discard(d.voiceNote.file);
    await save({ voiceNote: { file, durationSec: dur, recordedAt: new Date().toISOString() } });
  };
  const togglePlay = async () => {
    if (play.playing) { player.pause(); return; }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (play.duration && play.currentTime >= play.duration - 0.2) await player.seekTo(0);
    player.play();
  };

  const addSpecies = async (name: string) => {
    const n = name.trim();
    if (!n || species.some((x) => x.toLowerCase() === n.toLowerCase())) { setQ(''); return; }
    setQ('');
    await save({ species: [...species, n] });
  };
  const hits = suggest(q, known).filter((x) => !species.some((y) => y.toLowerCase() === x.toLowerCase()));
  const when = new Date(d.start).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 14 }}
      keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View style={{ gap: 2 }}>
        <Muted>#{d.number ?? '–'} · {d.site ?? 'Unnamed site'} · {when}</Muted>
        <Text style={ui.h1} accessibilityRole="header">Photos and voice notes</Text>
      </View>

      <Card style={{ gap: 10 }}>
        <View style={st.head}><H2>Photo moments</H2><Muted>{photos.length ? `${placed.filter((x) => x.t !== undefined).length} of ${photos.length} on the dive` : 'none yet'}</Muted></View>
        <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: CHART_H + THUMB / 2 }}>
          {w > 0 && (
            <>
              <View style={{ position: 'absolute', top: THUMB / 2, left: 0 }}>
                <MiniProfile samples={d.samples} width={w} height={CHART_H} maxDepth={maxDepth} grid />
              </View>
              {placed.filter((x) => x.t !== undefined).map(({ p, t }) => (
                <Pressable key={p.id} onPress={() => { setOpen(p); setCaption(p.caption ?? ''); }}
                  accessibilityRole="imagebutton" accessibilityLabel={`Photo at ${clock(t!)}, ${(depthAt(d.samples, t!) ?? 0).toFixed(0)} metres`}
                  style={[st.thumbWrap, { left: X(t!), top: Math.max(Y(t!) + THUMB / 2 - THUMB - 6, 0) }]}>
                  <Image source={{ uri: mediaUri(p.file) }} style={st.thumb} contentFit="cover" />
                </Pressable>
              ))}
            </>
          )}
        </View>
        {photos.some((p, i) => placed[i].t === undefined) && (
          <View style={{ gap: 8 }}>
            <Muted>Not during this dive by the camera&apos;s clock. Shift the clock if your camera was on another time zone.</Muted>
            <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
              {placed.filter((x) => x.t === undefined).map(({ p }) => (
                <Pressable key={p.id} onPress={() => { setOpen(p); setCaption(p.caption ?? ''); }} accessibilityRole="imagebutton" accessibilityLabel="Photo outside the dive">
                  <Image source={{ uri: mediaUri(p.file) }} style={[st.thumb, { width: 56, height: 56 }]} contentFit="cover" />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}
        {photos.length > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Muted style={{ flex: 1 }}>Camera clock {shift === 0 ? 'as is' : `${shift > 0 ? '+' : '−'}${fmtDuration(Math.abs(shift) * 60)}`}</Muted>
            <Pressable style={st.step} onPress={() => save({ photoShiftMin: shift - 15 })} accessibilityRole="button" accessibilityLabel="Shift camera clock back 15 minutes"><Text style={st.stepT}>−</Text></Pressable>
            <Pressable style={st.step} onPress={() => save({ photoShiftMin: shift + 15 })} accessibilityRole="button" accessibilityLabel="Shift camera clock forward 15 minutes"><Text style={st.stepT}>+</Text></Pressable>
            <Pressable style={[st.step, { width: 'auto', paddingHorizontal: 12 }]} accessibilityRole="button"
              onPress={() => save({ photoShiftMin: bestShift(photos.map((p) => p.takenAt).filter((x): x is string => !!x), d) })}>
              <Text style={{ color: C.cyan, fontWeight: '600' }}>Line up</Text>
            </Pressable>
          </View>
        )}
        <Button title="Add photos from this dive" onPress={addPhotos} />
        <Muted style={{ fontSize: 12 }}>Photos are placed by the time your camera took them. Logged keeps its own copy.</Muted>
      </Card>

      <Card style={{ gap: 10 }}>
        <View style={st.head}>
          <H2>Voice note</H2>
          <Muted>{d.voiceNote ? `${clock(d.voiceNote.durationSec)} · ${new Date(d.voiceNote.recordedAt).toLocaleDateString()}` : 'say what you saw'}</Muted>
        </View>
        {rec.isRecording ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={[st.dot, { backgroundColor: C.coral }]} />
            <Text style={{ color: C.text, fontSize: 28, fontWeight: '700', flex: 1 }} accessibilityLiveRegion="polite">{clock(rec.durationMillis / 1000)}</Text>
            <View style={{ width: 130 }}><Button title="Stop" onPress={stopRec} /></View>
          </View>
        ) : (
          <>
            {d.voiceNote && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Pressable onPress={togglePlay} style={st.play} accessibilityRole="button" accessibilityLabel={play.playing ? 'Pause voice note' : 'Play voice note'}>
                  <Text style={{ color: C.ink, fontSize: 18, fontWeight: '900' }}>{play.playing ? '❚❚' : '▶'}</Text>
                </Pressable>
                <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: C.cardHi }}>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: C.cyan, width: `${play.duration ? Math.min(100, (play.currentTime / play.duration) * 100) : 0}%` }} />
                </View>
                <Muted>{clock(play.currentTime || 0)}</Muted>
              </View>
            )}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Button title={d.voiceNote ? 'Record again' : 'Record a voice note'} kind={d.voiceNote ? 'ghost' : 'primary'} onPress={startRec} /></View>
              {d.voiceNote && (
                <View style={{ width: 110 }}>
                  <Button title="Delete" kind="ghost" onPress={async () => { player.pause(); discard(d.voiceNote!.file); await save({ voiceNote: undefined }); }} />
                </View>
              )}
            </View>
          </>
        )}
        {d.voiceNote && !rec.isRecording && (
          <VoiceToText audio={d.voiceNote.file} onText={(t) => save({ notes: [d.notes, t].filter(Boolean).join('\n\n') })} />
        )}
        <Muted style={{ fontSize: 12 }}>Record on the boat while it&apos;s fresh, then add what you saw below.</Muted>
      </Card>

      <Card style={{ gap: 10 }}>
        <View style={st.head}><H2>What you saw</H2><Muted>{species.length} species</Muted></View>
        {species.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {species.map((x) => (
              <Pressable key={x} onPress={() => save({ species: species.filter((y) => y !== x) })} style={st.tag}
                accessibilityRole="button" accessibilityLabel={`Remove ${x}`}>
                <Text style={{ color: C.text, fontSize: 14 }}>{x}{!firstSeen.has(x.toLowerCase()) ? '  · new' : ''}</Text>
                <Text style={{ color: C.muted, fontSize: 14 }}>✕</Text>
              </Pressable>
            ))}
          </View>
        )}
        {/* Suggestions sit above the box so the keyboard never hides them. */}
        {q.trim() !== '' && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {hits.map((x) => <Chip key={x} label={`+ ${x}`} on={false} onPress={() => addSpecies(x)} />)}
            {!hits.some((x) => x.toLowerCase() === q.trim().toLowerCase()) && <Chip label={`+ Add "${q.trim()}"`} on={false} onPress={() => addSpecies(q)} />}
          </View>
        )}
        <Field label="Add a species" value={q} onChange={setQ} placeholder="e.g. turtle" />
        <Field label="Notes" value={notes ?? d.notes ?? ''} onChange={setNotes} multiline placeholder="Current, visibility, anything worth remembering" />
        {notes !== null && notes !== (d.notes ?? '') && (
          <Button title="Save notes" onPress={async () => { await save({ notes: notes.trim() || undefined }); setNotes(null); }} />
        )}
      </Card>

      {problem ? <Text style={{ color: C.coral, fontSize: 15 }}>{problem}</Text> : null}

      <Modal visible={!!open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(null)}>
        {open && (() => {
          const t = secondsIntoDive(open.takenAt, d, shift);
          return (
            <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
              <Image source={{ uri: mediaUri(open.file) }} style={{ width: '100%', aspectRatio: 1, borderRadius: 16 }} contentFit="contain" accessibilityLabel={open.caption || 'Dive photo'} />
              <Muted>
                {t !== undefined ? `${clock(t)} into the dive at ${(depthAt(d.samples, t) ?? 0).toFixed(1)} m` : open.takenAt ? `Taken ${new Date(open.takenAt).toLocaleString()}` : 'No time in this photo'}
              </Muted>
              <Field label="Caption" value={caption} onChange={setCaption} placeholder="e.g. Turtle on the wall" />
              <FishId photo={open.file} region={[d.site, d.log?.country].filter(Boolean).join(', ') || undefined} have={species} onAdd={(n) => addSpecies(n)} />
              <Button title="Done" onPress={async () => {
                await save({ photos: photos.map((p) => (p.id === open.id ? { ...p, caption: caption.trim() || undefined } : p)) });
                setOpen(null);
              }} />
              <Button title="Remove photo" kind="ghost" onPress={async () => {
                discard(open.file);
                await save({ photos: photos.filter((p) => p.id !== open.id) });
                setOpen(null);
              }} />
            </ScrollView>
          );
        })()}
      </Modal>
    </ScrollView>
  );
}

const st = themed(() => StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  thumbWrap: { position: 'absolute', borderRadius: 8, borderWidth: 2, borderColor: C.text, overflow: 'hidden' },
  thumb: { width: THUMB - 4, height: THUMB - 4, borderRadius: 6 },
  step: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
  stepT: { color: C.text, fontSize: 22, fontWeight: '600' },
  dot: { width: 14, height: 14, borderRadius: 7 },
  play: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.cyan, alignItems: 'center', justifyContent: 'center' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, minHeight: 40, borderRadius: 20, backgroundColor: C.cardHi },
}));
