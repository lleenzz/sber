import type { SubjectId } from './chat';

export type UserRole = 'student' | 'teacher';

export type LessonBlockCategory =
  | 'diagnostic'
  | 'theory'
  | 'socratic'
  | 'experiment'
  | 'practice'
  | 'check'
  | 'extra';

export interface LessonBlock {
  id: string;
  title: string;
  durationMin: number;
  category: LessonBlockCategory;
  notes?: string;
}

export interface LessonScenario {
  id: string;
  title: string;
  subject: SubjectId;
  status: 'draft' | 'saved';
  blocks: LessonBlock[];
  sourceMaterialId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherMaterial {
  id: string;
  title: string;
  format: 'PDF' | 'TXT' | 'DOCX';
  subject: SubjectId;
  sizeLabel: string;
  description: string;
  suggestedTitle: string;
  suggestedBlocks: Omit<LessonBlock, 'id'>[];
}

export interface TeacherCalendarEvent {
  id: string;
  dateKey: string;
  time: string;
  title: string;
  scenarioId?: string;
  completed: boolean;
}

export interface TeacherSettings {
  weeklyGoalLessons: number;
  remindersEnabled: boolean;
  socraticHintsEnabled: boolean;
}
