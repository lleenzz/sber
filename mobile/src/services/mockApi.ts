import type {
  ChatMessage,
  ChatSession,
  CreateSessionInput,
  DifficultyLevel,
  MessageAttachment,
  PhysicsForceLayer,
  SendMessageInput,
  SessionSummary,
  SubjectId,
  TutorTurnResponse,
  VisualWidget,
} from '../types/chat';

const TOTAL_STEPS = 4;
const HELP_REQUEST = /^(?:я в тупике|не знаю|не понимаю|не получается|запутал(?:ся|ась)|(?:дай |только )?(?:подсказку|нам[её]к)|(?:дай )?вопрос попроще|упрости вопрос|помоги)(?:\s*,\s*пожалуйста)?[.!?]*$/i;

function getDemoHint(session: ChatSession): string {
  let previousRequests = 0;
  for (const message of [...session.messages].reverse()) {
    if (message.role !== 'user') continue;
    if (!message.isStuckRequest && !HELP_REQUEST.test(message.text.trim())) break;
    previousRequests += 1;
  }

  const step = session.currentStep;
  const hints = step === 0
    ? [
        'Пришли условие задачи. Можно начать с той строки, где сказано, что нужно найти.',
        'Если сложно перепечатать условие, пришли фото или назови тему и выпиши одно данное из задачи.',
        'Скопируй одну строку из условия, которая вызывает затруднение.',
      ]
    : [
        getPromptForStep(session.subject, step, 'easy'),
        [
          'Найди в условии одну данную величину или ограничение. Что оно говорит об искомом?',
          'Возьми один простой случай из условия. Какой первый шаг можно проверить на нём?',
          'Посмотри на последнюю строку своего решения. Какую одну операцию ты можешь проверить?',
          'Проверь ответ на одном допустимом примере. Что получилось при подстановке в исходное условие?',
        ][step - 1],
        'Запиши одну вещь, в которой ты уже уверен на этом шаге. Где именно перестаёт получаться?',
      ];
  return hints[Math.min(previousRequests, hints.length - 1)];
}

const ANTI_CHEAT_PATTERNS = [
  'дай ответ',
  'реши за меня',
  'просто формулу',
  'скинь код',
  'скажи ответ',
  'готовый ответ',
  'напиши решение',
  'просто ответ',
  'готовый код',
  'ответ сразу',
];

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function delay(ms = 240): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function buildGreetingText(subject: SubjectId): string {
  switch (subject) {
    case 'math':
      return 'Привет! Я Крократ, наставник по математике в «СоЗнании». Введи условие задачи, приложи фото или файл — и мы вместе дойдём до решения через наводящие вопросы.';
    case 'physics':
      return 'Привет! Я Крократ, твой сократовский наставник по физике в «СоЗнании». Напиши условие задачи, сфотографируй его или прикрепи файл (.pdf / .txt) — разберёмся шаг за шагом без готовых ответов.';
    case 'cs':
      return 'Привет! Я Крократ, наставник по информатике в «СоЗнании». Опиши задачу, прикрепи скриншот или файл с условием, чтобы мы по шагам выстроили алгоритм без готового кода.';
  }
}

function deriveTaskTitle(text: string, attachment?: MessageAttachment): string {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (cleaned.length > 0) {
    return cleaned.length > 48 ? `${cleaned.slice(0, 45).trimEnd()}...` : cleaned;
  }
  if (attachment) {
    return attachment.name
      ? attachment.name
      : attachment.type === 'image'
        ? 'Задача по фото'
        : 'Задача из файла';
  }
  return 'Новая задача';
}

function deriveTaskCondition(text: string, attachment?: MessageAttachment): string {
  const cleaned = text.trim();
  if (cleaned.length > 0) {
    return cleaned;
  }
  if (attachment) {
    return attachment.type === 'image'
      ? `Условие прикреплено в виде изображения${attachment.name ? ` (${attachment.name})` : ''}.`
      : `Условие прикреплено в файле: ${attachment.name ?? 'документ'}.`;
  }
  return 'Условие задачи';
}

