import type {
  BackendModule,
  BackendTask,
  BackendVisualization,
  ChatMessage,
  ChatSession,
  CreateSessionInput,
  DiagramEdge,
  DiagramNode,
  DifficultyLevel,
  GraphFunction,
  GraphSeries,
  MessageAttachment,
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
import {
  buildGreetingText,
  mockCreateSession,
  mockSendMessage,
} from './mockApi';
import { readDocument } from '../utils/attachments';

export const REQUEST_TIMEOUT_MS = 65_000;
const TOTAL_STEPS = 4;

export interface BackendMessage {
  role: 'tutor' | 'student';
  text: string;
  request_id?: string;
  student_context?: string | null;
  visualization?: BackendVisualization | null;
  anti_cheat_triggered?: boolean;
}

export interface BackendSession {
  task: BackendTask;
  messages: BackendMessage[];
  complete: boolean;
  visible_progress?: number;
  awaiting_task?: boolean;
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
  if (status === 403) {
    return cleanDetail
      ? `Доступ отклонён (403): ${cleanDetail}. Проверьте код приглашения (X-Tutor-Invite) в настройках подключения.`
      : 'Доступ ограничен (403): нужен действующий код приглашения (X-Tutor-Invite). Укажите его в настройках подключения.';
  }
  if (status === 404) {
    return cleanDetail
      ? `${cleanDetail} (404). Создайте новый чат или проверьте сервер.`
      : 'Сессия не найдена на сервере (404). Возможно, сервер был перезапущен.';
  }
  if (status === 409) {
    return cleanDetail
      ? `${cleanDetail} (409)`
      : 'Конфликт состояния сессии (409). Проверьте синхронизацию или повторите отправку.';
  }
  if (status === 413) return cleanDetail || 'Файл превышает 10 МБ.';
  if (status === 422) {
    return cleanDetail
      ? `Некорректный запрос (422): ${cleanDetail}`
      : 'Сервер отклонил запрос (422). Проверьте текст сообщения или условие задачи.';
  }
  if (status === 503) {
    return cleanDetail || 'GigaChat временно недоступен. Повтори отправку позже.';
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
      if (Array.isArray(data?.detail) && data.detail.length > 0) {
        const first = data.detail[0] as { msg?: unknown };
        if (typeof first?.msg === 'string') {
          return first.msg;
        }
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

function buildAuthAndInviteHeaders(
  inviteCode: string,
  extra: Record<string, string> = {},
): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  const cleanInvite = inviteCode.trim();
  if (cleanInvite) {
    headers['X-Tutor-Invite'] = cleanInvite;
  }
  return headers;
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
        'Сервер долго отвечает. Проверь соединение и повтори отправку.',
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

export function mapSubjectToModule(subject: SubjectId): BackendModule {
  if (subject === 'math') return 'linear-equations';
  if (subject === 'physics') return 'physics';
  return 'binary-search';
}

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function truncateTitle(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Новая задача';
  return cleaned.length > 48 ? `${cleaned.slice(0, 45).trimEnd()}...` : cleaned;
}

function extractTaskTitle(
  backendTask: BackendTask | string | null | undefined,
  fallbackText?: string,
  awaitingTask = false,
): string {
  if (awaitingTask) {
    return 'Новая задача';
  }
  if (typeof backendTask === 'string') {
    const s = backendTask.trim();
    return s ? truncateTitle(s) : truncateTitle(fallbackText ?? '');
  }
  if (backendTask && typeof backendTask === 'object') {
    const title = asTrimmedString(backendTask.title);
    const description = asTrimmedString(backendTask.description);
    if (title && title !== 'Своя задача') {
      return truncateTitle(title);
    }
    if (description && description !== 'Разбор с тутором') {
      return truncateTitle(description);
    }
    if (fallbackText?.trim()) {
      return truncateTitle(fallbackText);
    }
    if (title) {
      return truncateTitle(title);
    }
  }
  return truncateTitle(fallbackText ?? '');
}

function formatTaskCondition(
  backendTask: BackendTask | string | null | undefined,
  fallbackText?: string,
  awaitingTask = false,
): string | null {
  if (awaitingTask) {
    return null;
  }
  if (typeof backendTask === 'string') {
    const s = backendTask.trim();
    return s || fallbackText?.trim() || null;
  }
  if (backendTask && typeof backendTask === 'object') {
    const description = asTrimmedString(backendTask.description);
    const goal = asTrimmedString(backendTask.goal);
    const parts = [description, goal].filter(Boolean);
    if (parts.length > 0) {
      return parts.join('\n\n');
    }
    const title = asTrimmedString(backendTask.title);
    if (title) return title;
  }
  return fallbackText?.trim() || null;
}

export function sanitizeVisualization(
  raw: unknown,
): BackendVisualization | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const candidate = raw as Record<string, unknown>;
  const type = candidate.type;
  const title =
    typeof candidate.title === 'string' && candidate.title.trim()
      ? candidate.title.trim()
      : undefined;
  const data = candidate.data;
  if (!data || typeof data !== 'object') return undefined;
  const dataObj = data as Record<string, unknown>;

  if (type === 'code') {
    const source = dataObj.source;
    if (typeof source !== 'string' || !source.trim() || source.length > 3000) return undefined;
    const lineCount = source.split('\n').length;
    if (lineCount > 41) return undefined;
    const line = dataObj.focus_line;
    return {
      type: 'code',
      title,
      data: {
        source,
        language: typeof dataObj.language === 'string' ? dataObj.language.slice(0, 20) : '',
        focus_line: typeof line === 'number' && Number.isInteger(line) && line >= 1 && line <= lineCount ? line : null,
      },
    };
  }

  if (type === 'table') {
    const rawCols = Array.isArray(dataObj.columns) ? dataObj.columns : [];
    const columns = rawCols.map(c => String(c ?? ''));
    const rawRows = Array.isArray(dataObj.rows) ? dataObj.rows : [];
    const rows = rawRows
      .filter(Array.isArray)
      .map(row => row.map(cell => String(cell ?? '')));
    if (columns.length === 0 && rows.length === 0) return undefined;
    return { type: 'table', title, data: { columns, rows } };
  }

  if (type === 'diagram') {
    const rawNodes = Array.isArray(dataObj.nodes) ? dataObj.nodes : [];
    const nodes: DiagramNode[] = [];
    const nodeIds = new Set<string>();
    for (const item of rawNodes) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = asTrimmedString(obj.id);
      const label = asTrimmedString(obj.label);
      if (id && label && !nodeIds.has(id)) {
        nodeIds.add(id);
        nodes.push({ id, label });
      }
    }
    if (nodes.length === 0) return undefined;

    const rawEdges = Array.isArray(dataObj.edges) ? dataObj.edges : [];
    const edges: DiagramEdge[] = [];
    for (const item of rawEdges) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const source = asTrimmedString(obj.source);
      const target = asTrimmedString(obj.target);
      if (source && target && nodeIds.has(source) && nodeIds.has(target)) {
        edges.push({
          source,
          target,
          label:
            typeof obj.label === 'string' && obj.label.trim()
              ? obj.label.trim()
              : null,
          directed: typeof obj.directed === 'boolean' ? obj.directed : true,
        });
      }
    }
    return { type: 'diagram', title, data: { nodes, edges } };
  }

  if (type === 'graph') {
    const rawSeries = Array.isArray(dataObj.series) ? dataObj.series : [];
    const series: GraphSeries[] = [];
    for (const item of rawSeries) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const rawPoints = Array.isArray(obj.points) ? obj.points : [];
      const points: [number, number][] = [];
      for (const pt of rawPoints) {
        if (
          Array.isArray(pt) &&
          pt.length >= 2 &&
          typeof pt[0] === 'number' &&
          typeof pt[1] === 'number' &&
          Number.isFinite(pt[0]) &&
          Number.isFinite(pt[1])
        ) {
          points.push([pt[0], pt[1]]);
        }
      }
      if (points.length > 0) {
        series.push({
          label:
            typeof obj.label === 'string' && obj.label.trim()
              ? obj.label.trim()
              : undefined,
          points,
          connect_points: Boolean(obj.connect_points),
        });
      }
    }

    const rawFunctions = Array.isArray(dataObj.functions)
      ? dataObj.functions
      : [];
    const functions: GraphFunction[] = [];
    for (const item of rawFunctions) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const expression = asTrimmedString(obj.expression);
      const xMin = obj.x_min;
      const xMax = obj.x_max;
      if (
        expression && expression.length <= 100 &&
        typeof xMin === 'number' &&
        typeof xMax === 'number' &&
        Number.isFinite(xMin) &&
        Number.isFinite(xMax) &&
        xMax > xMin
      ) {
        functions.push({
          label:
            typeof obj.label === 'string' && obj.label.trim()
              ? obj.label.trim()
              : undefined,
          expression,
          x_min: xMin,
          x_max: xMax,
        });
      }
    }

    if (series.length === 0 && functions.length === 0) return undefined;
    return {
      type: 'graph',
      title,
      data: {
        x_label:
          typeof dataObj.x_label === 'string' && dataObj.x_label.trim()
            ? dataObj.x_label.trim()
            : 'x',
        y_label:
          typeof dataObj.y_label === 'string' && dataObj.y_label.trim()
            ? dataObj.y_label.trim()
            : 'y',
        series,
        functions,
      },
    };
  }

  return undefined;
}

