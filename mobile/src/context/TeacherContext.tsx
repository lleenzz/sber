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
import type { SubjectId } from '../types/chat';
import type {
  LessonBlock,
  LessonBlockCategory,
  LessonScenario,
  TeacherCalendarEvent,
  TeacherMaterial,
  TeacherSettings,
} from '../types/teacher';
import { addDays, toLocalDateKey } from './ChatsContext';

const SCENARIOS_STORAGE_KEY = '@eureka/teacher_scenarios_v1';
const CALENDAR_STORAGE_KEY = '@eureka/teacher_calendar_v1';
const SETTINGS_STORAGE_KEY = '@eureka/teacher_settings_v1';

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

export const BLOCK_CATEGORY_META: Record<
  LessonBlockCategory,
  { label: string; icon: string; bg: string; color: string }
> = {
  diagnostic: {
    label: 'Диагностика',
    icon: 'compass-outline',
    bg: '#DCE9EE',
    color: '#4D7D91',
  },
  theory: {
    label: 'Теория',
    icon: 'book-outline',
    bg: '#E8E3F5',
    color: '#75639A',
  },
  socratic: {
    label: 'Сократовский диалог',
    icon: 'chatbubbles-outline',
    bg: '#DCEBDD',
    color: '#225B43',
  },
  experiment: {
    label: 'Эксперимент',
    icon: 'flask-outline',
    bg: '#F6E8CD',
    color: '#A67532',
  },
  practice: {
    label: 'Практика',
    icon: 'create-outline',
    bg: '#DCEBDD',
    color: '#225B43',
  },
  check: {
    label: 'Контроль',
    icon: 'checkmark-done-outline',
    bg: '#DCE9EE',
    color: '#4D7D91',
  },
  extra: {
    label: 'Дополнительно',
    icon: 'sparkles-outline',
    bg: '#E8E3F5',
    color: '#75639A',
  },
};

