import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ApiError,
  buildTurnResponseFromBackend,
  createSessionApi,
  generateRequestId,
  getErrorMessage,
  getSessionApi,
  sendMessageApi,
} from '../services/api';
import { loadApiConfig } from '../services/config';
import type {
  ActivityByDate,
  AppStats,
  ChatMessage,
  ChatSession,
  CreateSessionInput,
  MistakeLogEntry,
  SendMessageInput,
  SubjectId,
  TutorModel,
  SubjectProgressStats,
  TutorTurnResponse,
} from '../types/chat';

const CHATS_STORAGE_KEY = '@socratik/chats_v1';
const ACTIVITY_STORAGE_KEY = '@socratik/activity_v1';
const MISTAKES_STORAGE_KEY = '@socratik/mistakes_v1';
const DAILY_GOAL = 8;

const SUBJECT_IDS: SubjectId[] = ['math', 'physics', 'cs'];

export function toLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(base: Date, deltaDays: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  next.setDate(next.getDate() + deltaDays);
  return next;
}

/**
 * Generates realistic activity history for the past 12 weeks (84 days) up to yesterday,
 * leaving today dynamic so every user message/step grows today's progress in real time.
 */
function buildInitialActivitySeed(): ActivityByDate {
  const seed: ActivityByDate = {};
  const today = new Date();
  const pattern = [0, 3, 5, 2, 6, 4, 1, 0, 4, 7, 3, 5, 2, 0];

  for (let offset = 84; offset >= 1; offset--) {
    const date = addDays(today, -offset);
    const key = toLocalDateKey(date);
    if (offset <= 3) {
      // Short recent streak up to yesterday so streak counter starts meaningful
      seed[key] = offset === 1 ? 5 : offset === 2 ? 4 : 3;
      continue;
    }
    const dayOfWeek = date.getDay();
    const base = pattern[(offset * 7 + dayOfWeek) % pattern.length];
    if (base > 0) {
      seed[key] = base;
    }
  }
  return seed;
}

function computeStreakDays(activityByDate: ActivityByDate): number {
  const today = new Date();
  const todayKey = toLocalDateKey(today);
  const hasToday = (activityByDate[todayKey] ?? 0) > 0;
  let offset = hasToday ? 0 : 1;
  let streak = 0;

  while (offset < 365) {
    const key = toLocalDateKey(addDays(today, -offset));
    if ((activityByDate[key] ?? 0) > 0) {
      streak += 1;
      offset += 1;
    } else {
      break;
    }
  }
  return streak;
}

function computeStats(
  sessions: ChatSession[],
  activityByDate: ActivityByDate,
): AppStats {
  const todayKey = toLocalDateKey(new Date());
  const todaySteps = activityByDate[todayKey] ?? 0;
  const streakDays = computeStreakDays(activityByDate);

  let solvedTasksCount = 0;
  let totalStepsCompleted = 0;
  let antiCheatBlockedCount = 0;

  const bySubject = {} as Record<SubjectId, SubjectProgressStats>;
  for (const subject of SUBJECT_IDS) {
    const subjectSessions = sessions.filter(s => s.subject === subject);
    const completedTasks = subjectSessions.filter(s => s.isCompleted).length;
    const totalStepsDone = subjectSessions.reduce(
      (sum, s) => sum + s.currentStep,
      0,
    );
    const activeChats = subjectSessions.length;
    const denominator = Math.max(activeChats * 4, 8);
    const progressPercent =
      totalStepsDone === 0
        ? 0
        : Math.min(100, Math.round((totalStepsDone / denominator) * 100));

    bySubject[subject] = {
      subject,
      completedTasks,
      totalStepsDone,
      activeChats,
      progressPercent,
    };

    solvedTasksCount += completedTasks;
    totalStepsCompleted += totalStepsDone;
    antiCheatBlockedCount += subjectSessions.reduce(
      (sum, s) => sum + s.antiCheatCount,
      0,
    );
  }

  return {
    streakDays,
    todaySteps,
    dailyGoal: DAILY_GOAL,
    solvedTasksCount,
    totalStepsCompleted,
    antiCheatBlockedCount,
    bySubject,
  };
}

