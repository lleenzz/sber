import AsyncStorage from '@react-native-async-storage/async-storage';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';

export type ModuleId = 'physics' | 'binary-search' | 'linear-equations' | 'lecture' | 'custom';
export type ChatDetails = { topic: string; category: string };
export type ChatRecord = ChatDetails & { id: string; module: ModuleId; createdAt: number; legacy?: boolean };

const legacyModules: { module: ModuleId; category: string }[] = [
  { module: 'linear-equations', category: 'Математика' },
  { module: 'binary-search', category: 'Информатика' },
  { module: 'physics', category: 'Физика' },
  { module: 'custom', category: 'Без категории' },
  { module: 'lecture', category: 'Преподавателю' },
];

export function chatKey(endpoint: string, { id, module, legacy }: ChatRecord) {
  return digestStringAsync(CryptoDigestAlgorithm.SHA256, `${legacy ? module : id}:${endpoint}`);
}

async function prefix(endpoint: string) {
  return `tutor-cabinet:${await digestStringAsync(CryptoDigestAlgorithm.SHA256, endpoint)}:`;
}

export async function createChat(endpoint: string, details: ChatDetails, module: 'custom' | 'lecture') {
  const record = { ...details, id: randomUUID(), module, createdAt: Date.now() };
  await AsyncStorage.setItem((await prefix(endpoint)) + record.id, JSON.stringify(record));
  return record;
}

export async function readCachedSession<T>(endpoint: string, record: ChatRecord): Promise<T | null> {
  const raw = await AsyncStorage.getItem(`chat-${await chatKey(endpoint, record)}-history`);
  return raw ? JSON.parse(raw) as T : null;
}

export async function readCabinet(endpoint: string): Promise<ChatRecord[]> {
  const recordPrefix = await prefix(endpoint);
  const storedKeys = (await AsyncStorage.getAllKeys()).filter(key => key.startsWith(recordPrefix));
  const rawRecords = storedKeys.length ? await AsyncStorage.multiGet(storedKeys) : [];
  const records = rawRecords.flatMap(([, raw]) => {
    if (!raw) return [];
    try {
      return [JSON.parse(raw) as ChatRecord];
    } catch {
      return [];
    }
  });

  for (const { module, category } of legacyModules) {
    const record: ChatRecord = { id: module, module, category, topic: '', createdAt: 0, legacy: true };
    const session = await readCachedSession<{
      task: { title: string };
      messages: { role: string; text: string }[];
    }>(endpoint, record).catch(() => null);
    if (!session?.messages.some(message => message.role === 'student')) continue;
    const first = session.messages.find(message => message.role === 'student')?.text;
    record.topic = (module === 'custom' || module === 'lecture') && first ? first.slice(0, 120) : session.task.title;
    records.push(record);
  }
  return records.sort((a, b) => b.createdAt - a.createdAt);
}