function buildInitialScenarios(): LessonScenario[] {
  const ts = nowIso();
  return [
    {
      id: 'scenario_linear_equations',
      title: 'Линейные уравнения',
      subject: 'math',
      status: 'saved',
      createdAt: ts,
      updatedAt: ts,
      blocks: [
        {
          id: 'blk_le_1',
          title: 'Входная диагностика',
          durationMin: 5,
          category: 'diagnostic',
          notes: 'Короткая проверка: равносильные преобразования и перенос слагаемых с изменением знака.',
        },
        {
          id: 'blk_le_2',
          title: 'Теория равносильных переходов',
          durationMin: 10,
          category: 'theory',
          notes: 'Принцип весов для равенства и деление обеих частей на ненулевой коэффициент.',
        },
        {
          id: 'blk_le_3',
          title: 'Сократовский разбор ошибок',
          durationMin: 10,
          category: 'socratic',
          notes: 'Почему при переносе через знак «=» меняется знак и как проверять корень подстановкой.',
        },
        {
          id: 'blk_le_4',
          title: 'Самостоятельная практика',
          durationMin: 15,
          category: 'practice',
          notes: 'Уравнения со скобками и дробными коэффициентами с самопроверкой ответа.',
        },
        {
          id: 'blk_le_5',
          title: 'Контроль понимания',
          durationMin: 5,
          category: 'check',
          notes: 'Мини-задание на поиск ошибки в готовом неверном преобразовании.',
        },
      ],
    },
    {
      id: 'scenario_newton_dynamics',
      title: 'Законы Ньютона: динамика',
      subject: 'physics',
      status: 'saved',
      createdAt: ts,
      updatedAt: ts,
      blocks: [
        {
          id: 'blk_nd_1',
          title: 'Входная диагностика',
          durationMin: 5,
          category: 'diagnostic',
          notes: 'Разбор частых мифов об инерции и направлении силы трения.',
        },
        {
          id: 'blk_nd_2',
          title: 'Теоретический материал',
          durationMin: 12,
          category: 'theory',
          notes: 'Три закона Ньютона, разложение сил на оси OX и OY.',
        },
        {
          id: 'blk_nd_3',
          title: 'Сократовский диалог',
          durationMin: 10,
          category: 'socratic',
          notes: 'Разбор наклонной плоскости: почему N не всегда равно mg.',
        },
        {
          id: 'blk_nd_4',
          title: 'Интерактивный эксперимент',
          durationMin: 10,
          category: 'experiment',
          notes: 'Изменение угла наклона и оценка порога начала скольжения.',
        },
        {
          id: 'blk_nd_5',
          title: 'Контроль понимания',
          durationMin: 8,
          category: 'check',
          notes: 'Составление уравнений проекций без готовых формул.',
        },
      ],
    },
    {
      id: 'scenario_search_algorithms',
      title: 'Алгоритмы поиска',
      subject: 'cs',
      status: 'draft',
      createdAt: ts,
      updatedAt: ts,
      blocks: [
        {
          id: 'blk_sa_1',
          title: 'Входная диагностика',
          durationMin: 5,
          category: 'diagnostic',
          notes: 'Короткий опрос: линейный перебор и оценка времени на массиве из 1000 элементов.',
        },
        {
          id: 'blk_sa_2',
          title: 'Теоретический материал',
          durationMin: 10,
          category: 'theory',
          notes: 'Условие применимости бинарного поиска и деление интервала пополам.',
        },
        {
          id: 'blk_sa_3',
          title: 'Сократовский диалог',
          durationMin: 8,
          category: 'socratic',
          notes: 'Почему границы сдвигаются на mid ± 1, а не остаются на mid.',
        },
        {
          id: 'blk_sa_4',
          title: 'Интерактивный эксперимент',
          durationMin: 7,
          category: 'experiment',
          notes: 'Поиск числа с подсчётом шагов на отсортированном наборе карточек.',
        },
        {
          id: 'blk_sa_5',
          title: 'Самостоятельная практика',
          durationMin: 10,
          category: 'practice',
          notes: 'Трассировка указателей L, M, R для крайних случаев и пустого массива.',
        },
        {
          id: 'blk_sa_6',
          title: 'Контроль понимания',
          durationMin: 5,
          category: 'check',
          notes: 'Мини-проверка: определить ошибку в условии цикла while.',
        },
        {
          id: 'blk_sa_7',
          title: 'Дополнительная практика',
          durationMin: 5,
          category: 'extra',
          notes: 'Поиск первого вхождения элемента при наличии дубликатов.',
        },
      ],
    },
  ];
}

const INITIAL_MATERIALS: TeacherMaterial[] = [
  {
    id: 'mat_linear_eq_pdf',
    title: 'Конспект. Линейные уравнения · PDF',
    format: 'PDF',
    subject: 'math',
    sizeLabel: '1.2 МБ · 9 стр.',
    description:
      'Пошаговые преобразования равенств, перенос слагаемых, проверка корня и типовые ловушки.',
    suggestedTitle: 'Линейные уравнения: от баланса к корню',
    suggestedBlocks: [
      { title: 'Входная диагностика', durationMin: 5, category: 'diagnostic' },
      { title: 'Теория равносильных переходов', durationMin: 10, category: 'theory' },
      { title: 'Сократовский разбор ошибок', durationMin: 10, category: 'socratic' },
      { title: 'Самостоятельная практика', durationMin: 15, category: 'practice' },
      { title: 'Контроль понимания', durationMin: 5, category: 'check' },
    ],
  },
  {
    id: 'mat_newton_pdf',
    title: 'Методичка. Силы на наклонной плоскости · PDF',
    format: 'PDF',
    subject: 'physics',
    sizeLabel: '2.1 МБ · 11 стр.',
    description:
      'Схемы векторов сил, выбор осей координат и наводящие вопросы для семинара.',
    suggestedTitle: 'Силы на наклонной плоскости',
    suggestedBlocks: [
      { title: 'Входная диагностика', durationMin: 5, category: 'diagnostic' },
      { title: 'Модель сил и проекции', durationMin: 12, category: 'theory' },
      { title: 'Интерактивный эксперимент', durationMin: 10, category: 'experiment' },
      { title: 'Практика по задачам', durationMin: 13, category: 'practice' },
      { title: 'Контроль понимания', durationMin: 5, category: 'check' },
    ],
  },
  {
    id: 'mat_search_pdf',
    title: 'Лекция. Алгоритмы поиска · PDF',
    format: 'PDF',
    subject: 'cs',
    sizeLabel: '1.8 МБ · 14 стр.',
    description:
      'Опорный конспект по линейному и бинарному поиску, инвариантам цикла и разбору краевых случаев.',
    suggestedTitle: 'Бинарный поиск и инварианты',
    suggestedBlocks: [
      { title: 'Входная диагностика', durationMin: 5, category: 'diagnostic' },
      { title: 'Теоретический материал', durationMin: 12, category: 'theory' },
      { title: 'Сократовский диалог', durationMin: 8, category: 'socratic' },
      { title: 'Практика с указателями L и R', durationMin: 15, category: 'practice' },
      { title: 'Контроль понимания', durationMin: 5, category: 'check' },
    ],
  },
];