function makeMistakeId(): string {
  return `err_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export interface SessionSendError {
  message: string;
  failedInput: SendMessageInput;
}

interface ChatsContextValue {
  sessions: ChatSession[];
  activityByDate: ActivityByDate;
  mistakeLog: MistakeLogEntry[];
  stats: AppStats;
  isLoaded: boolean;
  sendingSessionIds: Record<string, boolean>;
  sessionErrors: Record<string, SessionSendError>;
  getChat: (id: string) => ChatSession | undefined;
  createChat: (input: CreateSessionInput) => Promise<ChatSession>;
  setReplyModel: (id: string, model: TutorModel | null) => void;
  sendMessage: (input: SendMessageInput) => Promise<TutorTurnResponse | null>;
  retryLastMessage: (sessionId: string) => Promise<TutorTurnResponse | null>;
  clearSessionError: (sessionId: string) => void;
  deleteChat: (id: string) => void;
  toggleMistakeResolved: (id: string) => void;
}

const ChatsContext = createContext<ChatsContextValue | null>(null);

export function ChatsProvider({ children }: { children: React.ReactNode }) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activityByDate, setActivityByDate] = useState<ActivityByDate>({});
  const [mistakeLog, setMistakeLog] = useState<MistakeLogEntry[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [sendingSessionIds, setSendingSessionIds] = useState<
    Record<string, boolean>
  >({});
  const [sessionErrors, setSessionErrors] = useState<
    Record<string, SessionSendError>
  >({});

  const sessionsRef = useRef<ChatSession[]>([]);
  const sessionWrites = useRef(Promise.resolve());
  const sessionLoad = useRef<Promise<void> | null>(null);
  const activityRef = useRef<ActivityByDate>({});
  const mistakesRef = useRef<MistakeLogEntry[]>([]);
  const sendingRef = useRef<Record<string, boolean>>({});
  const sessionErrorsRef = useRef<Record<string, SessionSendError>>({});

  useEffect(() => {
    activityRef.current = activityByDate;
  }, [activityByDate]);

  useEffect(() => {
    mistakesRef.current = mistakeLog;
  }, [mistakeLog]);

  useEffect(() => {
    sessionErrorsRef.current = sessionErrors;
  }, [sessionErrors]);

  useEffect(() => {
    let mounted = true;
    sessionLoad.current = Promise.allSettled([
      loadApiConfig(),
      AsyncStorage.getItem(CHATS_STORAGE_KEY),
      AsyncStorage.getItem(ACTIVITY_STORAGE_KEY),
      AsyncStorage.getItem(MISTAKES_STORAGE_KEY),
    ])
      .then(([, chats, activity, mistakes]) => {
        if (!mounted) return;
        const chatsRaw = chats.status === 'fulfilled' ? chats.value : null;
        const activityRaw = activity.status === 'fulfilled' ? activity.value : null;
        const mistakesRaw = mistakes.status === 'fulfilled' ? mistakes.value : null;

        if (chatsRaw) {
          const parsedChats = JSON.parse(chatsRaw) as ChatSession[];
          if (Array.isArray(parsedChats)) {
            sessionsRef.current = parsedChats;
            setSessions(parsedChats);
          }
        }

        if (activityRaw) {
          const parsedActivity = JSON.parse(activityRaw) as ActivityByDate;
          if (parsedActivity && typeof parsedActivity === 'object') {
            activityRef.current = parsedActivity;
            setActivityByDate(parsedActivity);
          }
        } else {
          const seeded = buildInitialActivitySeed();
          activityRef.current = seeded;
          setActivityByDate(seeded);
          AsyncStorage.setItem(
            ACTIVITY_STORAGE_KEY,
            JSON.stringify(seeded),
          ).catch(() => {});
        }

        if (mistakesRaw) {
          const parsedMistakes = JSON.parse(mistakesRaw) as MistakeLogEntry[];
          if (Array.isArray(parsedMistakes)) {
            mistakesRef.current = parsedMistakes;
            setMistakeLog(parsedMistakes);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setIsLoaded(true);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const persistSessions = useCallback((next: ChatSession[]) => {
    sessionsRef.current = next;
    setSessions(next);
    const write = sessionWrites.current.then(() => AsyncStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(next)));
    sessionWrites.current = write.catch(() => {});
    return write;
  }, []);

  const setReplyModel = useCallback((id: string, model: TutorModel | null) => {
    if (sendingRef.current[id]) return;
    persistSessions(sessionsRef.current.map(item => item.id === id ? { ...item, replyModel: model } : item));
  }, [persistSessions]);

  const persistActivity = useCallback((next: ActivityByDate) => {
    activityRef.current = next;
    setActivityByDate(next);
    AsyncStorage.setItem(ACTIVITY_STORAGE_KEY, JSON.stringify(next)).catch(
      () => {},
    );
  }, []);

  const persistMistakes = useCallback((next: MistakeLogEntry[]) => {
    mistakesRef.current = next;
    setMistakeLog(next);
    AsyncStorage.setItem(MISTAKES_STORAGE_KEY, JSON.stringify(next)).catch(
      () => {},
    );
  }, []);

  const bumpTodayActivity = useCallback(
    (delta = 1) => {
      if (delta <= 0) return;
      const todayKey = toLocalDateKey(new Date());
      const currentCount = activityRef.current[todayKey] ?? 0;
      persistActivity({
        ...activityRef.current,
        [todayKey]: currentCount + delta,
      });
    },
    [persistActivity],
  );

  const appendMistakes = useCallback(
    (entries: MistakeLogEntry[]) => {
      if (entries.length === 0) return;
      persistMistakes([...entries, ...mistakesRef.current]);
    },
    [persistMistakes],
  );

  const toggleMistakeResolved = useCallback(
    (id: string) => {
      const next = mistakesRef.current.map(entry =>
        entry.id === id ? { ...entry, resolved: !entry.resolved } : entry,
      );
      persistMistakes(next);
    },
    [persistMistakes],
  );

  const getChat = useCallback(
    (id: string) => sessions.find(item => item.id === id),
    [sessions],
  );

  const deleteChat = useCallback(
    (id: string) => {
      persistSessions(sessionsRef.current.filter(item => item.id !== id));
      setSessionErrors(prev => {
        if (!prev[id]) return prev;
        const copy = { ...prev };
        delete copy[id];
        sessionErrorsRef.current = copy;
        return copy;
      });
    },
    [persistSessions],
  );

  const clearSessionError = useCallback((sessionId: string) => {
    setSessionErrors(prev => {
      if (!prev[sessionId]) return prev;
      const copy = { ...prev };
      delete copy[sessionId];
      sessionErrorsRef.current = copy;
      return copy;
    });
  }, []);

  const applyTurnSuccess = useCallback(
    (
      baseSession: ChatSession,
      result: TutorTurnResponse,
      input: SendMessageInput,
      userText: string,
    ): TutorTurnResponse => {
      let updatedTitle = baseSession.title;

      const updatedList = sessionsRef.current.map(item => {
        if (item.id !== baseSession.id) return item;
        const nextTaskCondition = result.taskCondition ?? item.taskCondition;
        const nextTitle = result.taskTitle ?? item.title;
        updatedTitle = nextTitle;
        const nextTaskAttachment =
          !item.taskCondition && result.taskCondition && input.attachment
            ? input.attachment
            : item.taskAttachment;

        return {
          ...item,
          title: nextTitle,
          taskCondition: nextTaskCondition,
          taskAttachment: nextTaskAttachment,
          awaitingTask:
            result.awaitingTask !== undefined
              ? result.awaitingTask
              : item.awaitingTask,
          visibleProgress:
            result.visibleProgress !== undefined
              ? result.visibleProgress
              : item.visibleProgress,
          currentStep: result.nextStep,
          difficulty: result.difficulty,
          antiCheatCount:
            item.antiCheatCount + (result.antiCheatTriggered ? 1 : 0),
          stuckCount: item.stuckCount + (input.isStuck ? 1 : 0),
          isCompleted: result.isCompleted,
          summary: result.summary ?? item.summary,
          messages: result.syncedMessages ?? [
            ...item.messages,
            result.tutorMessage,
          ],
          updatedAt: result.tutorMessage.createdAt,
        };
      });
      persistSessions(updatedList);

      // Dynamic today activity tracking
      bumpTodayActivity(1);

      // Auto-log mistakes, stuck requests, anti-cheat triggers, and completions
      const newMistakes: MistakeLogEntry[] = [];
      const now = result.tutorMessage.createdAt;

      if (result.antiCheatTriggered) {
        newMistakes.push({
          id: makeMistakeId(),
          chatId: baseSession.id,
          subject: baseSession.subject,
          topic: updatedTitle,
          mistakeText: `Попытка выпросить прямой ответ: «${userText.slice(0, 72)}»`,
          insightText:
            'Прямая подсказка заблокирована. Важно сформулировать хотя бы первый шаг самостоятельно.',
          resolved: false,
          createdAt: now,
        });
      } else if (input.isStuck) {
        const stepLabel =
          baseSession.currentStep > 0
            ? `на шаге ${baseSession.currentStep}`
            : 'в начале задачи';
        newMistakes.push({
          id: makeMistakeId(),
          chatId: baseSession.id,
          subject: baseSession.subject,
          topic: updatedTitle,
          mistakeText: `Сложный переход (${stepLabel}): нажата кнопка «Я в тупике»`,
          insightText: result.tutorMessage.text,
          resolved: false,
          createdAt: now,
        });
      } else if (result.mistakeDetected) {
        newMistakes.push({
          id: makeMistakeId(),
          chatId: baseSession.id,
          subject: baseSession.subject,
          topic: updatedTitle,
          mistakeText: result.mistakeDetected.mistakeText,
          insightText: result.mistakeDetected.insightText,
          resolved: false,
          createdAt: now,
        });
      }

      if (result.isCompleted && result.summary) {
        newMistakes.push({
          id: makeMistakeId(),
          chatId: baseSession.id,
          subject: baseSession.subject,
          topic: updatedTitle,
          mistakeText:
            baseSession.stuckCount > 0 || baseSession.antiCheatCount > 0
              ? 'Сложные моменты разбора преодолены до финала'
              : 'Задача пройдена целиком — зафиксирован ключевой вывод',
          insightText: result.summary.studentConclusion,
          resolved: true,
          createdAt: now,
        });
      }

      appendMistakes(newMistakes);
      return result;
    },
    [appendMistakes, bumpTodayActivity, persistSessions],
  );

  const sendMessage = useCallback(
    async (input: SendMessageInput): Promise<TutorTurnResponse | null> => {
      const current = sessionsRef.current.find(
        item => item.id === input.sessionId,
      );
      if (!current || current.isCompleted) return null;
      if (sendingRef.current[input.sessionId]) return null;

      const requestId =
        input.requestId && /^[A-Za-z0-9-]{16,64}$/.test(input.requestId)
          ? input.requestId
          : generateRequestId();
      const inputWithId: SendMessageInput = {
        ...input, requestId,
        model: input.model === undefined ? current.replyModel ?? null : input.model,
      };

      clearSessionError(input.sessionId);

      const userText = input.isStuck
        ? 'Я в тупике, дай вопрос попроще'
        : input.text.trim() || 'Прикреплено условие задачи';

      const userMessage: ChatMessage = {
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        role: 'user',
        text: userText,
        requestId,
        attachment: input.attachment,
        isStuckRequest: input.isStuck,
        createdAt: new Date().toISOString(),
      };

      const optimisticSession: ChatSession = {
        ...current,
        messages: [...current.messages, userMessage],
        updatedAt: userMessage.createdAt,
      };

      const optimisticSessions = sessionsRef.current.map(item =>
        item.id === current.id ? optimisticSession : item,
      );
      persistSessions(optimisticSessions);

      sendingRef.current = { ...sendingRef.current, [input.sessionId]: true };
      setSendingSessionIds(prev => ({ ...prev, [input.sessionId]: true }));
      try {
        const result = await sendMessageApi(optimisticSession, inputWithId);
        return applyTurnSuccess(current, result, inputWithId, userText);
      } catch (error) {
        const shouldSync =
          Boolean(current.backendToken) &&
          error instanceof ApiError &&
          (error.isNetworkError || error.isTimeout || error.status === 409);

        if (shouldSync && current.backendToken) {
          try {
            const backendSession = await getSessionApi(current.backendToken);
            const appliedOnServer =
              Array.isArray(backendSession.messages) &&
              backendSession.messages.some(m => m.request_id === requestId);

            if (appliedOnServer) {
              const syncedResult = buildTurnResponseFromBackend(
                optimisticSession,
                backendSession,
                {
                  isStuck: input.isStuck,
                  lastStudentText: userText,
                  attachment: input.attachment,
                  existingMessages: optimisticSession.messages,
                },
              );
              return applyTurnSuccess(
                current,
                syncedResult,
                inputWithId,
                userText,
              );
            }

            // Server did not apply this request_id yet, but may have newer state on 409
            if (
              Array.isArray(backendSession.messages) &&
              backendSession.messages.length > 0
            ) {
              const serverOnlyResult = buildTurnResponseFromBackend(
                current,
                backendSession,
                { existingMessages: current.messages },
              );
              const syncedBack = sessionsRef.current.map(item =>
                item.id === current.id
                  ? {
                      ...item,
                      title: serverOnlyResult.taskTitle ?? item.title,
                      taskCondition:
                        serverOnlyResult.taskCondition ?? item.taskCondition,
                      awaitingTask:
                        serverOnlyResult.awaitingTask ?? item.awaitingTask,
                      visibleProgress:
                        serverOnlyResult.visibleProgress ??
                        item.visibleProgress,
                      isCompleted: serverOnlyResult.isCompleted,
                      summary: serverOnlyResult.summary ?? item.summary,
                      messages: serverOnlyResult.syncedMessages ?? item.messages,
                      updatedAt: current.updatedAt,
                    }
                  : item,
              );
              persistSessions(syncedBack);
            } else {
              const rolledBack = sessionsRef.current.map(item =>
                item.id === current.id
                  ? {
                      ...item,
                      messages: item.messages.filter(
                        m => m.id !== userMessage.id,
                      ),
                      updatedAt: current.updatedAt,
                    }
                  : item,
              );
              persistSessions(rolledBack);
            }
          } catch {
            // Sync failed; roll back optimistic message below
            const rolledBack = sessionsRef.current.map(item =>
              item.id === current.id
                ? {
                    ...item,
                    messages: item.messages.filter(
                      m => m.id !== userMessage.id,
                    ),
                    updatedAt: current.updatedAt,
                  }
                : item,
            );
            persistSessions(rolledBack);
          }
        } else {
          // Roll back the unconfirmed optimistic message so retries never duplicate bubbles
          const rolledBack = sessionsRef.current.map(item =>
            item.id === current.id
              ? {
                  ...item,
                  messages: item.messages.filter(m => m.id !== userMessage.id),
                  updatedAt: current.updatedAt,
                }
              : item,
          );
          persistSessions(rolledBack);
        }

        const nextError: SessionSendError = {
          message: getErrorMessage(error),
          failedInput: inputWithId,
        };
        sessionErrorsRef.current = {
          ...sessionErrorsRef.current,
          [input.sessionId]: nextError,
        };
        setSessionErrors(prev => ({ ...prev, [input.sessionId]: nextError }));
        return null;
      } finally {
        const sendingCopy = { ...sendingRef.current };
        delete sendingCopy[input.sessionId];
        sendingRef.current = sendingCopy;

        setSendingSessionIds(prev => {
          const copy = { ...prev };
          delete copy[input.sessionId];
          return copy;
        });
      }
    },
    [applyTurnSuccess, clearSessionError, persistSessions],
  );

  const createChat = useCallback(
    async (input: CreateSessionInput): Promise<ChatSession> => {
      await sessionLoad.current;
      const created = await createSessionApi(input);
      await persistSessions([created, ...sessionsRef.current]);

      const initialText = input.initialTaskText?.trim() ?? '';
      if (created.backendToken && (initialText || input.initialAttachment)) {
        await sendMessage({ sessionId: created.id, text: initialText, attachment: input.initialAttachment });
        return sessionsRef.current.find(item => item.id === created.id) ?? created;
      }

      if (created.antiCheatCount > 0) {
        bumpTodayActivity(1);
        appendMistakes([
          {
            id: makeMistakeId(),
            chatId: created.id,
            subject: created.subject,
            topic: created.title,
            mistakeText: `Попытка запросить готовый ответ: «${input.initialTaskText?.trim().slice(0, 72) ?? 'запрос'}»`,
            insightText:
              'Сократовский режим заблокировал прямое решение — нужно описать условие своими словами.',
            resolved: false,
            createdAt: created.createdAt,
          },
        ]);
      } else if (created.currentStep > 0) {
        bumpTodayActivity(1);
      }

      return created;
    },
    [appendMistakes, bumpTodayActivity, persistSessions, sendMessage],
  );

  const retryLastMessage = useCallback(
    async (sessionId: string): Promise<TutorTurnResponse | null> => {
      const errEntry = sessionErrorsRef.current[sessionId];
      if (!errEntry) return null;
      return sendMessage(errEntry.failedInput);
    },
    [sendMessage],
  );

  const stats = useMemo(
    () => computeStats(sessions, activityByDate),
    [sessions, activityByDate],
  );

  return (
    <ChatsContext.Provider
      value={{
        sessions,
        activityByDate,
        mistakeLog,
        stats,
        isLoaded,
        sendingSessionIds,
        sessionErrors,
        getChat,
        createChat,
        setReplyModel,
        sendMessage,
        retryLastMessage,
        clearSessionError,
        deleteChat,
        toggleMistakeResolved,
      }}
    >
      {children}
    </ChatsContext.Provider>
  );
}

export function useChats(): ChatsContextValue {
  const ctx = useContext(ChatsContext);
  if (!ctx) {
    throw new Error('useChats must be used inside ChatsProvider');
  }
  return ctx;
}