function mapSingleBackendMessage(
  msg: BackendMessage,
  index: number,
  options?: {
    existing?: ChatMessage;
    attachment?: MessageAttachment;
  },
): ChatMessage {
  const isStudent = msg.role === 'student';
  const studentContext =
    !isStudent && typeof msg.student_context === 'string' && msg.student_context.trim()
      ? msg.student_context.trim()
      : null;
  const widget = !isStudent ? sanitizeVisualization(msg.visualization) : undefined;

  return {
    id:
      options?.existing?.id ??
      (msg.request_id ? `msg_${msg.request_id}_${index}` : uid(`msg_${index}`)),
    role: isStudent ? 'user' : 'tutor',
    text: typeof msg.text === 'string' ? msg.text : '',
    createdAt: options?.existing?.createdAt ?? nowIso(),
    requestId: msg.request_id ?? options?.existing?.requestId,
    attachment: options?.existing?.attachment ?? options?.attachment,
    isStuckRequest: options?.existing?.isStuckRequest,
    antiCheatTriggered: msg.anti_cheat_triggered,
    studentContext,
    widget: widget ?? options?.existing?.widget,
  };
}

function mapBackendMessages(
  messages: BackendMessage[] | undefined,
  subject: SubjectId,
  initialAttachment?: MessageAttachment,
  existingMessages: ChatMessage[] = [],
): ChatMessage[] {
  if (!Array.isArray(messages) || messages.length === 0) {
    return [
      {
        id: existingMessages[0]?.id ?? uid('msg'),
        role: 'tutor',
        text: buildGreetingText(subject),
        createdAt: existingMessages[0]?.createdAt ?? nowIso(),
      },
    ];
  }

  const existingByRequestId = new Map<string, ChatMessage>();
  for (const existing of existingMessages) {
    if (existing.requestId) {
      existingByRequestId.set(existing.requestId, existing);
    }
  }

  let attachedOnce = existingMessages.some(m => Boolean(m.attachment));
  return messages.map((msg, index) => {
    const isStudent = msg.role === 'student';
    const byReq = msg.request_id
      ? existingByRequestId.get(msg.request_id)
      : undefined;
    const byIndex =
      !byReq &&
      existingMessages[index] &&
      existingMessages[index].role === (isStudent ? 'user' : 'tutor')
        ? existingMessages[index]
        : undefined;

    const shouldAttach =
      isStudent && !byReq?.attachment && initialAttachment && !attachedOnce;
    if (shouldAttach) attachedOnce = true;

    return mapSingleBackendMessage(msg, index, {
      existing: byReq ?? byIndex,
      attachment: shouldAttach ? initialAttachment : undefined,
    });
  });
}

