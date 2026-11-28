export type SubjectId = 'math' | 'physics' | 'cs';

export type TutorModel = 'GigaChat-2' | 'GigaChat-2-Pro' | 'GigaChat-2-Max' | 'GigaChat-3-Ultra';

export type BackendModule =
  | 'linear-equations'
  | 'physics'
  | 'binary-search'
  | 'custom'
  | 'lecture';

export interface BackendTask {
  title: string;
  description: string;
  goal: string;
  target?: number;
}

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export type AttachmentType = 'image' | 'file';

export interface MessageAttachment {
  uri: string;
  type: AttachmentType;
  name?: string;
  mimeType?: string;
  size?: number;
}

export type PhysicsForceLayer = 'gravity' | 'normal' | 'friction' | 'axes';

export interface InclinedPlaneWidgetData {
  type: 'inclined_plane';
  angleDeg?: number;
  activeLayers: PhysicsForceLayer[];
  caption?: string;
}

export interface MathStepWidgetData {
  type: 'math_step';
  title: string;
  expression: string;
  hint?: string;
  stepNumber?: number;
}

export interface ArrayPointersWidgetData {
  type: 'array_pointers';
  array: (number | string)[];
  left?: number;
  mid?: number;
  right?: number;
  caption?: string;
}

export interface TableVisualizationData {
  type: 'table';
  title?: string;
  data: {
    columns: string[];
    rows: string[][];
  };
}

export interface DiagramNode {
  id: string;
  label: string;
}

export interface DiagramEdge {
  source: string;
  target: string;
  label?: string | null;
  directed?: boolean;
}

export interface DiagramVisualizationData {
  type: 'diagram';
  title?: string;
  data: {
    nodes: DiagramNode[];
    edges: DiagramEdge[];
  };
}

export interface GraphSeries {
  label?: string;
  points: [number, number][];
  connect_points?: boolean;
}

export interface GraphFunction {
  label?: string;
  expression: string;
  x_min: number;
  x_max: number;
}

export interface GraphVisualizationData {
  type: 'graph';
  title?: string;
  data: {
    x_label?: string;
    y_label?: string;
    series?: GraphSeries[];
    functions?: GraphFunction[];
  };
}

export interface CodeVisualizationData {
  type: 'code';
  title?: string;
  data: {
    language: string;
    source: string;
    focus_line: number | null;
  };
}

export type BackendVisualization =
  | TableVisualizationData
  | DiagramVisualizationData
  | GraphVisualizationData
  | CodeVisualizationData;

export type VisualWidget =
  | InclinedPlaneWidgetData
  | MathStepWidgetData
  | ArrayPointersWidgetData
  | BackendVisualization;

export interface ChatMessage {
  id: string;
  role: 'user' | 'tutor';
  text: string;
  createdAt: string;
  requestId?: string;
  attachment?: MessageAttachment;
  antiCheatTriggered?: boolean;
  studentContext?: string | null;
  widget?: VisualWidget;
  isStuckRequest?: boolean;
}

export interface SessionSummary {
  studentConclusion: string;
  resolvedMistakes: string[];
  antiCheatCount: number;
  stuckCount: number;
  totalSteps: number;
  completedAt: string;
}

export interface ChatSession {
  id: string;
  topicId?: string;
  replyModel?: TutorModel | null;
  backendToken?: string;
  module?: BackendModule;
  awaitingTask?: boolean;
  visibleProgress?: number;
  subject: SubjectId;
  title: string;
  taskCondition: string | null;
  taskAttachment?: MessageAttachment;
  currentStep: number;
  totalSteps: number;
  difficulty: DifficultyLevel;
  antiCheatCount: number;
  stuckCount: number;
  isCompleted: boolean;
  summary?: SessionSummary;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateSessionInput {
  subject: SubjectId;
  module?: BackendModule;
  topic?: { id: string; title: string };
  initialTaskText?: string;
  initialAttachment?: MessageAttachment;
}

export interface SendMessageInput {
  sessionId: string;
  text: string;
  attachment?: MessageAttachment;
  isStuck?: boolean;
  requestId?: string;
  model?: TutorModel | null;
}

export interface DetectedMistakeInfo {
  mistakeText: string;
  insightText: string;
}

export interface TutorTurnResponse {
  tutorMessage: ChatMessage;
  nextStep: number;
  visibleProgress?: number;
  awaitingTask?: boolean;
  difficulty: DifficultyLevel;
  antiCheatTriggered: boolean;
  isCompleted: boolean;
  summary?: SessionSummary;
  taskTitle?: string;
  taskCondition?: string;
  mistakeDetected?: DetectedMistakeInfo;
  syncedMessages?: ChatMessage[];
}

export interface MistakeLogEntry {
  id: string;
  chatId: string;
  subject: SubjectId;
  topic: string;
  mistakeText: string;
  insightText: string;
  resolved: boolean;
  createdAt: string;
}

export type ActivityByDate = Record<string, number>;

export interface SubjectProgressStats {
  subject: SubjectId;
  completedTasks: number;
  totalStepsDone: number;
  activeChats: number;
  progressPercent: number;
}

export interface AppStats {
  streakDays: number;
  todaySteps: number;
  dailyGoal: number;
  solvedTasksCount: number;
  totalStepsCompleted: number;
  antiCheatBlockedCount: number;
  bySubject: Record<SubjectId, SubjectProgressStats>;
}
