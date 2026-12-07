"""Klien LLM tipis (OpenRouter / Gemini OpenAI-compat / Vertex AI Express Mode)."""
from __future__ import annotations

import json
import httpx


class LLMUnavailable(RuntimeError):
    """API LLM tidak dapat diakses, autentikasi ditolak, atau membalas tidak valid (HTTP 503)."""


class LLMTimeout(LLMUnavailable):
    """API LLM terlalu lama merespons / melebihi batas waktu (HTTP 504)."""


class LLMQuotaExceeded(LLMUnavailable):
    """Kuota gratis atau batas permintaan API LLM terlampaui (HTTP 429)."""


def _to_vertex_payload(messages: list[dict], tools: list[dict] | None) -> dict:
    """Konversi format messages/tools OpenAI ke format native Vertex AI generateContent."""
    system_texts: list[str] = []
    contents: list[dict] = []
    call_id_to_name: dict[str, str] = {}

    for m in messages:
        role = m.get("role")
        if role == "system":
            if m.get("content"):
                system_texts.append(str(m["content"]))
        elif role == "user":
            contents.append({"role": "user", "parts": [{"text": str(m.get("content") or "")}]})
        elif role == "assistant":
            # Gemini 3.x: kirim balik bagian asli (termasuk thoughtSignature) apa adanya
            raw_parts = m.get("_google_parts")
            if raw_parts:
                for tc in m.get("tool_calls") or []:
                    if tc.get("id"):
                        call_id_to_name[tc["id"]] = (tc.get("function") or {}).get("name", "")
                contents.append({"role": "model", "parts": raw_parts})
                continue
            parts: list[dict] = []
            if m.get("content"):
                parts.append({"text": str(m["content"])})
            for tc in m.get("tool_calls") or []:
                fn = tc.get("function") or {}
                name = fn.get("name", "")
                if tc.get("id"):
                    call_id_to_name[tc["id"]] = name
                raw_args = fn.get("arguments") or "{}"
                try:
                    args_obj = json.loads(raw_args) if isinstance(raw_args, str) else raw_args
                except ValueError:
                    args_obj = {}
                parts.append({"functionCall": {"name": name, "args": args_obj}})
            if parts:
                contents.append({"role": "model", "parts": parts})
        elif role == "tool":
            fn_name = call_id_to_name.get(m.get("tool_call_id", ""), "tool")
            raw_res = m.get("content") or "{}"
            try:
                res_obj = json.loads(raw_res) if isinstance(raw_res, str) else {"result": raw_res}
            except ValueError:
                res_obj = {"result": str(raw_res)}
            if not isinstance(res_obj, dict):
                res_obj = {"result": res_obj}
            fn_part = {"functionResponse": {"name": fn_name, "response": res_obj}}
            if contents and contents[-1]["role"] == "user" and "functionResponse" in contents[-1]["parts"][0]:
                contents[-1]["parts"].append(fn_part)
            else:
                contents.append({"role": "user", "parts": [fn_part]})

    payload: dict = {
        "contents": contents,
        "generationConfig": {"temperature": 0.2},
    }
    if system_texts:
        payload["systemInstruction"] = {"parts": [{"text": "\n\n".join(system_texts)}]}
    if tools:
        decls = []
        for t in tools:
            fn = t.get("function") or {}
            decl = {"name": fn.get("name"), "description": fn.get("description", "")}
            params = fn.get("parameters") or {}
            if params.get("properties"):
                decl["parameters"] = params
            decls.append(decl)
        payload["tools"] = [{"functionDeclarations": decls}]
    return payload


def _from_vertex_response(data: dict) -> dict:
    """Konversi respons native Vertex AI generateContent ke format message OpenAI."""
    parts = data["candidates"][0]["content"]["parts"]
    texts: list[str] = []
    tool_calls: list[dict] = []
    for i, part in enumerate(parts):
        if "text" in part and not part.get("thought"):
            texts.append(part["text"])
        if "functionCall" in part:
            fc = part["functionCall"]
            tool_calls.append({
                "id": f"call_{i}",
                "type": "function",
                "function": {
                    "name": fc["name"],
                    "arguments": json.dumps(fc.get("args") or {}),
                },
            })
    msg: dict = {"content": "\n".join(texts).strip()}
    if tool_calls:
        msg["tool_calls"] = tool_calls
        # Simpan bagian asli agar thoughtSignature dapat dikirim ulang (wajib di Gemini 3.x)
        msg["_google_parts"] = parts
    return msg