function getLastTutorMessageText(
  messages: BackendMessage[] | undefined,
): string | undefined {
  if (!Array.isArray(messages)) return undefined;
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role === 'tutor' && typeof msg.text === 'string' && msg.text.trim()) {
      return msg.text.trim();
    }
  }
  return undefined;
}

function buildBackendSummary(
  backendSession: BackendSession,
  antiCheatCount: number,
  stuckCount: number,
  totalSteps: number,
  lastStudentText?: string,
): SessionSummary {
  const lastTutorText = getLastTutorMessageText(backendSession.messages);
  const fallbackConclusion =
    lastStudentText && lastStudentText.trim().length >= 8
      ? lastStudentText.trim()
      : 'Задача успешно разобрана в диалоге с Крократом без прямых подсказок.';

  const resolvedMistakes: string[] = [
    lastTutorText
      ? 'Итоговое решение сформулировано и подтверждено Крократом.'
      : 'Последовательно пройдены все этапы сократовского разбора.',
  ];
  if (stuckCount > 0) {
    resolvedMistakes.push(
      `Запрошено упрощение сложных шагов: ${stuckCount} раз(а).`,
    );
  }

  return {
    studentConclusion: lastTutorText || fallbackConclusion,
    resolvedMistakes,
    antiCheatCount,
    stuckCount,
    totalSteps,
    completedAt: nowIso(),
  };
}

function computeVisibleProgress(
  backendSession: BackendSession,
  moduleParam?: BackendModule,
): number | undefined {
  if (moduleParam === 'lecture') return undefined;
  if (backendSession.complete) return 100;
  if (typeof backendSession.visible_progress === 'number') {
    return Math.max(0, Math.min(100, Math.round(backendSession.visible_progress)));
  }
  return undefined;
}

