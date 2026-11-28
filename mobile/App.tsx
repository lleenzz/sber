import AsyncStorage from '@react-native-async-storage/async-storage';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable,
  StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

type Message = { role: 'student' | 'tutor'; text: string; request_id?: string };
type Session = {
  task: { title: string; description: string; goal: string };
  messages: Message[];
  complete: boolean;
};
type Turn = { request_id: string; text: string; simpler: boolean };
type LocalState = { draft: string; pending: Turn | null; session?: Session };
type ModuleId = 'physics' | 'binary-search';

const configuredEndpoint = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');
const endpointKey = 'physics-api-url';
const moduleKey = 'tutor-selected-module';

class ApiError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

async function request<T>(endpoint: string, path: string, token?: string, body?: Turn): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const response = await fetch(endpoint + path, {
      method: body || path.startsWith('/sessions') ? 'POST' : 'GET',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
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

function Chat({ endpoint, moduleId, showModules, changeServer }: {
  endpoint: string; moduleId: ModuleId; showModules: () => void; changeServer?: () => void;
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
      const key = await digestStringAsync(CryptoDigestAlgorithm.SHA256, `${moduleId}:${endpoint}`);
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
          const restored = await request<Session>(endpoint, '/session', token);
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
      const created = await request<{ token: string; session: Session }>(endpoint, `/sessions?module=${moduleId}`);
      await SecureStore.setItemAsync(`session-${key}`, created.token);
      tokenRef.current = created.token;
      await receive(created.session);
    } catch {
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
      const updated = await request<Session>(endpoint, '/session/turns', tokenRef.current, turn);
      await receive(updated, turn.request_id);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 404) {
        await restore();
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
            <Text style={styles.backLabel}>‹ Учебные модули</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>{session?.task.title ?? 'Сократовский тутор'}</Text>
          {session && (
            <>
              <Text style={styles.condition}>{session.task.description}</Text>
              <Text style={styles.goal}>{session.task.goal}</Text>
            </>
          )}
        </View>
        {!session ? (
          <View style={styles.center}>
            {busy ? <ActivityIndicator accessibilityLabel="Загрузка чата" /> : (
              <>
                <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                <Button label="Повторить" onPress={() => void restore()} />
                {changeServer && <Button label="Изменить адрес" secondary onPress={changeServer} />}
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
                  <Text style={styles.speaker}>{item.role === 'tutor' ? 'Тутор' : 'Ты'}</Text>
                  <Text selectable style={styles.message}>{item.text}</Text>
                </View>
              )}
            />
            {session.complete ? (
              <Text accessibilityRole="header" style={styles.completed}>Модуль пройден</Text>
            ) : (
              <View style={styles.composer}>
                {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                <TextInput
                  accessibilityLabel="Твой ответ"
                  placeholder="Напиши ответ…"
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
                  <Button label="Нужен вопрос попроще" secondary disabled={busy || !!local.pending} onPress={() => void send(true)} />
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

export default function App() {
  const [endpoint, setEndpoint] = useState(configuredEndpoint ?? '');
  const [loading, setLoading] = useState(true);
  const [moduleId, setModuleId] = useState<ModuleId | null>(null);
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    void AsyncStorage.multiGet([endpointKey, moduleKey])
      .then(([[, savedEndpoint], [, savedModule]]) => {
        if (!configuredEndpoint && savedEndpoint) setEndpoint(savedEndpoint);
        if (savedModule === 'physics' || savedModule === 'binary-search') setModuleId(savedModule);
      })
      .catch(() => setError('Не удалось восстановить настройки.'))
      .finally(() => setLoading(false));
  }, []);

  function selectModule(value: ModuleId) {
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
      ) : endpoint && moduleId ? (
        <Chat key={`${endpoint}:${moduleId}`} endpoint={endpoint} moduleId={moduleId} showModules={() => setModuleId(null)} changeServer={configuredEndpoint ? undefined : () => {
          setAddress(endpoint);
          setEndpoint('');
        }} />
      ) : endpoint ? (
        <SafeAreaView style={[styles.screen, styles.center]}>
          <Text accessibilityRole="header" style={styles.setupTitle}>Учебные модули</Text>
          <Button label="Бинарный поиск" onPress={() => selectModule('binary-search')} />
          <Button label="Физика · Равномерное движение" secondary onPress={() => selectModule('physics')} />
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
                    onChangeText={setAddress}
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  button: { backgroundColor: '#205C48', borderRadius: 10, minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  buttonText: { color: '#FFFFFF', fontWeight: '600', textAlign: 'center' },
  secondary: { backgroundColor: '#E7F0EA' },
  secondaryText: { color: '#234D40' },
  disabled: { opacity: 0.58 },
  error: { color: '#962B24' },
  completed: { padding: 16, color: '#173933', fontWeight: '700', textAlign: 'center' },
});