function buildInitialCalendarEvents(): TeacherCalendarEvent[] {
  const today = new Date();
  const todayKey = toLocalDateKey(today);
  const tomorrowKey = toLocalDateKey(addDays(today, 1));
  const afterTomorrowKey = toLocalDateKey(addDays(today, 2));

  return [
    {
      id: 'cal_1',
      dateKey: todayKey,
      time: '10:30',
      title: 'Законы Ньютона: динамика',
      scenarioId: 'scenario_newton_dynamics',
      completed: false,
    },
    {
      id: 'cal_2',
      dateKey: todayKey,
      time: '14:00',
      title: 'Алгоритмы поиска',
      scenarioId: 'scenario_search_algorithms',
      completed: false,
    },
    {
      id: 'cal_3',
      dateKey: tomorrowKey,
      time: '11:00',
      title: 'Консультация по линейным уравнениям',
      completed: false,
    },
    {
      id: 'cal_4',
      dateKey: afterTomorrowKey,
      time: '16:00',
      title: 'Разбор диагностических заданий',
      completed: false,
    },
  ];
}

const DEFAULT_SETTINGS: TeacherSettings = {
  weeklyGoalLessons: 4,
  remindersEnabled: true,
  socraticHintsEnabled: true,
};

function inferCategoryFromTitle(title: string): LessonBlockCategory {
  const lower = title.toLowerCase();
  if (lower.includes('диагност') || lower.includes('размин') || lower.includes('входн')) {
    return 'diagnostic';
  }
  if (lower.includes('теор') || lower.includes('объясн') || lower.includes('лекц')) {
    return 'theory';
  }
  if (lower.includes('сократ') || lower.includes('диалог') || lower.includes('вопрос') || lower.includes('обсужд')) {
    return 'socratic';
  }
  if (lower.includes('эксперим') || lower.includes('модел') || lower.includes('интерактив')) {
    return 'experiment';
  }
  if (lower.includes('контрол') || lower.includes('проверк') || lower.includes('рефлекс') || lower.includes('итог')) {
    return 'check';
  }
  if (lower.includes('дополнит') || lower.includes('бонус')) {
    return 'extra';
  }
  return 'practice';
}