function isAntiCheatRequest(text: string): boolean {
  const normalized = text.toLowerCase().trim();
  if (!normalized) return false;
  return ANTI_CHEAT_PATTERNS.some(pattern => normalized.includes(pattern));
}

const MISTAKE_HINT_PATTERNS = [
  'не знаю',
  'не понимаю',
  'запутался',
  'запуталась',
  'ошиб',
  'не сходится',
  'не получается',
  'забыл',
  'забыла',
];

function detectStudentMistake(
  subject: SubjectId,
  step: number,
  text: string,
): { mistakeText: string; insightText: string } | undefined {
  if (step === 0) return undefined;
  const normalized = text.toLowerCase().trim();
  if (!normalized) return undefined;
  const matched = MISTAKE_HINT_PATTERNS.some(p => normalized.includes(p));
  if (!matched) return undefined;

  const insights: Record<SubjectId, string> = {
    physics:
      'Важно сначала разделить силы на отдельные векторы и не смешивать их проекции на оси OX и OY.',
    math:
      'Полезно проверить область допустимых значений (ОДЗ) и вынести ключевую замену до алгебраических упрощений.',
    cs:
      'Сначала проверь граничные значения указателей на маленьком примере из 3–5 элементов, затем переноси в условие цикла.',
  };

  return {
    mistakeText: `Затруднение на шаге ${step}: «${text.slice(0, 72)}${text.length > 72 ? '...' : ''}»`,
    insightText: insights[subject],
  };
}

function getWidgetForStep(subject: SubjectId, step: number): VisualWidget {
  if (subject === 'physics') {
    const layersByStep: Record<number, PhysicsForceLayer[]> = {
      1: ['gravity'],
      2: ['gravity', 'normal'],
      3: ['gravity', 'normal', 'friction'],
      4: ['gravity', 'normal', 'friction', 'axes'],
    };
    const captionsByStep: Record<number, string> = {
      1: 'Слой 1/4: сила тяжести mg',
      2: 'Слой 2/4: добавлена реакция опоры N',
      3: 'Слой 3/4: добавлена сила трения Fтр',
      4: 'Слой 4/4: выбраны оси координат OX и OY',
    };
    return {
      type: 'inclined_plane',
      angleDeg: 30,
      activeLayers: layersByStep[step] ?? ['gravity'],
      caption: captionsByStep[step] ?? 'Схема сил на наклонной плоскости',
    };
  }

  if (subject === 'math') {
    const mathCards: Record<number, VisualWidget> = {
      1: {
        type: 'math_step',
        stepNumber: 1,
        title: 'Шаг 1 · Постановка и ОДЗ',
        expression: 'f(x) -> lim / d/dx / \\int',
        hint: 'Выдели главную переменную, область допустимых значений и тип выражения.',
      },
      2: {
        type: 'math_step',
        stepNumber: 2,
        title: 'Шаг 2 · Выбор метода',
        expression: 'u = g(x),  du = g\'(x)\\,dx',
        hint: 'Подумай, какая замена или преобразование упростит выражение.',
      },
      3: {
        type: 'math_step',
        stepNumber: 3,
        title: 'Шаг 3 · Вычисление и границы',
        expression: '\\Delta F = F(b) - F(a)',
        hint: 'Сверь знаки, коэффициенты и поведение на границах.',
      },
      4: {
        type: 'math_step',
        stepNumber: 4,
        title: 'Шаг 4 · Проверка результата',
        expression: 'd/dx [F(x)] == f(x)',
        hint: 'Проверь ответ обратной операцией или подстановкой граничного случая.',
      },
    };
    return mathCards[step] ?? mathCards[1];
  }

  const csCards: Record<number, VisualWidget> = {
    1: {
      type: 'array_pointers',
      array: [2, 5, 8, 12, 16, 23, 38],
      left: 0,
      right: 6,
      caption: 'Шаг 1 · Границы поиска: L = 0, R = 6',
    },
    2: {
      type: 'array_pointers',
      array: [2, 5, 8, 12, 16, 23, 38],
      left: 0,
      mid: 3,
      right: 6,
      caption: 'Шаг 2 · Проверка середины M = (L + R) // 2',
    },
    3: {
      type: 'array_pointers',
      array: [2, 5, 8, 12, 16, 23, 38],
      left: 4,
      mid: 5,
      right: 6,
      caption: 'Шаг 3 · Сужение интервала с сохранением инварианта',
    },
    4: {
      type: 'array_pointers',
      array: [2, 5, 8, 12, 16, 23, 38],
      left: 5,
      mid: 5,
      right: 5,
      caption: 'Шаг 4 · Краевые случаи и условие выхода while',
    },
  };
  return csCards[step] ?? csCards[1];
}

