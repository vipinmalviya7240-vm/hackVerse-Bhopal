# WeakSpot — Diagnostic Study & Tutoring Buddy

**WeakSpot** is a hackathon **Learning Buddy** built with the **Gemini API** that helps students find exact gaps in their understanding, drill common misconceptions with note-quoted feedback, track mastery per concept (`Weak` / `Okay` / `Strong`), and learn step-by-step from a context-aware tutor in **English or Hinglish**.

---

## What WeakSpot Does (8 Core Steps)

1. **Flexible Study Input**: Paste lecture notes, upload a text-based PDF, type a topic, or click **Load Demo Notes** (preloaded with *Operating Systems: Processes, Scheduling & Deadlocks*).
2. **Summary & Key Concepts**: Gemini returns a crisp summary and **5–8 testable key concepts** via structured JSON (`responseSchema`) with automatic validation and retry-once recovery.
3. **Misconception-Driven Diagnostic Quiz**: Generates **1 MCQ per concept** where wrong options target realistic student misconceptions.
4. **Grounded Immediate Feedback**: Explains why each answer is right or wrong. When notes or a PDF were provided, quotes the exact supporting line from the notes—or explicitly flags when an explanation relies on general knowledge.
5. **Mastery Dashboard**: Tracks estimated mastery per concept (`Weak` / `Okay` / `Strong`) using quiz performance only.
6. **Fix My Weak Spots**: Re-teaches weak concepts with a simpler explanation and everyday example, then drills **2 brand-new questions** and updates dashboard mastery live (`Weak → Okay → Strong`).
7. **Ask Buddy Tutor**: Always-aware Gemini tutor that opens by offering help with your weakest concept, explains in small steps + 1 check question, gives hints (never answers) on unattempted quiz questions, labels out-of-notes answers as general knowledge, redirects off-topic questions, sends only the last 8 messages + compact context, and never alters mastery.
8. **English / Hinglish Toggle**: Switches quiz explanations, remediation breakdowns, and Ask Buddy chat between clear English and natural Hinglish.

---

## Mastery Rule (Simple & Transparent)

- **Only quiz answers change mastery** (Ask Buddy chat never alters scores).
- Diagnostic wrong → **Weak**
- Diagnostic right → **Okay** (verified once)
- Remediation drill (2 new questions):
  - 1 correct on a Weak concept → **Okay**
  - 2 correct on a Weak concept (or passing an Okay concept drill) → **Strong**
  - Wrong answer during remediation → resets to **Weak**

---

## Environment Variables

| Variable | Required | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Yes | — | Server-side Gemini API key |
| `GEMINI_MODEL` | No | `gemini-4-hydrogen` | Gemini model override |

---

## Running the Live Next.js Web App

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. All Gemini calls execute server-side in `/app/api/weakspot/*` using `@google/genai`, and all study state lives purely in the active browser session (no login, no database).

### Companion Python + Streamlit Reference

A complete, self-contained Python + Streamlit version using the `google-genai` SDK (`st.chat_input`, `st.chat_message`, `st.session_state`, Pydantic structured schemas, `pypdf`) is included in `streamlit_reference/`:

```bash
pip install -r streamlit_reference/requirements.txt
export GEMINI_API_KEY="your-key"
export GEMINI_MODEL="gemini-4-hydrogen"
streamlit run streamlit_reference/app.py
```

---

## Quick Verification Checklist

- **Empty input**: Click *Analyze* with blank notes → clear inline error.
- **Unreadable / oversized PDF**: Upload a corrupt, image-only, or > 5 MB PDF → clear explanation without crashing.
- **Note grounding**: Use *Load Demo Notes*, answer Q1 → verify exact verbatim quote from the OS lecture notes.
- **Ask Buddy hint guard**: Ask Buddy for the answer to an unattempted diagnostic question → receives a guiding hint, not the answer.
- **Weak → Strong loop**: Miss 1 diagnostic question (marked **Weak**), open **Fix My Weak Spots**, answer both new questions right → concept upgrades to **Strong** live on the dashboard.
- **Hinglish toggle**: Flip `English | Hinglish` in the workspace toolbar → explanations and Ask Buddy switch cleanly.