function parseAssistantReplyToBlocks(replyText: string): Omit<LessonBlock, 'id'>[] {
  const lines = replyText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  const parsed: Omit<LessonBlock, 'id'>[] = [];
  for (const line of lines) {
    const cleanLine = line.replace(/^[-•*\d.)\s]+/, '').trim();
    if (!cleanLine || cleanLine.length < 4) continue;

    const minMatch = cleanLine.match(/(\d{1,2})\s*(?:мин|минут)/i);
    const isHeaderLike =
      /^#{1,3}\s*/.test(line) ||
      /^\d+[.)]\s+/.test(line) ||
      /^[-•*]\s+/.test(line) ||
      Boolean(minMatch);

    if (!isHeaderLike) continue;

    const titleWithoutHeader = cleanLine
      .replace(/^#+\s*/, '')
      .replace(/[*_`]/g, '')
      .replace(/\s*[—–-]\s*\d{1,2}\s*(?:мин|минут).*$/i, '')
      .replace(/\(\s*\d{1,2}\s*(?:мин|минут)\s*\)/gi, '')
      .split(':')[0]
      .trim();

    if (titleWithoutHeader.length < 3 || titleWithoutHeader.length > 64) {
      continue;
    }

    const duration = minMatch
      ? Math.max(3, Math.min(45, Number(minMatch[1])))
      : 8;

    parsed.push({
      title: titleWithoutHeader,
      durationMin: duration,
      category: inferCategoryFromTitle(titleWithoutHeader),
      notes: cleanLine,
    });

    if (parsed.length >= 7) break;
  }

  if (parsed.length >= 2) {
    return parsed;
  }

  return [
    {
      title: 'Входная диагностика',
      durationMin: 5,
      category: 'diagnostic',
      notes: 'Короткая проверка базовых представлений по теме.',
    },
    {
      title: 'Теоретический материал',
      durationMin: 12,
      category: 'theory',
      notes: replyText.slice(0, 240),
    },
    {
      title: 'Сократовский диалог',
      durationMin: 10,
      category: 'socratic',
      notes: 'Наводящие вопросы для обсуждения с аудиторией.',
    },
    {
      title: 'Самостоятельная практика',
      durationMin: 13,
      category: 'practice',
      notes: 'Закрепление материала на типовых и нестандартных задачах.',
    },
    {
      id: undefined,
      title: 'Контроль понимания',
      durationMin: 5,
      category: 'check',
      notes: 'Финальный разбор выводов и проверка усвоения.',
    } as Omit<LessonBlock, 'id'>,
  ];
}

interface TeacherContextValue {
  scenarios: LessonScenario[];
  activeScenarioId: string;
  activeScenario: LessonScenario;
  materials: TeacherMaterial[];
  calendarEvents: TeacherCalendarEvent[];
  settings: TeacherSettings;
  isLoaded: boolean;
  selectScenario: (id: string) => void;
  createScenario: (input: {
    title: string;
    subject?: SubjectId;
    blocks?: Omit<LessonBlock, 'id'>[];
    sourceMaterialId?: string;
  }) => LessonScenario;
  createScenarioFromMaterial: (materialId: string) => LessonScenario | null;
  createScenarioFromAssistantReply: (
    replyText: string,
    suggestedTitle?: string,
    subject?: SubjectId,
  ) => LessonScenario;
  updateScenarioTitle: (id: string, title: string) => void;
  updateScenarioSubject: (id: string, subject: SubjectId) => void;
  addBlockToScenario: (
    id: string,
    block?: Partial<Omit<LessonBlock, 'id'>>,
  ) => void;
  updateBlockInScenario: (
    scenarioId: string,
    blockId: string,
    patch: Partial<Omit<LessonBlock, 'id'>>,
  ) => void;
  deleteBlockFromScenario: (scenarioId: string, blockId: string) => void;
  moveBlockInScenario: (
    scenarioId: string,
    blockId: string,
    direction: 'up' | 'down',
  ) => void;
  saveScenario: (id: string) => void;
  deleteScenario: (id: string) => void;
  addCalendarEvent: (input: {
    dateKey: string;
    time: string;
    title: string;
    scenarioId?: string;
  }) => void;
  toggleCalendarEvent: (id: string) => void;
  deleteCalendarEvent: (id: string) => void;
  updateSettings: (patch: Partial<TeacherSettings>) => void;
}

const TeacherContext = createContext<TeacherContextValue | null>(null);

export function TeacherProvider({ children }: { children: React.ReactNode }) {
  const initialScenarios = useMemo(() => buildInitialScenarios(), []);
  const initialEvents = useMemo(() => buildInitialCalendarEvents(), []);

  const [scenarios, setScenarios] = useState<LessonScenario[]>(initialScenarios);
  const [activeScenarioId, setActiveScenarioId] = useState<string>(
    initialScenarios[0].id,
  );
  const [calendarEvents, setCalendarEvents] =
    useState<TeacherCalendarEvent[]>(initialEvents);
  const [settings, setSettings] = useState<TeacherSettings>(DEFAULT_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);

  const scenariosRef = useRef<LessonScenario[]>(initialScenarios);
  const eventsRef = useRef<TeacherCalendarEvent[]>(initialEvents);
  const settingsRef = useRef<TeacherSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      AsyncStorage.getItem(SCENARIOS_STORAGE_KEY),
      AsyncStorage.getItem(CALENDAR_STORAGE_KEY),
      AsyncStorage.getItem(SETTINGS_STORAGE_KEY),
    ])
      .then(([scenariosRaw, calendarRaw, settingsRaw]) => {
        if (!mounted) return;
        if (scenariosRaw) {
          const parsed = JSON.parse(scenariosRaw) as LessonScenario[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            scenariosRef.current = parsed;
            setScenarios(parsed);
            setActiveScenarioId(parsed[0].id);
          }
        } else {
          AsyncStorage.setItem(
            SCENARIOS_STORAGE_KEY,
            JSON.stringify(scenariosRef.current),
          ).catch(() => {});
        }

        if (calendarRaw) {
          const parsed = JSON.parse(calendarRaw) as TeacherCalendarEvent[];
          if (Array.isArray(parsed)) {
            eventsRef.current = parsed;
            setCalendarEvents(parsed);
          }
        } else {
          AsyncStorage.setItem(
            CALENDAR_STORAGE_KEY,
            JSON.stringify(eventsRef.current),
          ).catch(() => {});
        }

        if (settingsRaw) {
          const parsed = JSON.parse(settingsRaw) as Partial<TeacherSettings>;
          if (parsed && typeof parsed === 'object') {
            const merged = { ...DEFAULT_SETTINGS, ...parsed };
            settingsRef.current = merged;
            setSettings(merged);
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

  const persistScenarios = useCallback((next: LessonScenario[]) => {
    scenariosRef.current = next;
    setScenarios(next);
    AsyncStorage.setItem(SCENARIOS_STORAGE_KEY, JSON.stringify(next)).catch(
      () => {},
    );
  }, []);

  const persistEvents = useCallback((next: TeacherCalendarEvent[]) => {
    eventsRef.current = next;
    setCalendarEvents(next);
    AsyncStorage.setItem(CALENDAR_STORAGE_KEY, JSON.stringify(next)).catch(
      () => {},
    );
  }, []);

  const persistSettings = useCallback((next: TeacherSettings) => {
    settingsRef.current = next;
    setSettings(next);
    AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next)).catch(
      () => {},
    );
  }, []);

  const activeScenario = useMemo(() => {
    return (
      scenarios.find(item => item.id === activeScenarioId) ??
      scenarios[0] ??
      buildInitialScenarios()[0]
    );
  }, [activeScenarioId, scenarios]);

  const selectScenario = useCallback((id: string) => {
    setActiveScenarioId(id);
  }, []);

  const createScenario = useCallback(
    (input: {
      title: string;
      subject?: SubjectId;
      blocks?: Omit<LessonBlock, 'id'>[];
      sourceMaterialId?: string;
    }): LessonScenario => {
      const ts = nowIso();
      const blocksInput = input.blocks?.length
        ? input.blocks
        : [
            {
              title: 'Входная диагностика',
              durationMin: 5,
              category: 'diagnostic' as const,
            },
            {
              title: 'Теоретический материал',
              durationMin: 12,
              category: 'theory' as const,
            },
            {
              title: 'Самостоятельная практика',
              durationMin: 15,
              category: 'practice' as const,
            },
            {
              title: 'Контроль понимания',
              durationMin: 8,
              category: 'check' as const,
            },
          ];

      const created: LessonScenario = {
        id: uid('scenario'),
        title: input.title.trim() || 'Новое занятие',
        subject: input.subject ?? 'math',
        status: 'draft',
        sourceMaterialId: input.sourceMaterialId,
        createdAt: ts,
        updatedAt: ts,
        blocks: blocksInput.map(b => ({ ...b, id: uid('blk') })),
      };

      persistScenarios([created, ...scenariosRef.current]);
      setActiveScenarioId(created.id);
      return created;
    },
    [persistScenarios],
  );

  const createScenarioFromMaterial = useCallback(
    (materialId: string): LessonScenario | null => {
      const mat = INITIAL_MATERIALS.find(m => m.id === materialId);
      if (!mat) return null;
      return createScenario({
        title: mat.suggestedTitle,
        subject: mat.subject,
        blocks: mat.suggestedBlocks,
        sourceMaterialId: mat.id,
      });
    },
    [createScenario],
  );

  const createScenarioFromAssistantReply = useCallback(
    (
      replyText: string,
      suggestedTitle?: string,
      subject?: SubjectId,
    ): LessonScenario => {
      const blocks = parseAssistantReplyToBlocks(replyText);
      const firstLine = replyText
        .split(/\r?\n/)
        .map(l => l.replace(/^#+\s*/, '').replace(/[*_`]/g, '').trim())
        .find(l => l.length >= 6 && l.length <= 54);

      return createScenario({
        title: suggestedTitle?.trim() || firstLine || 'План от методического ИИ',
        subject: subject ?? 'math',
        blocks,
      });
    },
    [createScenario],
  );

  const updateScenarioTitle = useCallback(
    (id: string, title: string) => {
      const ts = nowIso();
      persistScenarios(
        scenariosRef.current.map(s =>
          s.id === id ? { ...s, title, updatedAt: ts } : s,
        ),
      );
    },
    [persistScenarios],
  );

  const updateScenarioSubject = useCallback(
    (id: string, subject: SubjectId) => {
      const ts = nowIso();
      persistScenarios(
        scenariosRef.current.map(s =>
          s.id === id ? { ...s, subject, updatedAt: ts } : s,
        ),
      );
    },
    [persistScenarios],
  );

  const addBlockToScenario = useCallback(
    (id: string, block?: Partial<Omit<LessonBlock, 'id'>>) => {
      const ts = nowIso();
      const newBlock: LessonBlock = {
        id: uid('blk'),
        title: block?.title?.trim() || 'Практический блок',
        durationMin: block?.durationMin ?? 10,
        category: block?.category ?? 'practice',
        notes: block?.notes,
      };
      persistScenarios(
        scenariosRef.current.map(s =>
          s.id === id
            ? { ...s, blocks: [...s.blocks, newBlock], updatedAt: ts }
            : s,
        ),
      );
    },
    [persistScenarios],
  );

  const updateBlockInScenario = useCallback(
    (
      scenarioId: string,
      blockId: string,
      patch: Partial<Omit<LessonBlock, 'id'>>,
    ) => {
      const ts = nowIso();
      persistScenarios(
        scenariosRef.current.map(s => {
          if (s.id !== scenarioId) return s;
          return {
            ...s,
            updatedAt: ts,
            blocks: s.blocks.map(b =>
              b.id === blockId ? { ...b, ...patch } : b,
            ),
          };
        }),
      );
    },
    [persistScenarios],
  );

  const deleteBlockFromScenario = useCallback(
    (scenarioId: string, blockId: string) => {
      const ts = nowIso();
      persistScenarios(
        scenariosRef.current.map(s => {
          if (s.id !== scenarioId) return s;
          return {
            ...s,
            updatedAt: ts,
            blocks: s.blocks.filter(b => b.id !== blockId),
          };
        }),
      );
    },
    [persistScenarios],
  );

  const moveBlockInScenario = useCallback(
    (scenarioId: string, blockId: string, direction: 'up' | 'down') => {
      const ts = nowIso();
      persistScenarios(
        scenariosRef.current.map(s => {
          if (s.id !== scenarioId) return s;
          const idx = s.blocks.findIndex(b => b.id === blockId);
          if (idx === -1) return s;
          const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (targetIdx < 0 || targetIdx >= s.blocks.length) return s;
          const copy = [...s.blocks];
          const [item] = copy.splice(idx, 1);
          copy.splice(targetIdx, 0, item);
          return { ...s, blocks: copy, updatedAt: ts };
        }),
      );
    },
    [persistScenarios],
  );

  const saveScenario = useCallback(
    (id: string) => {
      const ts = nowIso();
      persistScenarios(
        scenariosRef.current.map(s =>
          s.id === id
            ? {
                ...s,
                title: s.title.trim() || 'Занятие без названия',
                status: 'saved',
                updatedAt: ts,
              }
            : s,
        ),
      );
    },
    [persistScenarios],
  );

  const deleteScenario = useCallback(
    (id: string) => {
      const filtered = scenariosRef.current.filter(s => s.id !== id);
      const nextList = filtered.length > 0 ? filtered : buildInitialScenarios();
      persistScenarios(nextList);
      setActiveScenarioId(prev => (prev === id ? nextList[0].id : prev));
    },
    [persistScenarios],
  );

  const addCalendarEvent = useCallback(
    (input: {
      dateKey: string;
      time: string;
      title: string;
      scenarioId?: string;
    }) => {
      const created: TeacherCalendarEvent = {
        id: uid('cal'),
        dateKey: input.dateKey,
        time: input.time.trim() || '10:00',
        title: input.title.trim() || 'Занятие',
        scenarioId: input.scenarioId,
        completed: false,
      };
      const next = [...eventsRef.current, created].sort((a, b) =>
        a.time.localeCompare(b.time),
      );
      persistEvents(next);
    },
    [persistEvents],
  );

  const toggleCalendarEvent = useCallback(
    (id: string) => {
      persistEvents(
        eventsRef.current.map(ev =>
          ev.id === id ? { ...ev, completed: !ev.completed } : ev,
        ),
      );
    },
    [persistEvents],
  );

  const deleteCalendarEvent = useCallback(
    (id: string) => {
      persistEvents(eventsRef.current.filter(ev => ev.id !== id));
    },
    [persistEvents],
  );

  const updateSettings = useCallback(
    (patch: Partial<TeacherSettings>) => {
      persistSettings({ ...settingsRef.current, ...patch });
    },
    [persistSettings],
  );

  const value = useMemo<TeacherContextValue>(
    () => ({
      scenarios,
      activeScenarioId,
      activeScenario,
      materials: INITIAL_MATERIALS,
      calendarEvents,
      settings,
      isLoaded,
      selectScenario,
      createScenario,
      createScenarioFromMaterial,
      createScenarioFromAssistantReply,
      updateScenarioTitle,
      updateScenarioSubject,
      addBlockToScenario,
      updateBlockInScenario,
      deleteBlockFromScenario,
      moveBlockInScenario,
      saveScenario,
      deleteScenario,
      addCalendarEvent,
      toggleCalendarEvent,
      deleteCalendarEvent,
      updateSettings,
    }),
    [
      activeScenario,
      activeScenarioId,
      addBlockToScenario,
      addCalendarEvent,
      calendarEvents,
      createScenario,
      createScenarioFromAssistantReply,
      createScenarioFromMaterial,
      deleteBlockFromScenario,
      deleteCalendarEvent,
      deleteScenario,
      isLoaded,
      moveBlockInScenario,
      saveScenario,
      scenarios,
      selectScenario,
      settings,
      toggleCalendarEvent,
      updateBlockInScenario,
      updateScenarioSubject,
      updateScenarioTitle,
      updateSettings,
    ],
  );

  return (
    <TeacherContext.Provider value={value}>{children}</TeacherContext.Provider>
  );
}

export function useTeacher(): TeacherContextValue {
  const ctx = useContext(TeacherContext);
  if (!ctx) {
    throw new Error('useTeacher must be used within TeacherProvider');
  }
  return ctx;
}