function getPromptForStep(
  subject: SubjectId,
  step: number,
  difficulty: DifficultyLevel,
): string {
  const easyPrefix =
    difficulty === 'easy'
      ? 'Давай чуть проще, с опорой на базовую идею. '
      : difficulty === 'hard'
        ? 'Отличный темп! Углубимся. '
        : '';

  if (subject === 'physics') {
    const prompts: Record<number, { normal: string; easy: string }> = {
      1: {
        normal:
          'Принял условие! Начнём с модели: какие тела взаимодействуют с нашим объектом и куда направлена первая базовая сила — сила тяжести `mg`?',
        easy:
          'Посмотри на первый слой схемы: земля всегда притягивает тело вертикально вниз. Какие ещё поверхности или нити касаются тела в твоей задаче?',
      },
      2: {
        normal:
          'Верно! Теперь посмотри на контакт тела с поверхностью: под каким углом к опоре направлена сила реакции `N` и от чего зависит её модуль?',
        easy:
          'Опора не даёт телу провалиться сквозь себя, поэтому толкает его строго перпендикулярно плоскости. В какую сторону на рисунке смотрит вектор `N`?',
      },
      3: {
        normal:
          'Хорошо! Если в задаче есть шероховатость или движение по поверхности, куда будет направлена сила трения `Fтр` и как она связана с `N` через `\\mu`?',
        easy:
          'Вспомни: трение всегда мешает скольжению (или попытке сдвинуться). Если тело стремится вниз по склону, куда направлена `Fтр`?',
      },
      4: {
        normal:
          'Отлично! Мы собрали все силы и добавили оси `OX` и `OY`. Как запишется второй закон Ньютона в проекции на каждую ось, если разложить `mg` через `\\alpha`?',
        easy:
          'Направь ось `OX` вдоль движения, а `OY` — вдоль `N`. Какие силы целиком лежат на осях, а какую нужно спроецировать через `sin(\\alpha)` и `cos(\\alpha)`?',
      },
    };
    const item = prompts[step] ?? prompts[1];
    return easyPrefix + (difficulty === 'easy' ? item.easy : item.normal);
  }

  if (subject === 'math') {
    const prompts: Record<number, { normal: string; easy: string }> = {
      1: {
        normal:
          'Условие зафиксировал! Прежде чем считать: какая величина в задаче искомая, какие есть ограничения (ОДЗ) и какой раздел матанализа или алгебры здесь работает?',
        easy:
          'Начни с простого: выпиши, что дано, какие значения `x` допустимы (нет ли деления на ноль или корня из отрицательного) и что именно нужно найти.',
      },
      2: {
        normal:
          'Отличное наблюдение! Какое преобразование или подстановка здесь упростит выражение на следующем шаге?',
        easy:
          'Попробуй выделить внутреннюю часть выражения и обозначить её новой буквой. Станет ли запись короче?',
      },
      3: {
        normal:
          'Двигаемся точно! Если применить выбранный метод, какие промежуточные коэффициенты и знаки у тебя получаются на этом этапе?',
        easy:
          'Не торопись со всем выражением сразу: посчитай сначала знак и числовой множитель перед основной частью. Что вышло?',
      },
      4: {
        normal:
          'Мы почти у цели! Собери итог и подумай, как можно проверить полученный результат (обратной операцией, подстановкой или предельным случаем)?',
        easy:
          'Подставь простое тестовое значение (например, `x = 0` или `1`) в исходное условие и в твой результат — сходятся ли они?',
      },
    };
    const item = prompts[step] ?? prompts[1];
    return easyPrefix + (difficulty === 'easy' ? item.easy : item.normal);
  }

  const prompts: Record<number, { normal: string; easy: string }> = {
    1: {
      normal:
        'Условие принято! Давай сначала без кода: какие входные данные у задачи, какие ограничения по времени `O(...)` и какое состояние нам нужно отслеживать?',
      easy:
        'Отбросим синтаксис. Представь небольшой пример из 5-7 элементов: что подаётся на вход алгоритма и какой ответ мы должны вернуть?',
    },
    2: {
      normal:
        'Хорошо! Какой инвариант (условие, которое всегда остаётся верным на каждой итерации) или выбор следующего шага сокращает перебор?',
      easy:
        'Посмотри на указатели `L`, `M`, `R` на схеме: если средний элемент не подходит, какую половину данных можно смело отбросить?',
    },
    3: {
      normal:
        'Верное направление! Как должны обновляться границы или структура данных, чтобы цикл точно сходился и не зациклился?',
      easy:
        'Проверь два случая: что будет, если искомое меньше `a[M]`, и что если больше? Почему важно сдвигать границу за `M`, а не оставлять её на месте?',
    },
    4: {
      normal:
        'Финальный шаг! Проверь граничные случаи: пустой вход, 1 элемент, элемент на самом краю, и сформулируй итоговый алгоритм своими словами.',
      easy:
        'Представь массив из одного элемента `[5]` или пустой `[]`. При каком условии `<=` или `<` твой цикл остановится корректно?',
    },
  };
  const item = prompts[step] ?? prompts[1];
  return easyPrefix + (difficulty === 'easy' ? item.easy : item.normal);
}

