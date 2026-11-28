import AsyncStorage from '@react-native-async-storage/async-storage';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, AppState, FlatList, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, Share, StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { chatKey, createChat, readCabinet, readCachedSession, type ChatDetails, type ChatRecord } from './cabinet';
import { pickAndUpload } from './materialUpload';
import {
  activityTime, initialActivity, initialPomodoro, phaseDuration, remainingInterval,
  togglePomodoro, validActivity, validMinutes, validPomodoro,
} from './timers';

type Message = { role: 'student' | 'tutor'; text: string; request_id?: string };
type Session = {
  task: { title: string; description: string; goal: string };
  messages: Message[];
  complete: boolean;
  solution?: string | null;
  materials?: { name: string; truncated: boolean }[];
  understanding?: { hints: number; difficulties: string[] };
  progress?: {
    steps: { label: string; done: boolean }[];
    current: string | null;
    practice_done: number;
    practice_total: number;
  };
};
type Turn = { request_id: string; text: string; simpler: boolean };
type LocalState = { draft: string; pending: Turn | null; session?: Session };
const configuredEndpoint = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');
const endpointKey = 'physics-api-url';

class ApiError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

async function request<T>(endpoint: string, path: string, token?: string, body?: Turn | ChatDetails, inviteCode?: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const response = await fetch(endpoint + path, {
      method: body || path.startsWith('/sessions') ? 'POST' : 'GET',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(inviteCode ? { 'X-Tutor-Invite': inviteCode } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!response.ok) throw new ApiError(response.status);
    return await response.json() as T;
  } finally {
    clearTimeout(timer);
  }
}

function Button({ label, onPress, secondary = false, disabled = false }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, secondary && styles.secondary, disabled && styles.disabled]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{label}</Text>
    </Pressable>
  );
}

