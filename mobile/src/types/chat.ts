export type SubjectId = 'physics' | 'math' | 'cs';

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

export type VisualWidget =
  | InclinedPlaneWidgetData
  | MathStepWidgetData
  | ArrayPointersWidgetData;

export interface ChatMessage {
  id: string;
  role: 'user' | 'tutor';
  text: string;
  createdAt: string;
  attachment?: MessageAttachment;
  antiCheatTriggered?: boolean;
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
  backendToken?: string;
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
  initialTaskText?: string;
  initialAttachment?: MessageAttachment;
}

export interface SendMessageInput {
  sessionId: string;
  text: string;
  attachment?: MessageAttachment;
  isStuck?: boolean;
  requestId?: string;
}

export interface DetectedMistakeInfo {
  mistakeText: string;
  insightText: string;
}

export interface TutorTurnResponse {
  tutorMessage: ChatMessage;
  nextStep: number;
  difficulty: DifficultyLevel;
  antiCheatTriggered: boolean;
  isCompleted: boolean;
  summary?: SessionSummary;
  taskTitle?: string;
  taskCondition?: string;
  mistakeDetected?: DetectedMistakeInfo;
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