class LLMClient:
    def __init__(self, base_url: str, api_key: str, model: str, timeout: float = 30.0,
                 transport: httpx.BaseTransport | None = None):
        self.base_url, self.api_key, self.model, self.timeout = base_url.rstrip("/"), api_key, model, timeout
        self._transport = transport

    @property
    def _is_google_native(self) -> bool:
        return (
            "aiplatform.googleapis.com" in self.base_url
            or "generativelanguage.googleapis.com" in self.base_url
            or self.api_key.startswith("AQ.")
        )

    def chat(self, messages: list[dict], tools: list[dict] | None = None) -> dict:
        if not self.api_key:
            raise LLMUnavailable("Asisten bisnis sedang tidak tersedia (LLM_API_KEY belum diisi).")

        if self._is_google_native:
            if "aiplatform.googleapis.com" in self.base_url:
                url = f"{self.base_url}/publishers/google/models/{self.model}:generateContent"
            else:
                url = f"{self.base_url}/models/{self.model}:generateContent"
            headers = {"x-goog-api-key": self.api_key, "Content-Type": "application/json"}
            payload = _to_vertex_payload(messages, tools)
        else:
            url = f"{self.base_url}/chat/completions"
            headers = {"Authorization": f"Bearer {self.api_key}"}
            payload = {"model": self.model, "messages": messages, "temperature": 0.2}
            if tools:
                payload["tools"] = tools
                payload["tool_choice"] = "auto"

        try:
            with httpx.Client(timeout=self.timeout, transport=self._transport) as client:
                r = client.post(url, json=payload, headers=headers)
        except httpx.TimeoutException as exc:
            raise LLMTimeout(
                "Layanan AI membutuhkan waktu terlalu lama untuk merespons. Silakan coba lagi beberapa saat lagi."
            ) from exc
        except httpx.HTTPError as exc:
            raise LLMUnavailable(
                "Asisten bisnis sedang tidak tersedia karena layanan AI tidak dapat dihubungi. Silakan coba lagi nanti."
            ) from exc

        if r.status_code == 429:
            raise LLMQuotaExceeded(
                "Kuota gratis layanan AI sedang habis. Silakan coba lagi beberapa saat lagi."
            )
        if r.status_code in (408, 504):
            raise LLMTimeout(
                "Layanan AI membutuhkan waktu terlalu lama untuk merespons. Silakan coba lagi beberapa saat lagi."
            )
        if r.status_code in (401, 403):
            raise LLMUnavailable(
                "Asisten bisnis sedang tidak tersedia karena kunci API layanan AI tidak valid. Silakan hubungi pengelola."
            )
        if r.status_code != 200:
            detail = ""
            try:
                err_obj = r.json()
                if isinstance(err_obj, dict):
                    err_inner = err_obj.get("error")
                    if isinstance(err_inner, dict) and err_inner.get("message"):
                        detail = f" — {str(err_inner['message'])[:160]}"
                    elif isinstance(err_inner, str):
                        detail = f" — {err_inner[:160]}"
            except ValueError:
                pass
            raise LLMUnavailable(
                f"Asisten bisnis sedang tidak tersedia (layanan AI membalas HTTP {r.status_code}{detail}). Silakan coba lagi nanti."
            )

        try:
            data = r.json()
            if self._is_google_native:
                return _from_vertex_response(data)
            return data["choices"][0]["message"]
        except (KeyError, IndexError, ValueError, TypeError) as exc:
            raise LLMUnavailable(
                "Asisten bisnis sedang tidak tersedia karena balasan layanan AI tidak valid. Silakan coba lagi."
            ) from exc
