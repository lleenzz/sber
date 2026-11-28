import AsyncStorage from '@react-native-async-storage/async-storage';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, Share, StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

type Visualization = {
  type: 'table' | 'diagram' | 'graph'; title: string;
  data: Record<string, unknown>;
};
type Message = {
  role: 'student' | 'tutor'; text: string; request_id?: string;
  student_context?: string | null; visualization?: Visualization | null;
};
type Session = {
  task: { title: string; description: string; goal: string };
  messages: Message[];
  complete: boolean;
  visible_progress?: number;
};
type Turn = { request_id: string; text: string; simpler: boolean };
type LocalState = { draft: string; pending: Turn | null; session?: Session };
type ModuleId = 'physics' | 'binary-search' | 'linear-equations' | 'lecture' | 'custom';

const configuredEndpoint = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');
const endpointKey = 'physics-api-url';
const moduleKey = 'tutor-selected-module';
const studyModules = [
  ['linear-equations', 'Линейные уравнения'],
  ['physics', 'Равномерное движение'],
  ['binary-search', 'Бинарный поиск'],
  ['custom', 'Своя задача'],
] as const;

function chatKey(endpoint: string, module: ModuleId) {
  return digestStringAsync(CryptoDigestAlgorithm.SHA256, `${module}:${endpoint}`);
}

class ApiError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