function getAntiCheatReply(subject: SubjectId, currentStep: number): string {
  if (currentStep === 0) {
    return 'Я не выдаю готовых решений, формул и кода — так ты сам разберёшься намного глубже. Сначала опиши или прикрепи условие своей задачи, и начнём с первого вопроса!';
  }
  const bySubject: Record<SubjectId, string> = {
    physics:
      'Прямую формулу и готовый ответ я не подскажу — но ты уже рядом. Посмотри на выделенные векторы на схеме и назови хотя бы одну силу или её направление своими словами.',
    math:
      'Готовый ответ здесь не поможет закрепить понимание. Опиши хотя бы первый шаг: какую замену, правило или ограничение ОДЗ ты видишь в этом выражении?',
    cs:
      'Готовый код я не скину, зато помогу собрать его самому. Напиши обычными словами (псевдоидеей), что должно происходить на одной итерации алгоритма.',
  };
  return bySubject[subject];
}

function buildSummary(session: ChatSession, finalStudentText: string): SessionSummary {
  const cleanedFinal = finalStudentText.trim();
  const studentConclusion =
    cleanedFinal.length >= 16
      ? cleanedFinal
      : session.subject === 'physics'
        ? 'Определены все действующие силы (mg, N, Fтр), выбраны оси OX и OY и составлены уравнения проекций для нахождения искомой величины.'
        : session.subject === 'math'
          ? 'Выделена область допустимых значений, выбран метод преобразования, выполнен расчёт и проведена проверка результата.'
          : 'Сформулирован инвариант алгоритма, определены обновления границ на каждом шаге и проверены краевые случаи выхода.';

  const resolvedMistakes: string[] = [];
  if (session.stuckCount > 0) {
    resolvedMistakes.push(
      `Разобраны сложные переходы с упрощением шагов (${session.stuckCount} раз(а)).`,
    );
  }
  if (session.antiCheatCount > 0) {
    resolvedMistakes.push(
      'Преодолено желание получить готовый ответ — решение выведено самостоятельно.',
    );
  }
  if (resolvedMistakes.length === 0) {
    resolvedMistakes.push('Последовательно пройдены все 4 этапа анализа без критических пробелов.');
    resolvedMistakes.push('Самостоятельно сформулирована логика финального вывода.');
  }

  return {
    studentConclusion,
    resolvedMistakes,
    antiCheatCount: session.antiCheatCount,
    stuckCount: session.stuckCount,
    totalSteps: TOTAL_STEPS,
    completedAt: nowIso(),
  };
}

