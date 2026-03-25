# 1C:Напарник (code.1c.ai) — Chat API Documentation

## Overview

The 1C:Напарник service exposes a **Chat API** at `https://code.1c.ai`. The API follows a conversational pattern: first create a conversation, then send messages within it and receive streamed responses.

The API is very similar to **OpenAI Chat Completions API** in its streaming approach (Server-Sent Events), but with a custom message envelope structure and conversation management layer. It also resembles **Anthropic Claude Messages API** in having explicit conversation UUIDs.

## Base URL

```
https://code.1c.ai
```

## Authentication

All requests require an `Authorization` header with a service token (no `Bearer` prefix observed):

```
Authorization: <token>
```

The token is generated in the 1C:ITS account for each developer.

## Endpoints

### 1. Create Conversation

**POST** `/chat_api/v1/conversations/`

Creates a new conversation session.

**Request Body:**
```json
{
  "skill_name": "custom",
  "is_chat": true
}
```

| Field | Type | Description |
|-------|------|-------------|
| `skill_name` | string | Skill type. Known value: `"custom"` |
| `is_chat` | boolean | Whether this is a chat session |

**Response (200 OK):**
```json
{
  "uuid": "550e8400-e29b-41d4-a716-446655440000"
}
```

| Field | Type | Description |
|-------|------|-------------|
| `uuid` | string | Conversation UUID for subsequent messages |

---

### 2. Send Message (Streaming)

**POST** `/chat_api/v1/conversations/{conversation_uuid}/messages`

Sends a user message and receives a streamed AI response via Server-Sent Events (SSE).

**Request Headers:**
```
Authorization: <token>
Content-Type: application/json
Accept: text/event-stream
```

**Request Body:**
```json
{
  "role": "user",
  "content": {
    "content": {
      "instruction": "Your question or instruction here"
    }
  },
  "parent_uuid": null
}
```

| Field | Type | Description |
|-------|------|-------------|
| `role` | string | Message role: `"user"` |
| `content.content.instruction` | string | The user's message text |
| `parent_uuid` | string \| null | Parent message UUID (null for first message) |

> **Note:** The triple-nested `content.content.instruction` structure is required. Sending a flat structure results in HTTP 422 validation error.

**Response (200 OK, SSE stream):**

The response is a stream of Server-Sent Events. Each event is prefixed with `data: ` followed by a JSON object.

#### Delta events (streaming chunks):
```
data: {"content_delta": {"content": "partial text..."}}
```

#### Final event (complete response):
```
data: {"content": {"content": "full response text..."}}
```

| Field | Type | Description |
|-------|------|-------------|
| `content_delta.content` | string | Incremental text chunk (append to build full response) |
| `content.content` | string | Complete response text (final event) |

---

## Error Codes

| HTTP Status | Meaning |
|-------------|---------|
| 200 | Success |
| 401 | Invalid or expired token |
| 422 | Validation error (check request body structure) |
| 500 | Server error |

## Comparison with Known APIs

| Feature | 1C:Напарник | OpenAI Chat Completions | Anthropic Messages |
|---------|-------------|------------------------|-------------------|
| Streaming | SSE (`data:` prefix) | SSE (`data:` prefix) | SSE (`data:` prefix) |
| Auth | `Authorization: token` | `Authorization: Bearer sk-...` | `x-api-key: sk-...` |
| Conversation management | Explicit UUID per conversation | Via message history in request | Via message history in request |
| Message format | Triple-nested envelope | `{"role": "user", "content": "..."}` | `{"role": "user", "content": "..."}` |
| Response format | `content_delta.content` | `choices[0].delta.content` | `content_block_delta.delta.text` |

### Assessment

The API appears to be a **custom implementation by 1C** (not a wrapper around OpenAI/Anthropic). Key indicators:
- Custom triple-nested message envelope (`content.content.instruction`)
- Server-side conversation state management (UUID-based)
- `skill_name` parameter suggests a multi-skill architecture
- Response structure (`content_delta.content`) differs from both OpenAI and Anthropic
- The `parent_uuid` field suggests a tree-structured conversation model (like branching)

The underlying model is likely a fine-tuned LLM specialized for 1C:Enterprise development, as indicated by the domain-specific knowledge in responses (1C platform APIs, BSL language, metadata structures).

## Usage in This Extension

The `OneCAiConnector` class in `src/OneCAiConnector.ts` implements this API:
- `start_conversation()` → calls POST `/chat_api/v1/conversations/`
- `ask_question(conv_id, text, onDelta)` → calls POST `/chat_api/v1/conversations/{id}/messages` with SSE streaming
- `abort()` → cancels the current streaming request via AbortController