function estimateStepFromBackend(
  backendSession: BackendSession,
  currentStep: number,
  isStuck: boolean,
  visibleProgress?: number,
): number {
  if (backendSession.complete) {
    return TOTAL_STEPS;
  }
  if (typeof visibleProgress === 'number') {
    if (visibleProgress >= 75) return 3;
    if (visibleProgress >= 50) return 2;
    return 1;
  }
  if (isStuck) {
    return Math.max(1, currentStep);
  }
  return Math.min(TOTAL_STEPS - 1, Math.max(1, currentStep + 1));
}

function deriveFirstTurnText(
  text?: string,
  attachment?: MessageAttachment,
): string {
  const trimmed = text?.trim() ?? '';
  if (trimmed) return trimmed.slice(0, 6000);
  if (attachment?.type === 'file') return 'Помоги разобрать задачу из прикреплённого документа.';
  if (attachment?.name) {
    return `Прикреплён файл: ${attachment.name}`.slice(0, 6000);
  }
  if (attachment?.type === 'image') {
    return 'Прикреплено изображение с условием';
  }
  if (attachment) {
    return 'Прикреплено вложение';
  }
  return '';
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
  const { apiBaseUrl, inviteCode } = getApiConfig();
  return fetchJson<BackendSession>(apiBaseUrl, '/session', {
    method: 'GET',
    headers: buildAuthAndInviteHeaders(inviteCode, {
      Authorization: `Bearer ${token}`,
    }),
  });
}

async function uploadDocument(
  apiBaseUrl: string, inviteCode: string, token: string, attachment?: MessageAttachment,
): Promise<void> {
  if (attachment?.type !== 'file') return;
  let body: ArrayBuffer;
  try {
    body = await readDocument(attachment);
  } catch (error) {
    throw new ApiError(getErrorMessage(error));
  }
  await fetchJson<BackendSession>(apiBaseUrl, '/session/materials', {
    method: 'POST',
    headers: buildAuthAndInviteHeaders(inviteCode, {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/octet-stream',
      'X-Document-Name': encodeURIComponent(attachment.name ?? ''),
    }),
    body,
  });
}

