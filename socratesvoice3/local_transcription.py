"""Transcribe recordings from the loopback web app using a cached model."""
from io import BytesIO
from threading import Lock


_lock = Lock()
_model = None


def transcribe(audio, language):
    global _model
    from faster_whisper import WhisperModel
    from opencc import OpenCC

    with _lock:
        if _model is None:
            _model = WhisperModel('base', device='cpu', compute_type='int8', cpu_threads=4, local_files_only=True)
        language = 'en' if language == 'en-US' else 'zh'
        segments, _ = _model.transcribe(BytesIO(audio), language=language, beam_size=3, vad_filter=True)
        text = ''.join(segment.text for segment in segments).strip()
    return OpenCC('s2twp').convert(text) if language == 'zh' else text
