"""Isolated tests for the Markdown-prompt tutor orchestration."""

import json
import os
import unittest
from unittest.mock import patch

from .tutor_orchestrator import call_json, continue_dialogue, create_state, start_diagnostic


TASK = {"title": "Уравнение", "description": "Реши 2x = 8", "goal": "Обоснуй решение."}
PLAN = [{
    "id": "stage_1", "title": "Понимание условия", "is_required": True,
    "completion_criterion": "Студент обосновывает итоговый вывод",
    "mastery_criteria": {str(level): f"Критерий {level}" for level in (0, 25, 50, 75, 100)},
}]


def diagnostic_result():
    return {
        "diagnostic_status": "ready", "discipline": "mathematics", "task_goal": "Решить задачу",
        "knowledge_level": "unknown", "confirmed_knowledge": [], "knowledge_gaps": [],
        "unverified_knowledge": [], "stage_plan": PLAN, "stage_updates": [],
        "current_stage_id": "stage_1", "new_session_required": False, "new_session_reason": None,
        "student_context": None, "visualization": None,
        "student_message": "Что известно из условия?",
    }


def evaluation(percent, completion="not_ready"):
    return {
        "answer_status": "partially_correct", "knowledge_level": "intermediate",
        "confirmed_knowledge": [], "knowledge_gaps": [], "unverified_knowledge": [],
        "student_claims": [], "errors": [],
        "stage_updates": [{
            "stage_id": "stage_1", "status": "completed" if percent == 100 else "in_progress",
            "mastery_percent": percent, "evidence": "Студент самостоятельно объяснил ход рассуждения.",
        }],
        "current_stage_id": None if percent == 100 else "stage_1",
        "recommended_question_type": None if percent == 100 else "reasoning",
        "recommended_support_level": None if percent == 100 else "medium",
        "next_step_focus": None if percent == 100 else "Проверка обоснования",
        "new_session_required": False, "new_session_reason": None,
        "completion": {"status": completion, "reason": "Проверка"},
    }


class PromptTransportTests(unittest.TestCase):
    def test_every_module_uses_system_prompt_and_its_markdown(self):
        responses = [json.dumps({})] * 6
        with patch.dict(os.environ, {"GIGACHAT_AUTH_KEY": "synthetic-key"}), \
             patch("server.tutor_orchestrator.gigachat.complete", side_effect=responses) as complete:
            for module in ("diagnostic", "evaluation", "tutor", "guardrail", "summary", "guardrail"):
                call_json(module, {"example": True})
        self.assertEqual(complete.call_count, 6)
        for call in complete.call_args_list:
            messages = call.args[1]
            self.assertIn("System Prompt", messages[0]["content"])
            self.assertIn("Prompt", messages[1]["content"])


class OrchestrationTests(unittest.TestCase):
    def setUp(self):
        self.state = create_state("linear-equations", TASK, "")

    def test_diagnostic_then_guardrail_creates_fixed_plan(self):
        with patch("server.tutor_orchestrator.call_json", side_effect=[
            diagnostic_result(), {"decision": "allow", "violations": [], "regeneration_guidance": None},
        ]) as call:
            reply = start_diagnostic(self.state)
        self.assertEqual(reply["text"], "Что известно из условия?")
        self.assertEqual(self.state["stage_plan"], PLAN)
        self.assertEqual([item.args[0] for item in call.call_args_list], ["diagnostic", "guardrail"])

    def test_evaluation_tutor_guardrail_updates_non_decreasing_visible_progress(self):
        self.state["stage_plan"] = PLAN
        self.state["stage_mastery"] = {"stage_1": 0}
        self.state["last_student_message"] = "Я считаю, что нужно объяснить ход решения."
        with patch("server.tutor_orchestrator.call_json", side_effect=[
            evaluation(25),
            {"dialogue_status": "continue", "current_stage_id": "stage_1", "question_type": "reasoning", "support_level": "medium", "evaluation_required": False, "new_session_required": False, "new_session_reason": None, "student_context": None, "visualization": None, "student_message": "Как ты обоснуешь этот шаг?"},
            {"decision": "allow", "violations": [], "regeneration_guidance": None},
        ]):
            reply = continue_dialogue(self.state)
        self.assertEqual(reply["text"], "Как ты обоснуешь этот шаг?")
        self.assertEqual(self.state["mastery_score"], 25)
        self.assertEqual(self.state["visible_progress"], 25)

    def test_ready_completion_uses_summary_then_guardrail(self):
        self.state["stage_plan"] = PLAN
        self.state["stage_mastery"] = {"stage_1": 75}
        self.state["last_student_message"] = "Я самостоятельно получил и обосновал итоговый вывод."
        with patch("server.tutor_orchestrator.call_json", side_effect=[
            evaluation(100, "ready"),
            {"summary_status": "ready", "student_context": None, "visualization": None, "student_message": "Ты самостоятельно справился с задачей."},
            {"decision": "allow", "violations": [], "regeneration_guidance": None},
        ]) as call:
            reply = continue_dialogue(self.state)
        self.assertTrue(self.state["complete"])
        self.assertEqual(self.state["visible_progress"], 100)
        self.assertEqual(reply["text"], "Ты самостоятельно справился с задачей.")
        self.assertEqual([item.args[0] for item in call.call_args_list], ["evaluation", "summary", "guardrail"])


if __name__ == "__main__":
    unittest.main()
