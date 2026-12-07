"""Chatbot asisten bisnis untuk owner: AI agent dengan tool calling (tanpa RAG)."""
from __future__ import annotations

from datetime import date

from .llm import LLMClient
from .prompts import OFF_TOPIC_HINT, build_system_prompt
from .repository import SalesRepository
from .tools import TOOL_SPECS, execute_tool


class BusinessAssistant:
    def __init__(self, llm: LLMClient, repo: SalesRepository, max_rounds: int = 5, reference_date: str = ""):
        self.llm, self.repo, self.max_rounds, self.reference_date = llm, repo, max_rounds, reference_date

    def _today(self) -> str:
        return self.reference_date or date.today().isoformat()

    def ask(self, message: str, history: list[dict] | None = None) -> dict:
        messages: list[dict] = [{"role": "system", "content": build_system_prompt(self._today())}]
        for turn in (history or [])[-10:]:
            messages.append({"role": turn["role"], "content": turn["content"]})
        messages.append({"role": "user", "content": message})

        used: list[str] = []
        for _ in range(self.max_rounds):
            msg = self.llm.chat(messages, tools=TOOL_SPECS)
            calls = msg.get("tool_calls") or []
            if not calls:
                answer = (msg.get("content") or "").strip() or OFF_TOPIC_HINT
                return {"answer": answer, "tools_used": used, "off_topic": not used}
            assistant_msg = {"role": "assistant", "content": msg.get("content") or "", "tool_calls": calls}
            if msg.get("_google_parts"):
                assistant_msg["_google_parts"] = msg["_google_parts"]
            messages.append(assistant_msg)
            for call in calls:
                fn = call["function"]
                used.append(fn["name"])
                result = execute_tool(self.repo, fn["name"], fn.get("arguments") or "{}")
                messages.append({"role": "tool", "tool_call_id": call.get("id", ""), "content": result})
        return {
            "answer": "Maaf, pertanyaan ini terlalu rumit untuk saya proses. Coba pecah menjadi pertanyaan yang lebih sederhana.",
            "tools_used": used,
            "off_topic": False,
        }
