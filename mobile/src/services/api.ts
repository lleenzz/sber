import { Platform } from 'react-native';
import type {
  ChatMessage,
  ChatSession,
  CreateSessionInput,
  DifficultyLevel,
  SendMessageInput,
  SessionSummary,
  SubjectId,
  TutorTurnResponse,
} from '../types/chat';
import {
  getApiConfig,
  loadApiConfig,
  normalizeApiBaseUrl,
} from './config';
import { mockCreateSession, mockSendMessage } from './mockApi';

export const REQUEST_TIMEOUT_MS = 30_000;
const TOTAL_STEPS = 4;

interface BackendMessage {
  role: 'tutor' | 'student';
  text: string;
  request_id?: string;
}

export interface BackendSession {
  task: string;
  messages: BackendMessage[];
  complete: boolean;
  solution: string | null;
}

interface BackendCreateSessionResponse {
  token: string;
  session: BackendSession;
}

export class ApiError extends Error {
  status?: number;
  isTimeout: boolean;
  isNetworkError: boolean;

  constructor(
    message: string,
    options?: {
      status?: number;
      isTimeout?: boolean;
      isNetworkError?: boolean;
    },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options?.status;
    this.isTimeout = Boolean(options?.isTimeout);
    this.isNetworkError = Boolean(options?.isNetworkError);
  }
}

export function generateRequestId(): string {
  const timePart = Date.now().toString(36);
  const randA = Math.random().toString(36).slice(2, 12);
  const randB = Math.random().toString(36).slice(2, 10);
  const raw = `req-${timePart}-${randA}-${randB}`.replace(/[^A-Za-z0-9-]/g, '');
  return raw.slice(0, 48).padEnd(20, '0');
}

function nowIso(): string {
  return new Date().toISOString();
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildNetworkErrorMessage(baseUrl: string): string {
  return `Не удалось подключиться к серверу (${baseUrl}). Проверьте подключение к интернету и повторите попытку.`;
}

function buildHttpErrorMessage(status: number, detail?: string): string {
  const cleanDetail = detail?.trim();
  if (status === 401) {
    return cleanDetail
      ? `${cleanDetail} (401). Попробуйте создать новый чат.`
      : 'Сессия не авторизована (401). Создайте новый чат.';
  }
  if (status === 404) {
    return cleanDetail
      ? `${cleanDetail} (404). Создайте новый чат или проверьте сервер.`
      : 'Сессия не найдена на сервере (404). Возможно, сервер был перезапущен.';
  }
  if (status === 409) {
    return cleanDetail || 'Конфликт состояния сессии (409). Повторите отправку.';
  }
  if (status === 422) {
    return 'Сервер отклонил формат запроса (422). Проверьте текст сообщения.';
  }
  if (status >= 500) {
    return cleanDetail
      ? `Ошибка сервера (${status}): ${cleanDetail}`
      : `Ошибка сервера (${status}). Попробуйте повторить запрос чуть позже.`;
  }
  return cleanDetail
    ? `Ошибка запроса (${status}): ${cleanDetail}`
    : `Ошибка запроса (HTTP ${status}).`;
}

async function parseErrorDetail(response: Response): Promise<string | undefined> {
  try {
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const data = (await response.json()) as { detail?: unknown };
      if (typeof data?.detail === 'string') {
        return data.detail;
      }
    } else {
      const text = await response.text();
      if (text && text.length < 240) {
        return text;
      }
    }
  } catch {
    // Ignore error body parsing failures
  }
  return undefined;
}

