# Chat with an AI on your own computer

Without this setting the chat uses Groq. With it, no question leaves your computer for the chat. (The document search still asks Google,
if `GEMINI_API_KEY` is set. Leave that key empty and the search is off.)

It works with every program that speaks the OpenAI chat format: Ollama, llama.cpp (`llama-server`) and Text Generation Inference.

```powershell
ollama pull qwen2.5:1.5b        # about 1 GB
```

In `backend/.env`:

```
LOCAL_LLM_URL=http://host.docker.internal:11434
LOCAL_LLM_MODEL=qwen2.5:1.5b
```

Then `docker compose up -d`. For llama.cpp use the address of `llama-server`, usually port 8080.

**What is tested:** the address, the shape of the question and the answer, with a stand-in server
(`backend/tests/test_chat_guard.py`). **Not yet tested:** a real local model. Small models often choose the wrong tool, so expect
weaker answers. The hosted version has 512 MB of memory, too little for a language model, and stays with Groq.