function Chat({ endpoint, record, inviteCode, showCabinet, changeServer, saveLesson }: {
  endpoint: string; record: ChatRecord; inviteCode: string; showCabinet: () => void;
  changeServer: () => void; saveLesson: (title: string, body: string) => void;
}) {
  const moduleId = record.module;
  const canAttach = moduleId === 'custom' || moduleId === 'lecture';
  const [uploading, setUploading] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [local, setLocal] = useState<LocalState>({ draft: '', pending: null });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const localRef = useRef(local);
  const tokenRef = useRef('');
  const storageKey = useRef('');
  const writes = useRef<Promise<void>>(Promise.resolve());
  const list = useRef<FlatList<Message>>(null);
  const sending = useRef(false);

  function save(next: LocalState) {
    localRef.current = next;
    setLocal(next);
    const key = storageKey.current;
    const write = writes.current.then(() => AsyncStorage.setItem(key, JSON.stringify({
      draft: next.draft,
      pending: next.pending,
    })));
    writes.current = write.catch(() => {});
    return write;
  }

  async function receive(updated: Session, confirmedId?: string) {
    const current = localRef.current;
    const pending = current.pending;
    const confirmed = pending && (
      confirmedId === pending.request_id ||
      updated.messages.some(message => message.request_id === pending.request_id)
    );
    setSession(updated);
    setOffline(false);
    try {
      await save({
        session: updated,
        draft: confirmed && !pending.simpler ? '' : current.draft,
        pending: confirmed ? null : pending,
      });
      await AsyncStorage.setItem(`${storageKey.current}-history`, JSON.stringify(updated));
    } catch {
      setError('Не удалось сохранить последнее состояние чата на устройстве.');
    }
  }

  async function restore() {
    setBusy(true);
    setError('');
    try {
      const key = await chatKey(endpoint, record);
      storageKey.current = `chat-${key}`;
      const [stored, history] = await Promise.all([
        AsyncStorage.getItem(storageKey.current),
        AsyncStorage.getItem(`${storageKey.current}-history`).catch(() => null),
      ]);
      localRef.current = {
        ...(stored ? JSON.parse(stored) as LocalState : { draft: '', pending: null }),
        session: history ? JSON.parse(history) as Session : undefined,
      };
      setLocal(localRef.current);
      const token = await SecureStore.getItemAsync(`session-${key}`);
      if (token) {
        tokenRef.current = token;
        if (localRef.current.session) setSession(localRef.current.session);
        try {
          const restored = await request<Session>(endpoint, '/session', token, undefined, inviteCode);
          await receive(restored);
          return;
        } catch (failure) {
          if (!(failure instanceof ApiError) || failure.status !== 404) throw failure;
          if (localRef.current.session) {
            setOffline(true);
            setError('Сессия на сервере недоступна. История осталась на устройстве.');
            return;
          }
          tokenRef.current = '';
          setSession(null);
          await save({ draft: localRef.current.draft, pending: null });
          await AsyncStorage.removeItem(`${storageKey.current}-history`);
        }
      }
      if (!token && localRef.current.session) {
        setSession(localRef.current.session);
        setOffline(true);
        setError('Ключ сессии недоступен. История осталась на устройстве.');
        return;
      }
      const details = record.legacy ? undefined : { topic: record.topic, category: record.category };
      const created = await request<{ token: string; session: Session }>(
        endpoint, `/sessions?module=${moduleId}`, undefined, details, inviteCode,
      );
      await SecureStore.setItemAsync(`session-${key}`, created.token);
      tokenRef.current = created.token;
      await receive(created.session);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 403) {
        setSession(null);
        setError('Проверь код приглашения.');
        return;
      }
      const cached = tokenRef.current && localRef.current.session;
      if (cached) {
        setOffline(true);
      } else {
        setError('Не удалось загрузить чат. Проверь подключение.');
      }
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { void restore(); }, []);

  async function attach() {
    if (sending.current || !tokenRef.current) return;
    sending.current = true;
    setUploading(true);
    setBusy(true);
    setError('');
    try {
      const updated = await pickAndUpload<Session>(endpoint, tokenRef.current, inviteCode);
      if (updated) await receive(updated);
    } catch (failure) {
      setError(failure instanceof Error && failure.name === 'Error'
        ? failure.message : 'Не удалось загрузить материал. Проверь подключение и повтори попытку.');
    } finally {
      sending.current = false;
      setUploading(false);
      setBusy(false);
    }
  }

  async function send(simpler: boolean) {
    if (sending.current || !session || session.complete) return;
    const { draft, pending } = localRef.current;
    if (!pending && !simpler && !draft.trim()) return;
    const turn = pending ?? { request_id: randomUUID(), text: simpler ? '' : draft, simpler };
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      await save({ ...localRef.current, draft, pending: turn });
      const updated = await request<Session>(endpoint, '/session/turns', tokenRef.current, turn, inviteCode);
      await receive(updated, turn.request_id);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 404) {
        await restore();
        return;
      }
      if (failure instanceof ApiError && failure.status === 403) {
        setSession(null);
        setError('Проверь код приглашения.');
        return;
      }
      setError('Не удалось подтвердить отправку. Можно повторить попытку.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }} onPress={showCabinet} style={styles.back}>
            <Text style={styles.backLabel}>‹ Личный кабинет</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>{record.topic}</Text>
          {session && (
            <>
              <Text style={styles.condition}>{session.task.description}</Text>
              <Text style={styles.goal}>{session.task.goal}</Text>
              {session.progress && (
                <View accessibilityLiveRegion="polite" style={styles.progress}>
                  <Text style={styles.goal}>
                    Подтверждено {session.progress.steps.filter(step => step.done).length} из {session.progress.steps.length}
                  </Text>
                  <Text style={styles.goal}>
                    {session.progress.current
                      ? `Текущий шаг — ${session.progress.current}`
                      : `Практика — ${session.progress.practice_done} из ${session.progress.practice_total}`}
                  </Text>
                  <Text style={styles.goal}>
                    {session.progress.steps.map(step => `${step.done ? '✓' : '○'} ${step.label}`).join(' · ')}
                  </Text>
                </View>
              )}
            </>
          )}
        </View>
        {!session ? (
          <View style={styles.center}>
            {busy ? <ActivityIndicator accessibilityLabel="Загрузка чата" /> : (
              <>
                <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                <Button label="Повторить" onPress={() => void restore()} />
                {changeServer && <Button label="Адрес и код приглашения" secondary onPress={changeServer} />}
              </>
            )}
          </View>
        ) : (
          <>
            {offline && (
              <View style={styles.connection}>
                <Text accessibilityRole="alert" style={styles.error}>{error || 'Показана сохранённая история.'}</Text>
                <Button label="Обновить" secondary disabled={busy} onPress={() => void restore()} />
              </View>
            )}
            <FlatList
              ref={list}
              data={session.messages}
              keyExtractor={(_, index) => String(index)}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.history}
              ListHeaderComponent={session.materials?.length ? (
                <View style={styles.bubble}>
                  <Text style={styles.speaker}>Материалы чата</Text>
                  {session.materials.map((file, index) => <Text key={index} style={styles.message}>
                    {file.name}{file.truncated ? ' · сохранена часть текста' : ''}
                  </Text>)}
                </View>
              ) : null}
              onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
              onLayout={() => list.current?.scrollToEnd({ animated: false })}
              renderItem={({ item }) => (
                <View style={[styles.bubble, item.role === 'student' && styles.student]}>
                  <Text style={styles.speaker}>{item.role === 'tutor' ? (moduleId === 'lecture' ? 'Помощник' : 'Тутор') : 'Ты'}</Text>
                  <Text selectable style={styles.message}>{item.text}</Text>
                  {moduleId === 'lecture' && item.role === 'tutor' && item !== session.messages[0] && (
                    <Button label="В библиотеку" secondary onPress={() => saveLesson(
                      session.messages.find(message => message.role === 'student')?.text.slice(0, 120) ?? session.task.title,
                      item.text,
                    )} />
                  )}
                </View>
              )}
            />
            {session.complete ? (
              <Text accessibilityRole="header" style={styles.completed}>Модуль пройден</Text>
            ) : (
              <View style={styles.composer}>
                {!offline && !!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                {!!session.materials?.length && <Text accessibilityLiveRegion="polite" style={styles.speaker}>
                  Материалов в чате: {session.materials.length}
                </Text>}
                <TextInput
                  accessibilityLabel={moduleId === 'lecture' ? "Запрос к помощнику" : "Твой ответ"}
                  placeholder={moduleId === 'lecture' ? "Укажите тему или задайте вопрос…" : moduleId === 'custom' && session.messages.length === 1 ? "Задай вопрос по теме или введи условие…" : "Напиши ответ…"}
                  placeholderTextColor="#566766"
                  multiline
                  submitBehavior="newline"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!busy && !local.pending}
                  maxLength={6000}
                  style={styles.input}
                  value={local.draft}
                  onChangeText={(draft) => {
                    if (!sending.current) {
                      void save({ ...localRef.current, draft, pending: null })
                        .catch(() => setError('Черновик не удалось сохранить.'));
                    }
                  }}
                />
                <View style={styles.actions}>
                  {canAttach && <Button label={uploading ? 'Загружаем…' : 'Прикрепить PDF или DOCX'} secondary
                    disabled={busy || offline || !!local.pending} onPress={() => void attach()} />}
                  {moduleId !== 'lecture' && (
                    <Button label="Я в тупике" secondary disabled={busy || !!local.pending} onPress={() => void send(true)} />
                  )}
                  <Button
                    label={busy ? 'Отправляем…' : local.pending ? 'Повторить отправку' : 'Отправить'}
                    disabled={busy || (!local.pending && !local.draft.trim())}
                    onPress={() => void send(false)}
                  />
                </View>
              </View>
            )}
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type Entry = { id: string; title: string; body: string; date?: string };
type WorkspaceKind = 'progress' | 'calendar' | 'library' | 'notes' | 'timer' | 'lab';
const workspaceTitles: Record<WorkspaceKind, string> = {
  progress: 'Карта знаний и паспорт понимания', calendar: 'Учебный календарь',
  library: 'Библиотека преподавателя', notes: 'Личный черновик',
  timer: 'Фокус и отдых', lab: 'Лаборатория движения',
};

function useTimerStorage<T>(storageKey: string, initial: T, validate: (value: T | null) => value is T) {
  const [value, setValue] = useState<T>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const writing = useRef(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(storageKey).then(raw => {
      if (!active) return;
      if (raw === null) {
        setValue(initial);
        return;
      }
      const stored = JSON.parse(raw) as T | null;
      if (!validate(stored)) throw new Error('Invalid timer data');
      setValue(stored);
    }).catch(() => {
      if (!active) return;
      setValue(initial);
      setError('Не удалось восстановить сохранённый таймер. Можно начать новый отсчёт.');
    });
    return () => { active = false; };
  }, [storageKey, initial, validate]);

  async function save(next: T) {
    if (writing.current) return;
    writing.current = true;
    setSaving(true);
    setError('');
    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(next));
      setValue(next);
    } catch {
      setError('Не удалось сохранить состояние таймера. Попробуй ещё раз.');
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  return { value, saving, error, save };
}

function useClock(running: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!running) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    function update(state: string | null) {
      clearInterval(timer);
      if (state === 'background' || state === 'inactive') return;
      setNow(Date.now());
      timer = setInterval(() => setNow(Date.now()), 250);
    }
    update(AppState.currentState);
    const subscription = AppState.addEventListener('change', update);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [running]);
  return now;
}