async function request<T>(endpoint: string, path: string, token?: string, body?: Turn, inviteCode?: string): Promise<T> {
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

function VisualizationView({ visualization }: { visualization: Visualization }) {
  if (visualization.type === 'table') {
    const data = visualization.data as { columns?: string[]; rows?: string[][] };
    return <View style={styles.visualization}>
      <Text style={styles.speaker}>{visualization.title}</Text>
      {!!data.columns?.length && <Text style={styles.visualText}>{data.columns.join(' · ')}</Text>}
      {data.rows?.map((row, index) => <Text key={index} style={styles.visualText}>{row.join(' · ')}</Text>)}
    </View>;
  }
  if (visualization.type === 'diagram') {
    const data = visualization.data as { nodes?: { label: string }[]; edges?: { label: string }[] };
    return <View style={styles.visualization}>
      <Text style={styles.speaker}>{visualization.title}</Text>
      <Text style={styles.visualText}>{data.nodes?.map(node => node.label).join(' · ')}</Text>
      {!!data.edges?.length && <Text style={styles.visualText}>{data.edges.map(edge => edge.label).join(' · ')}</Text>}
    </View>;
  }
  const data = visualization.data as { x_label?: string; y_label?: string; series?: { label: string; points: number[][] }[] };
  return <View style={styles.visualization}>
    <Text style={styles.speaker}>{visualization.title}</Text>
    <Text style={styles.visualText}>{data.x_label} / {data.y_label}</Text>
    {data.series?.map(series => <Text key={series.label} style={styles.visualText}>{series.label}: {series.points.map(point => `(${point.join(', ')})`).join(', ')}</Text>)}
  </View>;
}

function Chat({ endpoint, moduleId, inviteCode, showModules, changeServer, saveLesson }: {
  endpoint: string; moduleId: ModuleId; inviteCode: string; showModules: () => void; changeServer?: () => void; saveLesson: (title: string, body: string) => void;
}) {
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
      const key = await chatKey(endpoint, moduleId);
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
          tokenRef.current = '';
          setSession(null);
          await save({ draft: localRef.current.draft, pending: null });
          await AsyncStorage.removeItem(`${storageKey.current}-history`);
        }
      }
      const created = await request<{ token: string; session: Session }>(endpoint, `/sessions?module=${moduleId}`, undefined, undefined, inviteCode);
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

  async function newSession() {
    if (sending.current || !storageKey.current) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const created = await request<{ token: string; session: Session }>(
        endpoint, `/sessions?module=${moduleId}`, undefined, undefined, inviteCode,
      );
      await SecureStore.setItemAsync(storageKey.current.replace(/^chat-/, 'session-'), created.token);
      tokenRef.current = created.token;
      await save({ draft: '', pending: null });
      await receive(created.session);
    } catch {
      setError('Не удалось начать новую сессию.');
    } finally {
      sending.current = false;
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
          <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }} onPress={showModules} style={styles.back}>
            <Text style={styles.backLabel}>‹ На главную</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>{session?.task.title ?? 'Сократовский тутор'}</Text>
          {session && (
            <>
              <Text style={styles.condition}>{session.task.description}</Text>
              <Text style={styles.goal}>{session.task.goal}</Text>
              {session.visible_progress !== undefined && (
                <View accessibilityLiveRegion="polite" style={styles.progress}>
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${session.visible_progress}%` }]} />
                  </View>
                  <Text style={styles.goal}>Прогресс: {session.visible_progress}%</Text>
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
                <Text accessibilityRole="alert" style={styles.error}>Показана сохранённая история.</Text>
                <Button label="Обновить" secondary disabled={busy} onPress={() => void restore()} />
              </View>
            )}
            <FlatList
              ref={list}
              data={session.messages}
              keyExtractor={(_, index) => String(index)}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.history}
              onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
              onLayout={() => list.current?.scrollToEnd({ animated: false })}
              renderItem={({ item }) => (
                <View style={[styles.bubble, item.role === 'student' && styles.student]}>
                  <Text style={styles.speaker}>{item.role === 'tutor' ? (moduleId === 'lecture' ? 'Помощник' : 'Тутор') : 'Ты'}</Text>
                  {!!item.student_context && <Text selectable style={styles.context}>{item.student_context}</Text>}
                  {!!item.visualization && <VisualizationView visualization={item.visualization} />}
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
            {(moduleId === 'lecture' || moduleId === 'custom') && (
              <Button label={moduleId === 'custom' ? 'Новая задача' : 'Новая лекция'} secondary
                disabled={busy || !!local.pending || session.messages.length < 2} onPress={() => void newSession()} />
            )}
            {session.complete ? (
              <Text accessibilityRole="header" style={styles.completed}>Модуль пройден</Text>
            ) : (
              <View style={styles.composer}>
                {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                <TextInput
                  accessibilityLabel={moduleId === 'lecture' ? "Запрос к помощнику" : "Твой ответ"}
                  placeholder={moduleId === 'lecture' ? "Укажите тему или задайте вопрос…" : moduleId === 'custom' && session.messages.length === 1 ? "Введи условие задачи…" : "Напиши ответ…"}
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

type Activity = { accumulated: number; startedAt: number | null };

function ActivityTimer({ storageKey }: { storageKey: string }) {
  const [activity, setActivity] = useState<Activity>();
  const [now, setNow] = useState(Date.now);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void AsyncStorage.getItem(storageKey).then(value => {
      setActivity(value ? JSON.parse(value) as Activity : { accumulated: 0, startedAt: null });
    }).catch(() => setError('Не удалось загрузить секундомер.'));
  }, [storageKey]);
  useEffect(() => {
    if (!activity?.startedAt) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [activity?.startedAt]);

  async function save(next: Activity) {
    setSaving(true);
    setError('');
    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(next));
      setNow(Date.now());
      setActivity(next);
    } catch {
      setError('Не удалось сохранить время.');
    } finally {
      setSaving(false);
    }
  }

  if (!activity) return error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : <ActivityIndicator />;
  const running = activity.startedAt !== null;
  const seconds = Math.floor((activity.accumulated + (running ? Math.max(0, now - activity.startedAt!) : 0)) / 1000);
  const display = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':');

  return (
    <>
      <Text accessibilityRole="header" style={styles.setupTitle}>Время занятий</Text>
      <Text style={styles.setupTitle}>{display}</Text>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <Button label={running ? 'Остановить' : activity.accumulated ? 'Продолжить' : 'Начать отсчёт'}
        disabled={saving}
        onPress={() => {
          const stamp = Date.now();
          void save(activity.startedAt === null
            ? { ...activity, startedAt: stamp }
            : { accumulated: activity.accumulated + Math.max(0, stamp - activity.startedAt), startedAt: null });
        }} />
      <Button label="Обнулить секундомер" secondary disabled={saving || running || !activity.accumulated}
        onPress={() => void save({ accumulated: 0, startedAt: null })} />
    </>
  );
}

function FocusTimer() {
  const [phase, setPhase] = useState<'focus' | 'rest'>('focus');
  const [remaining, setRemaining] = useState(25 * 60);
  const [deadline, setDeadline] = useState<number>();
  const duration = phase === 'focus' ? 25 * 60 : 5 * 60;

  useEffect(() => {
    if (deadline === undefined) return;
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) {
        setDeadline(undefined);
        setPhase(phase === 'focus' ? 'rest' : 'focus');
        setRemaining(phase === 'focus' ? 5 * 60 : 25 * 60);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [deadline, phase]);

  return (
    <>
      <Text style={styles.setupTitle}>{phase === 'focus' ? 'Учёба' : 'Отдых'}</Text>
      <Text style={styles.setupTitle}>
        {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
      </Text>
      <Button label={deadline === undefined ? 'Запустить' : 'Пауза'} onPress={() => {
        if (deadline === undefined) setDeadline(Date.now() + remaining * 1000);
        else {
          setRemaining(Math.max(1, Math.ceil((deadline - Date.now()) / 1000)));
          setDeadline(undefined);
        }
      }} />
      <Button label="Сбросить интервал" secondary onPress={() => {
        setDeadline(undefined);
        setRemaining(duration);
      }} />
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

function Workspace({ kind, endpoint, initial, close, openModule }: {
  kind: WorkspaceKind; endpoint: string; initial?: Entry; close: () => void;
  openModule: (module: ModuleId) => void;
}) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [sessions, setSessions] = useState<(Session | null)[]>([]);
  const [editing, setEditing] = useState<Entry | undefined>(initial);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const key = `tutor-workspace:${endpoint}:${kind}`;

  useEffect(() => {
    if (kind === 'progress') {
      void Promise.all(studyModules.map(async ([module]) => {
        const history = await AsyncStorage.getItem(`chat-${await chatKey(endpoint, module)}-history`);
        return history ? JSON.parse(history) as Session : null;
      })).then(setSessions).catch(() => setError('Не удалось загрузить прогресс.'));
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
        {kind === 'timer' ? <><ActivityTimer storageKey={key} /><FocusTimer /></> : kind === 'lab' ? <MotionLab /> : kind === 'progress' ? studyModules.map(([module, label], index) => {
          const session = sessions[index];
          const visibleProgress = session?.visible_progress;
          return (
            <View key={module} style={styles.bubble}>
              <Text accessibilityRole="header" style={styles.speaker}>{label}</Text>
              <Text style={styles.message}>{session?.complete ? 'Завершено' : session ? 'В процессе' : 'Ещё не начато'}</Text>
              {visibleProgress !== undefined && <>
                <View style={styles.workspaceProgressTrack}>
                  <View style={[styles.workspaceProgressFill, { width: `${visibleProgress}%` }]} />
                </View>
                <Text>Прогресс: {visibleProgress}%</Text>
              </>}
              <Button label={session ? 'Открыть сессию' : 'Начать занятие'} secondary onPress={() => openModule(module)} />
            </View>
          );
        }) : entries === null ? <ActivityIndicator /> : editing ? (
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

export default function App() {
  const [workspace, setWorkspace] = useState<{ kind: WorkspaceKind; initial?: Entry }>();
  const [endpoint, setEndpoint] = useState(configuredEndpoint ?? '');
  const [loading, setLoading] = useState(true);
  const [moduleId, setModuleId] = useState<ModuleId | null>(null);
  const [address, setAddress] = useState(configuredEndpoint ?? '');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    void AsyncStorage.multiGet([endpointKey, moduleKey])
      .then(async ([[, savedEndpoint], [, savedModule]]) => {
        const savedAddress = configuredEndpoint ?? savedEndpoint;
        if (savedAddress) {
          const key = await digestStringAsync(CryptoDigestAlgorithm.SHA256, savedAddress);
          setInviteCode(await SecureStore.getItemAsync(`invite-${key}`) ?? '');
        }
        if (!configuredEndpoint && savedEndpoint) setEndpoint(savedEndpoint);
        if (savedModule === 'physics' || savedModule === 'binary-search' || savedModule === 'linear-equations' || savedModule === 'lecture' || savedModule === 'custom') setModuleId(savedModule);
      })
      .catch(() => setError('Не удалось восстановить настройки.'))
      .finally(() => setLoading(false));
  }, []);

  function selectModule(value: ModuleId) {
    setWorkspace(undefined);
    setModuleId(value);
    void AsyncStorage.setItem(moduleKey, value).catch(() => {});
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
      await SecureStore.setItemAsync(`invite-${key}`, inviteCode.trim());
      await AsyncStorage.setItem(endpointKey, value);
      setEndpoint(value);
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
      ) : endpoint && workspace ? (
        <Workspace key={workspace.kind} endpoint={endpoint} kind={workspace.kind} initial={workspace.initial}
          close={() => setWorkspace(undefined)} openModule={selectModule} />
      ) : endpoint && moduleId ? (
        <Chat key={`${endpoint}:${moduleId}`} endpoint={endpoint} moduleId={moduleId} inviteCode={inviteCode.trim()}
          saveLesson={(title, body) => setWorkspace({ kind: 'library', initial: { id: randomUUID(), title, body } })}
          showModules={() => setModuleId(null)} changeServer={() => {
          setAddress(endpoint);
          setEndpoint('');
        }} />
      ) : endpoint ? (
        <SafeAreaView style={styles.screen}>
          <ScrollView contentContainerStyle={styles.history}>
          <Text accessibilityRole="header" style={styles.setupTitle}>Ученику</Text>
          <Button label="Своя задача" onPress={() => selectModule('custom')} />
          <Button label="Математика · Линейные уравнения" onPress={() => selectModule('linear-equations')} />
          <Button label="Физика · Равномерное движение" secondary onPress={() => selectModule('physics')} />
          <Button label="Информатика · Бинарный поиск" secondary onPress={() => selectModule('binary-search')} />
          <Button label="Карта знаний и паспорт" secondary onPress={() => setWorkspace({ kind: 'progress' })} />
          <Button label="Календарь" secondary onPress={() => setWorkspace({ kind: 'calendar' })} />
          <Button label="Личный черновик" secondary onPress={() => setWorkspace({ kind: 'notes' })} />
          <Button label="Таймер занятий" secondary onPress={() => setWorkspace({ kind: 'timer' })} />
          <Button label="Лаборатория движения" secondary onPress={() => setWorkspace({ kind: 'lab' })} />
          <Text accessibilityRole="header" style={styles.setupTitle}>Учителю</Text>
          <Button label="Подготовка к лекции" onPress={() => selectModule('lecture')} />
          <Button label="Библиотека преподавателя" secondary onPress={() => setWorkspace({ kind: 'library' })} />
          </ScrollView>
        </SafeAreaView>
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
                    onChangeText={(value) => { setAddress(value); setInviteCode(''); }}
                  />
                  <TextInput
                    accessibilityLabel="Код приглашения"
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry
                    placeholder="Код приглашения"
                    placeholderTextColor="#566766"
                    style={[styles.input, styles.address]}
                    value={inviteCode}
                    onChangeText={setInviteCode}
                  />
                  {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                  <Button label="Подключиться" onPress={() => void connect()} disabled={!address.trim()} />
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
  progressTrack: { height: 8, backgroundColor: '#DEEEE2', borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#7EE0A2', borderRadius: 4 },
  workspaceProgressTrack: { height: 8, backgroundColor: '#DEEEE2', borderRadius: 4, overflow: 'hidden', marginTop: 8 },
  workspaceProgressFill: { height: '100%', backgroundColor: '#205C48', borderRadius: 4 },
  context: { color: '#30564D', fontSize: 14, marginBottom: 6 },
  visualization: { borderLeftWidth: 3, borderLeftColor: '#205C48', marginBottom: 8, paddingLeft: 8, gap: 2 },
  visualText: { color: '#30564D', fontSize: 13 },
  completed: { padding: 16, color: '#173933', fontWeight: '700', textAlign: 'center' },
});
