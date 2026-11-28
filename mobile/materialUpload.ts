import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { fetch } from 'expo/fetch';

const MAX_BYTES = 10 * 1024 * 1024;

export async function pickAndUpload<T>(endpoint: string, token: string, inviteCode: string): Promise<T | null> {
  const result = await getDocumentAsync({
    type: ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;
  const document = result.assets[0];
  if (!/\.(pdf|docx)$/i.test(document.name)) throw new Error('Выбери файл PDF или DOCX.');
  const file = new File(document.uri);
  if ((document.size ?? file.size) > MAX_BYTES) throw new Error('Файл превышает 10 МБ.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch(endpoint + '/session/materials', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
        'X-Document-Name': encodeURIComponent(document.name),
        ...(inviteCode ? { 'X-Tutor-Invite': inviteCode } : {}),
      },
      body: await file.arrayBuffer(),
      signal: controller.signal,
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      if (response.status === 403) throw new Error('Проверь код приглашения.');
      if (response.status === 413) throw new Error('Файл превышает 10 МБ.');
      throw new Error(typeof error?.detail === 'string' && response.status < 500
        ? error.detail : 'Не удалось загрузить материал.');
    }
    return await response.json() as T;
  } finally {
    clearTimeout(timer);
  }
}
