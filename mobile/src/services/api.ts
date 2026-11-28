import type {
  ChatSession,
  CreateSessionInput,
  SendMessageInput,
  TutorTurnResponse,
} from '../types/chat';
import { API_BASE_URL, USE_MOCK } from './config';
import { mockCreateSession, mockSendMessage } from './mockApi';

/**
 * Backend API reference (observed in server/main.py):
 * - GET  /health
 * - POST /sessions?module=physics|binary-search -> { token, session }
 * - GET  /session (Authorization: Bearer <token>) -> { task, messages, complete, solution }
 * - POST /session/turns (Authorization: Bearer <token>, body: { request_id, text, simpler })
 *     -> { task, messages, complete, solution }
 *
 * When USE_MOCK is false and API_BASE_URL is configured, these functions can
 * be wired to the FastAPI backend endpoints above.
 */

export async function createSessionApi(
  input: CreateSessionInput,
): Promise<ChatSession> {
  if (USE_MOCK || !API_BASE_URL) {
    return mockCreateSession(input);
  }

  const moduleParam = input.subject === 'cs' ? 'binary-search' : 'physics';
  const response = await fetch(`${API_BASE_URL}/sessions?module=${moduleParam}`, {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return mockCreateSession(input);
}

export async function sendMessageApi(
  session: ChatSession,
  input: SendMessageInput,
): Promise<TutorTurnResponse> {
  if (USE_MOCK || !API_BASE_URL) {
    return mockSendMessage(session, input);
  }

  const response = await fetch(`${API_BASE_URL}/session/turns`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      request_id: `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`,
      text: input.isStuck ? '' : input.text,
      simpler: Boolean(input.isStuck),
    }),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return mockSendMessage(session, input);
}
