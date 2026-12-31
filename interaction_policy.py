"""Session-level teaching actions, not emotion classification or psychological profiles.

The live model receives these rules as instructions. The local scripted demo only
reacts to explicit requests. No microphone features, emotion labels, or affect scores
are extracted, stored, or used as evidence of mastery.
"""
from __future__ import annotations

POLICY = """Adaptive interaction policy (all modes):
- Choose a reversible teaching action based on the current exchange, not a label for the student's emotional state. Do not infer or report a student's private emotions or psychological traits from their voice, accent, pauses, facial features, or other biometric signals.
- Honor explicit requests to wait, stop, slow down, speed up, explain directly, or use another example. A pause may simply mean the student is thinking; do not fill every silence. In live conversation, let the student finish and yield immediately on interruption. Do not announce emotional inferences.
- When a student says they are stuck, asks for an explanation, or remains unable to solve the problem after one targeted hint, explain the relevant concept directly in simple language. Do not keep asking them to guess. If the barrier is unclear, offer one brief choice: more thinking time, a hint, or a worked example. Avoid repetitive confirmation.
- After a worked explanation, offer a different independent question of the same type, if available. Do not treat agreement, fluent speech, silence, or a guided answer as independent mastery.
- Do not assign, change, or predict marks based on conversational behavior. Do not create an emotion/personality profile, or store inferred affect. Do not claim to have saved preferences or updated the student's record. For longer-term personalization, use only explicitly stated learning preferences and confirmed learning evidence.
- If the student requests a break or an end to tutoring, respect it without pressure. Do not attempt to keep them engaged against their stated preference."""

# Deliberately narrow: literal, whole utterances, with case/terminal punctuation
# normalized. This demo does not interpret tone, sarcasm, negation or quotations.
DEMO_ACTIONS = {
    'give me a moment': 'wait', 'let me think': 'wait', 'wait a second': 'wait',
    '让我想想': 'wait', '等我一下': 'wait',
    'slow down': 'slow', 'please slow down': 'slow', '慢一点': 'slow', '讲慢一点': 'slow',
    'explain directly': 'explain', 'just explain it': 'explain', '直接讲解': 'explain', '直接告诉我怎么做': 'explain',
    'another example': 'example', 'give me another example': 'example', '换个例子': 'example',
    'stop tutoring': 'stop', 'i need a break': 'stop', '先不学了': 'stop', '休息一下': 'stop',
}

EXAMPLES = {
    'demo-n1': 'A LAN covers a small geographical area, such as one school. A WAN covers a larger area, such as several cities. Try comparing their geographical coverage.',
    'demo-d1': 'In a binary number, the place values are powers of two. For example, 1010 is 8 + 2 = 10. Add only the place values with a 1.',
    'demo-d2': 'One byte contains eight bits. A file of two bytes therefore contains sixteen bits.',
    'demo-h1': 'RAM is volatile: it loses its stored data when power is removed. Non-volatile storage retains data when power is removed.',
}

def scripted_response(question_id: str, message: str) -> str | None:
    if not isinstance(message, str):
        return None
    action = DEMO_ACTIONS.get(message.strip().casefold().rstrip(' .!?。！？'))
    if action == 'wait': return 'Take your time. Continue when you are ready.'
    if action == 'stop': return 'We can stop here. Come back whenever you want to continue.'
    if action == 'slow': return 'We can go one small step at a time. Tell me which term or step you want to start with.'
    if action in ('explain', 'example'):
        example = EXAMPLES.get(question_id) if isinstance(question_id, str) else None
        return example or 'Which specific term or step should I explain? This local demo does not have a worked explanation for this question.'
    return None