function ActivityTimer({ storageKey }: { storageKey: string }) {
  const { value: activity, saving, error, save } = useTimerStorage(storageKey, initialActivity, validActivity);
  const running = activity?.startedAt != null;
  const now = useClock(running);
  if (!activity) return <ActivityIndicator />;

  const seconds = Math.floor(activityTime(activity, now) / 1000);
  const display = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':');

  return (
    <>
      <Text accessibilityRole="header" style={styles.setupTitle}>Секундомер занятий</Text>
      <Text style={styles.setupTitle}>{display}</Text>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <Button label={running ? 'Остановить секундомер' : activity.accumulated ? 'Продолжить отсчёт' : 'Начать отсчёт'}
        disabled={saving}
        onPress={() => {
          const stamp = Date.now();
          void save(running
            ? { accumulated: activityTime(activity, stamp), startedAt: null }
            : { ...activity, startedAt: stamp });
        }} />
      <Button label="Обнулить секундомер" secondary disabled={saving || running || !activity.accumulated}
        onPress={() => void save(initialActivity)} />
    </>
  );
}

function FocusTimer({ storageKey }: { storageKey: string }) {
  const { value: timer, saving, error, save } = useTimerStorage(storageKey, initialPomodoro, validPomodoro);
  const [focus, setFocus] = useState<string>();
  const [rest, setRest] = useState<string>();
  const running = timer?.deadline != null;
  const now = useClock(running);
  if (!timer) return <ActivityIndicator />;

  const { phase, remainingMs } = remainingInterval(timer, now);
  const remaining = Math.ceil(remainingMs / 1000);
  const focusMinutes = Number(focus ?? timer.focusMinutes);
  const restMinutes = Number(rest ?? timer.restMinutes);
  const validDurations = validMinutes(focusMinutes) && validMinutes(restMinutes);
  const changed = focusMinutes !== timer.focusMinutes || restMinutes !== timer.restMinutes;

  return (
    <>
      <Text accessibilityRole="header" style={styles.setupTitle}>Pomodoro · {phase === 'focus' ? 'Учёба' : 'Отдых'}</Text>
      <Text style={styles.setupTitle}>
        {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
      </Text>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <Button label={running ? 'Пауза' : remainingMs < phaseDuration(timer) ? 'Продолжить' : 'Запустить'}
        disabled={saving}
        onPress={() => void save(togglePomodoro(timer, Date.now()))} />
      <Button label="Сбросить интервал" secondary disabled={saving} onPress={() => {
        const { phase: currentPhase } = remainingInterval(timer, Date.now());
        void save({ ...timer, phase: currentPhase, remainingMs: phaseDuration(timer, currentPhase), deadline: null });
      }} />
      {!running && <>
        <Text style={styles.message}>Учёба, минут</Text>
        <TextInput accessibilityLabel="Учёба, минут" style={styles.input}
          keyboardType="number-pad" maxLength={3} value={focus ?? String(timer.focusMinutes)} onChangeText={setFocus} />
        <Text style={styles.message}>Отдых, минут</Text>
        <TextInput accessibilityLabel="Отдых, минут" style={styles.input}
          keyboardType="number-pad" maxLength={3} value={rest ?? String(timer.restMinutes)} onChangeText={setRest} />
        {!validDurations && <Text style={styles.error}>Укажи целое число от 1 до 120 минут.</Text>}
        <Button label="Сохранить длительность и сбросить цикл" secondary
          disabled={saving || !changed || !validDurations}
          onPress={() => void save({
            focusMinutes, restMinutes, phase: 'focus', remainingMs: focusMinutes * 60_000, deadline: null,
          })} />
      </>}
    </>
  );
}

function MotionLab() {
  const [speed, setSpeed] = useState(2);
  const [time, setTime] = useState(4);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setElapsed(value => Math.min(time, value + 1)), 1000);
    return () => clearInterval(timer);
  }, [running, time]);
  useEffect(() => {
    if (running && elapsed >= time) setRunning(false);
  }, [running, elapsed, time]);

  return (
    <>
      <Text style={styles.message}>Сравни два опыта. Что меняется, если изменить только скорость?</Text>
      <Text style={styles.message}>Скорость: {speed} м/с</Text>
      <View style={styles.actions}>
        <Button label="Уменьшить скорость" secondary disabled={running || speed === 1} onPress={() => { setSpeed(speed - 1); setElapsed(0); }} />
        <Button label="Увеличить скорость" secondary disabled={running || speed === 5} onPress={() => { setSpeed(speed + 1); setElapsed(0); }} />
      </View>
      <Text style={styles.message}>Время опыта: {time} с</Text>
      <View style={styles.actions}>
        <Button label="Уменьшить время" secondary disabled={running || time === 1} onPress={() => { setTime(time - 1); setElapsed(0); }} />
        <Button label="Увеличить время" secondary disabled={running || time === 8} onPress={() => { setTime(time + 1); setElapsed(0); }} />
      </View>
      <View style={styles.track} accessibilityLabel={`Путь: ${elapsed * speed} метров`}>
        <View style={[styles.marker, { left: `${elapsed * speed / 42 * 100}%` }]} />
      </View>
      <Text style={styles.message}>{elapsed} с · {elapsed * speed} м</Text>
      <Button label="Запустить опыт" disabled={running} onPress={() => { setElapsed(0); setRunning(true); }} />
    </>
  );
}