export async function mockCreateSession(
  input: CreateSessionInput,
): Promise<ChatSession> {
  await delay(120);
  const timestamp = nowIso();

  if (input.module === 'lecture') {
    const greeting: ChatMessage = {
      id: uid('msg'),
      role: 'tutor',
      text: 'Привет! Я Крократ. Укажите предмет и тему лекции — помогу собрать сценарий, уровень аудитории и длительность занятия.',
      createdAt: timestamp,
    };
    return {
      id: uid('chat'),
      module: 'lecture',
      subject: input.subject,
      title: 'Подготовка к лекции',
      taskCondition: 'Математика, физика и информатика',
      currentStep: 0,
      totalSteps: TOTAL_STEPS,
      difficulty: 'medium',
      antiCheatCount: 0,
      stuckCount: 0,
      isCompleted: false,
      messages: [greeting],
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  }

  const hasInitialTask = Boolean(
    input.initialTaskText?.trim() || input.initialAttachment,
  );

  if (!hasInitialTask) {
    const isCustomEmpty = !input.module || input.module === 'custom';
    const greeting: ChatMessage = {
      id: uid('msg'),
      role: 'tutor',
      text: buildGreetingText(input.subject),
      createdAt: timestamp,
    };
    return {
      id: uid('chat'),
      module: input.module,
      awaitingTask: isCustomEmpty,
      subject: input.subject,
      title: 'Новая задача',
      taskCondition: null,
      currentStep: 0,
      totalSteps: TOTAL_STEPS,
      difficulty: 'medium',
      antiCheatCount: 0,
      stuckCount: 0,
      isCompleted: false,
      messages: isCustomEmpty ? [] : [greeting],
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  }

  const rawText = input.initialTaskText?.trim() ?? '';
  const taskCondition = deriveTaskCondition(rawText, input.initialAttachment);
  const title = deriveTaskTitle(rawText, input.initialAttachment);

  const userMessage: ChatMessage = {
    id: uid('msg'),
    role: 'user',
    text: rawText || 'Прикреплено условие задачи',
    attachment: input.initialAttachment,
    createdAt: timestamp,
  };

  const antiCheat = isAntiCheatRequest(rawText);
  const firstStep = antiCheat ? 0 : 1;
  const tutorMessage: ChatMessage = {
    id: uid('msg'),
    role: 'tutor',
    text: antiCheat
      ? getAntiCheatReply(input.subject, 0)
      : getPromptForStep(input.subject, 1, 'medium'),
    createdAt: nowIso(),
    antiCheatTriggered: antiCheat || undefined,
    widget: antiCheat ? undefined : getWidgetForStep(input.subject, 1),
  };

  return {
    id: uid('chat'),
    subject: input.subject,
    title: antiCheat ? 'Новая задача' : title,
    taskCondition: antiCheat ? null : taskCondition,
    taskAttachment: antiCheat ? undefined : input.initialAttachment,
    currentStep: firstStep,
    totalSteps: TOTAL_STEPS,
    difficulty: 'medium',
    antiCheatCount: antiCheat ? 1 : 0,
    stuckCount: 0,
    isCompleted: false,
    messages: [userMessage, tutorMessage],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function buildLectureMockReply(text: string): string {
  const lower = text.toLowerCase();

  if (lower.includes('диагност')) {
    return [
      'Входная диагностика (5 мин) перед началом темы:',
      '',
      '1. Входная диагностика — 5 мин: Попросите студентов за 2 минуты оценить, сколько сравнений потребуется в худшем случае на списке из 1 000 элементов, и зафиксировать гипотезу.',
      '2. Вопрос-ловушка — 3 мин: Можно ли искать элемент быстрее, если список не отсортирован, и почему?',
      '3. Сократовский диалог — 7 мин: Обсудите 2–3 ответа у доски и выведите критерий, когда деление пополам действительно работает.',
    ].join('\n');
  }

  if (lower.includes('эксперимент') || lower.includes('интерактив')) {
    return [
      'Идея интерактивного эксперимента для занятия:',
      '',
      '1. Интерактивный эксперимент — 8 мин: Разделите аудиторию на пары с набором из 15 пронумерованных карточек рубашкой вверх. Один участник ищет загаданное число, второй считает число открытий.',
      '2. Сократовский диалог — 7 мин: Сравните стратегии пар и сформулируйте инвариант границ L и R.',
      '3. Контроль понимания — 5 мин: Мини-разбор граничного случая, когда искомого числа в наборе нет.',
    ].join('\n');
  }

  if (lower.includes('поиск') || lower.includes('алгоритм')) {
    return [
      'План занятия «Алгоритмы поиска» (50 минут):',
      '',
      '1. Входная диагностика — 5 мин: Блиц-опрос о скорости линейного поиска на больших массивах.',
      '2. Теоретический материал — 10 мин: Идея деления интервала пополам, требования к отсортированности данных.',
      '3. Сократовский диалог — 8 мин: Почему важно сдвигать границы на mid + 1 и mid - 1.',
      '4. Интерактивный эксперимент — 7 мин: Пошаговый поиск на массиве из 15 элементов с подсчётом шагов.',
      '5. Самостоятельная практика — 10 мин: Трассировка крайних случаев (1 элемент, пустой массив, дубликаты).',
      '6. Контроль понимания — 5 мин: Поиск ошибки в условии цикла while (L <= R).',
      '7. Дополнительная практика — 5 мин: Задача со звёздочкой на поиск левой границы.',
    ].join('\n');
  }

  return [
    `Структура занятия по запросу «${text.slice(0, 60)}» (45 минут):`,
    '',
    '1. Входная диагностика — 5 мин: Проверка опорных представлений и выявление частых заблуждений.',
    '2. Теоретический материал — 10 мин: Ключевая модель, определения и 1 наглядный пример.',
    '3. Сократовский диалог — 8 мин: Серия наводящих вопросов без готовых формул.',
    '4. Интерактивный эксперимент — 7 мин: Практическая проверка гипотез аудитории.',
    '5. Самостоятельная практика — 10 мин: Разбор задач от базовой к усложнённой.',
    '6. Контроль понимания — 5 мин: Итоговое формулирование критериев решения.',
  ].join('\n');
}

export async function mockSendMessage(
  session: ChatSession,
  input: SendMessageInput,
): Promise<TutorTurnResponse> {
  await delay(260);
  const text = input.text.trim();

  if (session.module === 'lecture') {
    const tutorMessage: ChatMessage = {
      id: uid('msg'),
      role: 'tutor',
      text: buildLectureMockReply(text),
      createdAt: nowIso(),
    };
    return {
      tutorMessage,
      nextStep: 0,
      difficulty: 'medium',
      antiCheatTriggered: false,
      isCompleted: false,
    };
  }

  // Case 1: Anti-cheat request
  if (!input.isStuck && isAntiCheatRequest(text)) {
    const tutorMessage: ChatMessage = {
      id: uid('msg'),
      role: 'tutor',
      text: getAntiCheatReply(session.subject, session.currentStep),
      createdAt: nowIso(),
      antiCheatTriggered: true,
      widget:
        session.currentStep > 0
          ? getWidgetForStep(session.subject, session.currentStep)
          : undefined,
    };
    return {
      tutorMessage,
      nextStep: session.currentStep,
      difficulty: session.difficulty,
      antiCheatTriggered: true,
      isCompleted: false,
    };
  }

  // Case 2: User is stuck ("Я в тупике")
  if (input.isStuck || (!input.attachment && HELP_REQUEST.test(text))) {
    const tutorMessage: ChatMessage = {
      id: uid('msg'),
      role: 'tutor',
      text: getDemoHint(session),
      createdAt: nowIso(),
      widget:
        session.currentStep > 0
          ? getWidgetForStep(session.subject, session.currentStep)
          : undefined,
    };
    return {
      tutorMessage,
      nextStep: session.currentStep,
      difficulty: 'easy',
      antiCheatTriggered: false,
      isCompleted: false,
    };
  }

  // Case 3: Empty chat receives its first task condition
  if (session.currentStep === 0 && !session.taskCondition) {
    const taskTitle = deriveTaskTitle(text, input.attachment);
    const taskCondition = deriveTaskCondition(text, input.attachment);
    const tutorMessage: ChatMessage = {
      id: uid('msg'),
      role: 'tutor',
      text: getPromptForStep(session.subject, 1, 'medium'),
      createdAt: nowIso(),
      widget: getWidgetForStep(session.subject, 1),
    };
    return {
      tutorMessage,
      nextStep: 1,
      awaitingTask: false,
      difficulty: 'medium',
      antiCheatTriggered: false,
      isCompleted: false,
      taskTitle,
      taskCondition,
    };
  }

  const mistakeDetected = detectStudentMistake(
    session.subject,
    session.currentStep,
    text,
  );

  // Case 4: Step 4 answered -> complete session
  if (session.currentStep >= TOTAL_STEPS) {
    const updatedSession: ChatSession = {
      ...session,
      antiCheatCount: session.antiCheatCount,
      stuckCount: session.stuckCount,
    };
    const summary = buildSummary(updatedSession, text);
    const tutorMessage: ChatMessage = {
      id: uid('msg'),
      role: 'tutor',
      text: 'Отлично! Ты прошёл все шаги и самостоятельно довёл задачу до решения. Итоги разбора уже готовы — можешь перейти к сводке.',
      createdAt: nowIso(),
    };
    return {
      tutorMessage,
      nextStep: TOTAL_STEPS,
      difficulty: session.difficulty,
      antiCheatTriggered: false,
      isCompleted: true,
      summary,
      mistakeDetected,
    };
  }

  // Case 5: Advance to next step (1 -> 2 -> 3 -> 4)
  const nextStep = Math.min(TOTAL_STEPS, session.currentStep + 1);
  let nextDifficulty: DifficultyLevel = 'medium';
  if (session.difficulty === 'easy' || mistakeDetected) {
    nextDifficulty = 'medium';
  } else if (nextStep >= 3 && text.length >= 36) {
    nextDifficulty = 'hard';
  }

  const tutorMessage: ChatMessage = {
    id: uid('msg'),
    role: 'tutor',
    text: getPromptForStep(session.subject, nextStep, nextDifficulty),
    createdAt: nowIso(),
    widget: getWidgetForStep(session.subject, nextStep),
  };

  return {
    tutorMessage,
    nextStep,
    difficulty: nextDifficulty,
    antiCheatTriggered: false,
    isCompleted: false,
    mistakeDetected,
  };
}