async function fetchJson<T>(
  baseUrl: string,
  path: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const normalizedBase = normalizeApiBaseUrl(baseUrl);
  if (!normalizedBase) {
    throw new ApiError(
      'Не указан адрес сервера (API Base URL). Откройте настройки подключения.',
      { isNetworkError: true },
    );
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(`${normalizedBase}${path}`, {
      ...init,
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = await parseErrorDetail(response);
      throw new ApiError(buildHttpErrorMessage(response.status, detail), {
        status: response.status,
      });
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiError('Сервер вернул некорректный JSON-ответ.', {
        status: response.status,
      });
    }
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (timedOut || (error instanceof Error && error.name === 'AbortError')) {
      throw new ApiError(
        'Превышено время ожидания ответа (30 сек). Проверьте соединение с сервером и повторите отправку.',
        { isTimeout: true, isNetworkError: true },
      );
    }
    throw new ApiError(buildNetworkErrorMessage(normalizedBase), {
      isNetworkError: true,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Произошла неизвестная ошибка при обращении к серверу.';
}

function mapSubjectToModule(subject: SubjectId): 'physics' | 'binary-search' | null {
  if (subject === 'physics') return 'physics';
  if (subject === 'cs') return 'binary-search';
  return null;
}

function deriveTitle(
  initialTaskText: string | undefined,
  backendTask: string | undefined,
): string {
  const source = (initialTaskText?.trim() || backendTask?.trim() || '').replace(
    /\s+/g,
    ' ',
  );
  if (!source) return 'Новая задача';
  return source.length > 48 ? `${source.slice(0, 45).trimEnd()}...` : source;
}

function mapBackendMessages(
  messages: BackendMessage[] | undefined,
  initialAttachment?: CreateSessionInput['initialAttachment'],
): ChatMessage[] {
  if (!Array.isArray(messages) || messages.length === 0) {
    return [
      {
        id: uid('msg'),
        role: 'tutor',
        text: 'Привет! Я готов разобрать задачу шаг за шагом. Что ты видишь в условии?',
        createdAt: nowIso(),
      },
    ];
  }

  let attachedOnce = false;
  return messages.map((msg, index) => {
    const isStudent = msg.role === 'student';
    const shouldAttach = isStudent && initialAttachment && !attachedOnce;
    if (shouldAttach) attachedOnce = true;

    return {
      id: msg.request_id
        ? `msg_${msg.request_id}_${index}`
        : uid(`msg_${index}`),
      role: isStudent ? 'user' : 'tutor',
      text: typeof msg.text === 'string' ? msg.text : '',
      createdAt: nowIso(),
      attachment: shouldAttach ? initialAttachment : undefined,
    };
  });
}

function buildBackendSummary(
  backendSession: BackendSession,
  antiCheatCount: number,
  stuckCount: number,
  totalSteps: number,
  lastStudentText?: string,
): SessionSummary {
  const solutionText = backendSession.solution?.trim();
  const fallbackConclusion =
    lastStudentText && lastStudentText.trim().length >= 8
      ? lastStudentText.trim()
      : 'Задача успешно разобрана в диалоге с репетитором без прямых подсказок.';

  const resolvedMistakes: string[] = [
    solutionText
      ? 'Итоговое решение сформулировано и подтверждено репетитором.'
      : 'Последовательно пройдены все этапы сократовского разбора.',
  ];
  if (stuckCount > 0) {
    resolvedMistakes.push(
      `Запрошено упрощение сложных шагов: ${stuckCount} раз(а).`,
    );
  }

  return {
    studentConclusion: solutionText || fallbackConclusion,
    resolvedMistakes,
    antiCheatCount,
    stuckCount,
    totalSteps,
    completedAt: nowIso(),
  };
}

function estimateStepFromBackend(
  backendSession: BackendSession,
  currentStep: number,
  isStuck: boolean,
): number {
  if (backendSession.complete) {
    return TOTAL_STEPS;
  }
  if (isStuck) {
    return Math.max(1, currentStep);
  }
  return Math.min(TOTAL_STEPS - 1, Math.max(1, currentStep + 1));
}

export async function checkHealthApi(baseUrl?: string): Promise<{
  ok: boolean;
  latencyMs: number;
  message: string;
}> {
  await loadApiConfig();
  const targetUrl = normalizeApiBaseUrl(baseUrl ?? getApiConfig().apiBaseUrl);
  const startedAt = Date.now();

  const data = await fetchJson<{ status?: string }>(
    targetUrl,
    '/health',
    { method: 'GET' },
    REQUEST_TIMEOUT_MS,
  );
  const latencyMs = Math.max(1, Date.now() - startedAt);

  if (data?.status !== 'ok') {
    throw new ApiError(
      `Сервер ответил неожиданно (status: ${String(data?.status ?? 'неизвестно')}).`,
    );
  }

  return {
    ok: true,
    latencyMs,
    message: `Соединение установлено (status: ok, ${latencyMs} мс)`,
  };
}

export async function getSessionApi(token: string): Promise<BackendSession> {
  await loadApiConfig();
  const { apiBaseUrl } = getApiConfig();
  return fetchJson<BackendSession>(apiBaseUrl, '/session', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export async function createSessionApi(
  input: CreateSessionInput,
): Promise<ChatSession> {
  await loadApiConfig();
  const { useMock, apiBaseUrl } = getApiConfig();
  const moduleParam = mapSubjectToModule(input.subject);

  // Safe fallback to offline mock for DEMO mode, empty URL, or unsupported modules (e.g. math)
  if (useMock || !apiBaseUrl || !moduleParam) {
    return mockCreateSession(input);
  }

  const created = await fetchJson<BackendCreateSessionResponse>(
    apiBaseUrl,
    `/sessions?module=${moduleParam}`,
    { method: 'POST' },
  );

  let backendSession = created.session;
  const trimmedInitial = input.initialTaskText?.trim() ?? '';

  if (trimmedInitial.length > 0) {
    backendSession = await fetchJson<BackendSession>(
      apiBaseUrl,
      '/session/turns',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${created.token}`,
        },
        body: JSON.stringify({
          request_id: generateRequestId(),
          text: trimmedInitial.slice(0, 6000),
          simpler: false,
        }),
      },
    );
  }

  const timestamp = nowIso();
  const isCompleted = Boolean(backendSession.complete);
  const currentStep = isCompleted ? TOTAL_STEPS : trimmedInitial ? 2 : 1;

  return {
    id: uid('chat'),
    backendToken: created.token,
    subject: input.subject,
    title: deriveTitle(trimmedInitial, backendSession.task),
    taskCondition: backendSession.task || trimmedInitial || null,
    taskAttachment: input.initialAttachment,
    currentStep,
    totalSteps: TOTAL_STEPS,
    difficulty: 'medium',
    antiCheatCount: 0,
    stuckCount: 0,
    isCompleted,
    summary: isCompleted
      ? buildBackendSummary(backendSession, 0, 0, TOTAL_STEPS, trimmedInitial)
      : undefined,
    messages: mapBackendMessages(
      backendSession.messages,
      input.initialAttachment,
    ),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export async function sendMessageApi(
  session: ChatSession,
  input: SendMessageInput,
): Promise<TutorTurnResponse> {
  await loadApiConfig();
  const { useMock, apiBaseUrl } = getApiConfig();
  const moduleParam = mapSubjectToModule(session.subject);

  // Safe fallback to mock when in DEMO mode, session was created offline without backendToken, or subject isn't on backend
  if (useMock || !apiBaseUrl || !session.backendToken || !moduleParam) {
    return mockSendMessage(session, input);
  }

  const isStuck = Boolean(input.isStuck);
  const safeText = isStuck
    ? ''
    : (
        input.text.trim() ||
        (input.attachment?.name
          ? `Прикреплён файл: ${input.attachment.name}`
          : input.attachment?.type === 'image'
            ? 'Прикреплено изображение с условием'
            : 'Прикреплено вложение')
      ).slice(0, 6000);

  const requestId =
    input.requestId && /^[A-Za-z0-9-]{16,64}$/.test(input.requestId)
      ? input.requestId
      : generateRequestId();

  const backendSession = await fetchJson<BackendSession>(
    apiBaseUrl,
    '/session/turns',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.backendToken}`,
      },
      body: JSON.stringify({
        request_id: requestId,
        text: safeText,
        simpler: isStuck,
      }),
    },
  );

  const tutorMessages = Array.isArray(backendSession.messages)
    ? backendSession.messages.filter(m => m.role === 'tutor')
    : [];
  const lastTutor = tutorMessages[tutorMessages.length - 1];

  const tutorMessage: ChatMessage = {
    id: uid('msg'),
    role: 'tutor',
    text:
      lastTutor?.text ||
      'Продолжим разбор. Какой следующий шаг ты предлагаешь?',
    createdAt: nowIso(),
    // Backend does not send visual widgets yet; widget stays undefined as safe fallback
  };

  const isCompleted = Boolean(backendSession.complete);
  const nextStep = estimateStepFromBackend(
    backendSession,
    session.currentStep,
    isStuck,
  );
  const nextDifficulty: DifficultyLevel = isStuck
    ? 'easy'
    : session.difficulty === 'easy'
      ? 'medium'
      : session.difficulty;

  const nextStuckCount = session.stuckCount + (isStuck ? 1 : 0);

  return {
    tutorMessage,
    nextStep,
    difficulty: nextDifficulty,
    antiCheatTriggered: false,
    isCompleted,
    taskCondition: backendSession.task || session.taskCondition || undefined,
    summary: isCompleted
      ? buildBackendSummary(
          backendSession,
          session.antiCheatCount,
          nextStuckCount,
          session.totalSteps,
          safeText,
        )
      : undefined,
  };
}