function Workspace({ kind, endpoint, initial, close, openChat }: {
  kind: WorkspaceKind; endpoint: string; initial?: Entry; close: () => void;
  openChat: (record: ChatRecord) => void;
}) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [sessions, setSessions] = useState<{ record: ChatRecord; session: Session | null }[]>([]);
  const [editing, setEditing] = useState<Entry | undefined>(initial);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const key = `tutor-workspace:${endpoint}:${kind}`;

  useEffect(() => {
    if (kind === 'progress') {
      void readCabinet(endpoint).then(records => Promise.all(records.filter(record => record.module !== 'lecture')
        .map(async record => ({ record, session: await readCachedSession<Session>(endpoint, record).catch(() => null) }))))
        .then(setSessions).catch(() => setError('Не удалось загрузить прогресс.'));
    } else if (kind !== 'timer' && kind !== 'lab') {
      void AsyncStorage.getItem(key).then(content => setEntries(content ? JSON.parse(content) as Entry[] : []))
        .catch(() => setError('Не удалось загрузить записи.'));
    }
  }, [key]);

  async function persist(next: Entry[]) {
    setSaving(true);
    setError('');
    try {
      await AsyncStorage.setItem(key, JSON.stringify(next));
      setEntries(next);
      setEditing(undefined);
      return true;
    } catch {
      setError('Не удалось сохранить записи.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  function saveEntry() {
    if (!editing?.title.trim() || !entries || saving) return;
    if (kind === 'calendar') {
      const date = editing.date ?? '';
      const parsed = new Date(date + 'T00:00:00Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
        setError('Укажи существующую дату в формате ГГГГ-ММ-ДД.');
        return;
      }
    }
    const entry = { ...editing, title: editing.title.trim() };
    void persist(entries.some(item => item.id === entry.id)
      ? entries.map(item => item.id === entry.id ? entry : item)
      : [...entries, entry]);
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.history} keyboardShouldPersistTaps="handled">
        <Button label="‹ Назад" secondary onPress={close} disabled={saving} />
        <Text accessibilityRole="header" style={styles.setupTitle}>{workspaceTitles[kind]}</Text>
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {kind === 'timer' ? <><ActivityTimer storageKey={key} /><FocusTimer storageKey={`${key}:pomodoro`} /></> : kind === 'lab' ? <MotionLab /> : kind === 'progress' ? (sessions.length ? sessions.map(({ record, session }) => {
          const progress = session?.progress;
          return (
            <View key={record.id} style={styles.bubble}>
              <Text accessibilityRole="header" style={styles.speaker}>{record.topic}</Text>
              <Text style={styles.message}>{session?.complete ? 'Завершено' : session ? 'В процессе' : 'Ещё не начато'}</Text>
              {progress?.steps.map(step => <Text key={step.label}>{step.done ? '✓' : '○'} {step.label}</Text>)}
              {progress && <Text>Практика {progress.practice_done} из {progress.practice_total}</Text>}
              {session?.understanding && <Text>Запрошено подсказок: {session.understanding.hints}</Text>}
              {!!session?.understanding?.difficulties.length && <Text>Затруднения: {session.understanding.difficulties.join(', ')}</Text>}
              {!!session?.solution && <Text selectable>Твой вывод: {session.solution}</Text>}
              <Button label={session ? 'Открыть сессию' : 'Начать занятие'} secondary onPress={() => openChat(record)} />
            </View>
          );
        }) : <Text style={styles.message}>Здесь появится прогресс твоих учебных чатов.</Text>)
          : entries === null ? <ActivityIndicator /> : editing ? (
          <>
            <TextInput accessibilityLabel="Название" placeholder="Название" style={styles.input}
              value={editing.title} maxLength={120} onChangeText={title => setEditing({ ...editing, title })} />
            {kind === 'calendar' && <TextInput accessibilityLabel="Дата" placeholder="ГГГГ-ММ-ДД" style={styles.input}
              value={editing.date ?? ''} maxLength={10} onChangeText={date => setEditing({ ...editing, date })} />}
            <TextInput accessibilityLabel="Содержание" placeholder={kind === 'calendar' ? 'Темы и план подготовки' : 'Содержание'}
              style={styles.editor} multiline value={editing.body}
              onChangeText={body => setEditing({ ...editing, body })} />
            <Button label="Сохранить" onPress={saveEntry} disabled={saving || !editing.title.trim()} />
            {kind === 'library' && !!editing.body.trim() && (
              <Button label="Поделиться" secondary onPress={() => {
                void Share.share({ title: editing.title, message: editing.title + '\n\n' + editing.body }).catch(() => setError('Не удалось открыть меню экспорта.'));
              }} />
            )}
            <Button label="К списку" secondary onPress={() => setEditing(undefined)} disabled={saving} />
          </>
        ) : (
          <>
            <Button label="Добавить" onPress={() => setEditing({ id: randomUUID(), title: '', body: '' })} />
            <TextInput accessibilityLabel="Поиск" placeholder="Поиск" value={query} onChangeText={setQuery} style={styles.input} />
            {[...entries].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '')).filter(
              entry => `${entry.title} ${entry.body}`.toLowerCase().includes(query.trim().toLowerCase()),
            ).map(entry => <Button key={entry.id} secondary onPress={() => setEditing(entry)}
              label={entry.date ? `${entry.date} · ${entry.title}` : entry.title} />)}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Cabinet({ endpoint, openChat, openWorkspace, changeServer }: {
  endpoint: string; openChat: (record: ChatRecord) => void;
  openWorkspace: (kind: WorkspaceKind) => void; changeServer: () => void;
}) {
  const [records, setRecords] = useState<ChatRecord[]>();
  const [mode, setMode] = useState<'custom' | 'lecture'>();
  const [topic, setTopic] = useState('');
  const [category, setCategory] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function load() {
    setRecords(undefined);
    setError('');
    void readCabinet(endpoint).then(setRecords).catch(() => setError('Не удалось загрузить историю.'));
  }

  useEffect(load, [endpoint]);

  function start(mode: 'custom' | 'lecture') {
    setMode(mode);
    setTopic('');
    setCategory('');
    setError('');
  }

  async function submit() {
    if (!mode || !topic.trim() || saving) return;
    setSaving(true);
    setError('');
    try {
      openChat(await createChat(endpoint, {
        topic: topic.trim().replace(/\s+/g, ' '),
        category: category.trim().replace(/\s+/g, ' ') || 'Без категории',
      }, mode));
    } catch {
      setError('Не удалось сохранить новый чат.');
    } finally {
      setSaving(false);
    }
  }

  const groups = new Map<string, ChatRecord[]>();
  for (const record of records ?? []) {
    const key = record.category.toLowerCase();
    const group = groups.get(key);
    if (group) group.push(record);
    else groups.set(key, [record]);
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.history}>
        {mode ? (
          <>
            <Button label="‹ Личный кабинет" secondary disabled={saving} onPress={() => { setMode(undefined); load(); }} />
            <Text accessibilityRole="header" style={styles.setupTitle}>{mode === 'lecture' ? 'Подготовка к занятию' : 'Новый чат'}</Text>
            <TextInput accessibilityLabel="Тема" placeholder="Введи свою тему" style={styles.input}
              value={topic} onChangeText={setTopic} maxLength={120} editable={!saving} />
            <TextInput accessibilityLabel="Категория" placeholder="Категория (необязательно)" style={styles.input}
              value={category} onChangeText={setCategory} maxLength={60} editable={!saving} />
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            <Button label="Открыть чат" disabled={saving || !topic.trim()} onPress={() => void submit()} />
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={styles.setupTitle}>Личный кабинет</Text>
            <Button label="Новый чат" onPress={() => start('custom')} />
            <Text accessibilityRole="header" style={styles.setupTitle}>История чатов</Text>
            {error ? (
              <>
                <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                <Button label="Обновить историю" secondary onPress={load} />
              </>
            ) : !records ? <ActivityIndicator /> : !records.length ? (
              <Text style={styles.message}>Здесь появятся чаты по твоим темам.</Text>
            ) : [...groups.values()].map(group => (
              <View key={group[0].category.toLowerCase()} style={styles.category}>
                <Text accessibilityRole="header" style={styles.speaker}>{group[0].category}</Text>
                {group.map(record => <Button key={record.id} label={record.topic} secondary onPress={() => openChat(record)} />)}
              </View>
            ))}
            <Text accessibilityRole="header" style={styles.setupTitle}>Инструменты</Text>
            <Button label="Карта знаний и паспорт" secondary onPress={() => openWorkspace('progress')} />
            <Button label="Календарь" secondary onPress={() => openWorkspace('calendar')} />
            <Button label="Личный черновик" secondary onPress={() => openWorkspace('notes')} />
            <Button label="Таймер занятий" secondary onPress={() => openWorkspace('timer')} />
            <Button label="Лаборатория движения" secondary onPress={() => openWorkspace('lab')} />
            <Button label="Подготовка к занятию" secondary onPress={() => start('lecture')} />
            <Button label="Библиотека преподавателя" secondary onPress={() => openWorkspace('library')} />
            <Button label="Адрес и код приглашения" secondary onPress={changeServer} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export default function App() {
  const [workspace, setWorkspace] = useState<{ kind: WorkspaceKind; initial?: Entry }>();
  const [endpoint, setEndpoint] = useState(configuredEndpoint ?? '');
  const [loading, setLoading] = useState(true);
  const [selectedChat, setSelectedChat] = useState<ChatRecord>();
  const [editingConnection, setEditingConnection] = useState(false);
  const [address, setAddress] = useState(configuredEndpoint ?? '');
  const [inviteCode, setInviteCode] = useState('');
  const [inviteDraft, setInviteDraft] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    void AsyncStorage.getItem(endpointKey)
      .then(async savedEndpoint => {
        const savedAddress = savedEndpoint ?? configuredEndpoint;
        if (savedAddress) {
          const key = await digestStringAsync(CryptoDigestAlgorithm.SHA256, savedAddress);
          setInviteCode(await SecureStore.getItemAsync(`invite-${key}`) ?? '');
        }
        if (savedEndpoint) setEndpoint(savedEndpoint);
      })
      .catch(() => setError('Не удалось восстановить настройки.'))
      .finally(() => setLoading(false));
  }, []);

  function openChat(record: ChatRecord) {
    setWorkspace(undefined);
    setSelectedChat(record);
  }

  function changeServer() {
    setAddress(endpoint);
    setInviteDraft(inviteCode);
    setError('');
    setEditingConnection(true);
  }

  async function connect() {
    setError('');
    let url: URL;
    try {
      url = new URL(address.trim());
      if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.search || url.hash) {
        throw new Error('invalid endpoint');
      }
    } catch {
      setError('Укажи HTTPS-адрес сервера без логина и параметров.');
      return;
    }
    try {
      const value = url.toString().replace(/\/+$/, '');
      const key = await digestStringAsync(CryptoDigestAlgorithm.SHA256, value);
      await SecureStore.setItemAsync(`invite-${key}`, inviteDraft.trim());
      await AsyncStorage.setItem(endpointKey, value);
      setInviteCode(inviteDraft.trim());
      if (value !== endpoint) setSelectedChat(undefined);
      setEndpoint(value);
      setEditingConnection(false);
    } catch {
      setError('Не удалось сохранить адрес сервера.');
    }
  }

  return (
    <SafeAreaProvider>
      {loading ? (
        <SafeAreaView style={[styles.screen, styles.center]}>
          <ActivityIndicator accessibilityLabel="Загрузка настроек" />
        </SafeAreaView>
      ) : endpoint && !editingConnection && workspace ? (
        <Workspace key={workspace.kind} endpoint={endpoint} kind={workspace.kind} initial={workspace.initial}
          close={() => setWorkspace(undefined)} openChat={openChat} />
      ) : endpoint && !editingConnection && selectedChat ? (
        <Chat key={`${endpoint}:${selectedChat.id}`} endpoint={endpoint} record={selectedChat} inviteCode={inviteCode.trim()}
          saveLesson={(title, body) => setWorkspace({ kind: 'library', initial: { id: randomUUID(), title, body } })}
          showCabinet={() => setSelectedChat(undefined)} changeServer={changeServer} />
      ) : endpoint && !editingConnection ? (
        <Cabinet key={endpoint} endpoint={endpoint} openChat={openChat} changeServer={changeServer}
          openWorkspace={kind => setWorkspace({ kind })} />
      ) : (
        <SafeAreaView style={styles.screen}>
          <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.center}>
                  <Text accessibilityRole="header" style={styles.setupTitle}>Подключение к тутору</Text>
                  <TextInput
                    accessibilityLabel="HTTPS-адрес сервера"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    placeholder="https://tutor.example.com"
                    placeholderTextColor="#566766"
                    style={[styles.input, styles.address]}
                    value={address}
                    onChangeText={(value) => { setAddress(value); setInviteDraft(''); }}
                  />
                  <TextInput
                    accessibilityLabel="Код приглашения"
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry
                    placeholder="Код приглашения"
                    placeholderTextColor="#566766"
                    style={[styles.input, styles.address]}
                    value={inviteDraft}
                    onChangeText={setInviteDraft}
                  />
                  {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                  <Button label="Подключиться" onPress={() => void connect()} disabled={!address.trim()} />
                  {endpoint && <Button label="Отмена" secondary onPress={() => setEditingConnection(false)} />}
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F5F7F3' },
  fill: { flex: 1 },
  header: { paddingHorizontal: 22, paddingVertical: 14, backgroundColor: '#173933' },
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  backLabel: { color: '#DCF5DD', fontSize: 15 },
  title: { color: '#FFFFFF', fontSize: 23, fontWeight: '700' },
  condition: { color: '#DCF5DD', fontSize: 17, fontWeight: '600', marginTop: 8 },
  goal: { color: '#FFFFFF', fontSize: 15, marginTop: 4 },
  center: { flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 12 },
  setupTitle: { color: '#173933', fontSize: 23, fontWeight: '700' },
  address: { width: '100%', maxWidth: 480, backgroundColor: '#FFFFFF' },
  history: { padding: 16, gap: 12 },
  category: { gap: 8 },
  bubble: { alignSelf: 'flex-start', maxWidth: '94%', borderRadius: 16, padding: 13, backgroundColor: '#FFFFFF' },
  student: { alignSelf: 'flex-end', backgroundColor: '#DEEEE2' },
  speaker: { color: '#30564D', fontSize: 13, fontWeight: '700', marginBottom: 4 },
  message: { color: '#162E2A', fontSize: 16 },
  composer: { backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  connection: { paddingHorizontal: 12, paddingVertical: 6, gap: 6, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  input: { color: '#162E2A', minHeight: 48, maxHeight: 140, borderRadius: 12, borderWidth: 1, borderColor: '#A9BBB3', padding: 10, fontSize: 16, textAlignVertical: 'top' },
  track: { height: 28, backgroundColor: '#DEEEE2', borderRadius: 14, justifyContent: 'center' },
  marker: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#205C48', position: 'absolute' },
  editor: { color: '#162E2A', minHeight: 180, borderColor: '#A9BBB3', borderWidth: 1, borderRadius: 12, padding: 10, fontSize: 16, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  button: { backgroundColor: '#205C48', borderRadius: 10, minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  buttonText: { color: '#FFFFFF', fontWeight: '600', textAlign: 'center' },
  secondary: { backgroundColor: '#E7F0EA' },
  secondaryText: { color: '#234D40' },
  disabled: { opacity: 0.58 },
  error: { color: '#962B24' },
  progress: { marginTop: 8, gap: 4 },
  completed: { padding: 16, color: '#173933', fontWeight: '700', textAlign: 'center' },
});
