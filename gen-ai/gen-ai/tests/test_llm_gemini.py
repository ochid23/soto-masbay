"""Unit test konversi payload/respons native Gemini 3.x (thoughtSignature & parallel tool calls)."""
from service.app.chatbot.llm import _from_vertex_response, _to_vertex_payload


def test_thought_signature_preserved_and_parallel_tool_responses_merged():
    raw_resp = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {"thought": True, "text": "internal thinking"},
                        {
                            "functionCall": {"name": "get_sales_summary", "args": {"start": "2026-10-01"}},
                            "thoughtSignature": "sig_abc_123",
                        },
                        {
                            "functionCall": {"name": "get_top_menus", "args": {"limit": 5}},
                            "thoughtSignature": "sig_def_456",
                        },
                    ]
                }
            }
        ]
    }

    msg = _from_vertex_response(raw_resp)
    assert msg["content"] == ""
    assert len(msg["tool_calls"]) == 2
    assert msg["_google_parts"] == raw_resp["candidates"][0]["content"]["parts"]

    messages = [
        {"role": "system", "content": "Kamu asisten bisnis."},
        {"role": "user", "content": "omzet dan menu terlaris oktober"},
        {"role": "assistant", "content": "", "tool_calls": msg["tool_calls"], "_google_parts": msg["_google_parts"]},
        {"role": "tool", "tool_call_id": "call_1", "content": '{"total_revenue": 100000}'},
        {"role": "tool", "tool_call_id": "call_2", "content": '{"items": ["Soto Ayam"]}'},
    ]

    payload = _to_vertex_payload(messages, tools=None)
    assert len(payload["contents"]) == 3
    # Turn 1: model parts echoed verbatim with thoughtSignature
    model_parts = payload["contents"][1]["parts"]
    assert model_parts[1]["thoughtSignature"] == "sig_abc_123"
    assert model_parts[2]["thoughtSignature"] == "sig_def_456"
    # Turn 2: both tool responses merged into a single user turn
    tool_parts = payload["contents"][2]["parts"]
    assert payload["contents"][2]["role"] == "user"
    assert len(tool_parts) == 2
    assert tool_parts[0]["functionResponse"]["name"] == "get_sales_summary"
    assert tool_parts[1]["functionResponse"]["name"] == "get_top_menus"