export async function createSessionApi(
  input: CreateSessionInput,
): Promise<ChatSession> {
  await loadApiConfig();
  const { useMock, apiBaseUrl, inviteCode } = getApiConfig();
  const moduleParam: BackendModule =
    input.module ?? mapSubjectToModule(input.subject);

  // Safe fallback to offline mock for DEMO mode or empty URL
  if (useMock || !apiBaseUrl) {
    if (input.initialAttachment?.type === 'file') {
      throw new ApiError('Для отправки PDF или DOCX подключи сервер в настройках.');
    }
    const session = await mockCreateSession(input);
    return input.topic ? { ...session, topicId: input.topic.id, title: input.topic.title, awaitingTask: false } : session;
  }

  const created = await fetchJson<BackendCreateSessionResponse>(
    apiBaseUrl,
    `/sessions?module=${encodeURIComponent(moduleParam)}`,
    {
      method: 'POST',
      headers: buildAuthAndInviteHeaders(inviteCode, input.topic ? { 'Content-Type': 'application/json' } : {}),
      body: input.topic ? JSON.stringify({ topic: input.topic.title, category: input.subject }) : undefined,
    },
  );

  const backendSession = created.session;
  const timestamp = nowIso();
  const awaitingTask = backendSession.awaiting_task ?? (moduleParam === 'custom' && !input.topic);
  const isCompleted = Boolean(backendSession.complete);
  const visibleProgress = computeVisibleProgress(backendSession, moduleParam);
  const currentStep = isCompleted ? TOTAL_STEPS : awaitingTask ? 0 : 1;

  return {
    id: uid('chat'),
    topicId: input.topic?.id,
    backendToken: created.token,
    module: moduleParam,
    awaitingTask,
    visibleProgress,
    subject: input.subject,
    title: input.topic?.title ?? extractTaskTitle(backendSession.task, undefined, awaitingTask),
    taskCondition: formatTaskCondition(backendSession.task, undefined, awaitingTask),
    currentStep,
    totalSteps: TOTAL_STEPS,
    difficulty: 'medium',
    antiCheatCount: 0,
    stuckCount: 0,
    isCompleted,
    messages: mapBackendMessages(backendSession.messages, input.subject),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function buildTurnResponseFromBackend(
  session: ChatSession,
  backendSession: BackendSession,
  options: {
    isStuck?: boolean;
    lastStudentText?: string;
    attachment?: MessageAttachment;
    existingMessages?: ChatMessage[];
  } = {},
): TutorTurnResponse {
  const isStuck = Boolean(options.isStuck);
  const syncedMessages = mapBackendMessages(
    backendSession.messages,
    session.subject,
    options.attachment,
    options.existingMessages ?? session.messages,
  );

  const tutorMessages = syncedMessages.filter(m => m.role === 'tutor');
  const lastTutor = tutorMessages[tutorMessages.length - 1];

  const tutorMessage: ChatMessage = lastTutor ?? {
    id: uid('msg'),
    role: 'tutor',
    text: 'Продолжим разбор. Какой следующий шаг ты предлагаешь?',
    createdAt: nowIso(),
  };

  const isCompleted = Boolean(backendSession.complete);
  const antiCheatTriggered = Boolean(tutorMessage.antiCheatTriggered);
  const visibleProgress = computeVisibleProgress(backendSession, session.module);
  const nextStep = antiCheatTriggered ? session.currentStep : estimateStepFromBackend(
    backendSession,
    session.currentStep,
    isStuck,
    visibleProgress,
  );
  const nextDifficulty: DifficultyLevel = isStuck
    ? 'easy'
    : session.difficulty === 'easy'
      ? 'medium'
      : session.difficulty;

  const nextStuckCount = session.stuckCount + (isStuck ? 1 : 0);
  const hasMessages =
    Array.isArray(backendSession.messages) && backendSession.messages.length > 0;
  const awaitingTask =
    session.module === 'custom'
      ? backendSession.awaiting_task ?? (Boolean(session.awaitingTask) && (antiCheatTriggered || !hasMessages))
      : false;

  const taskTitle = session.topicId || !session.awaitingTask || antiCheatTriggered ? session.title
    : options.attachment?.type === 'file' ? options.attachment.name ?? 'Задача из документа'
    : extractTaskTitle(
    backendSession.task,
    options.lastStudentText,
    awaitingTask,
  );
  const taskCondition =
    formatTaskCondition(
      backendSession.task,
      options.lastStudentText,
      awaitingTask,
    ) ??
    session.taskCondition ??
    undefined;

  return {
    tutorMessage,
    nextStep: awaitingTask ? 0 : nextStep,
    visibleProgress,
    awaitingTask,
    difficulty: antiCheatTriggered ? session.difficulty : nextDifficulty,
    antiCheatTriggered,
    isCompleted,
    taskTitle,
    taskCondition,
    syncedMessages,
    summary: isCompleted
      ? buildBackendSummary(
          backendSession,
          session.antiCheatCount,
          nextStuckCount,
          session.totalSteps,
          options.lastStudentText,
        )
      : undefined,
  };
}

export async function sendMessageApi(
  session: ChatSession,
  input: SendMessageInput,
): Promise<TutorTurnResponse> {
  await loadApiConfig();
  const { useMock, apiBaseUrl, inviteCode } = getApiConfig();

  // Safe fallback to mock when in DEMO mode or session was created offline without backendToken
  if (useMock || !apiBaseUrl || !session.backendToken) {
    if (input.attachment?.type === 'file') {
      throw new ApiError('Для отправки PDF или DOCX открой чат, подключённый к серверу.');
    }
    return mockSendMessage(session, input);
  }

  const isStuck = Boolean(input.isStuck);
  if (isStuck && session.module === 'lecture') {
    throw new ApiError('Для подготовки к лекции введи текстовый запрос.');
  }
  if (isStuck && session.awaitingTask) {
    throw new ApiError('Сначала введи или прикрепи условие задачи.');
  }

  const safeText = isStuck
    ? ''
    : deriveFirstTurnText(input.text, input.attachment);

  const requestId =
    input.requestId && /^[A-Za-z0-9-]{16,64}$/.test(input.requestId)
      ? input.requestId
      : generateRequestId();

  await uploadDocument(apiBaseUrl, inviteCode, session.backendToken, input.attachment);
  const backendSession = await fetchJson<BackendSession>(
    apiBaseUrl,
    '/session/turns',
    {
      method: 'POST',
      headers: buildAuthAndInviteHeaders(inviteCode, {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.backendToken}`,
      }),
      body: JSON.stringify({
        request_id: requestId,
        text: safeText,
        simpler: isStuck,
        model: input.model ?? undefined,
      }),
    },
  );

  return buildTurnResponseFromBackend(session, backendSession, {
    isStuck,
    lastStudentText: safeText,
    attachment: input.attachment,
    existingMessages: session.messages,
  });
}
