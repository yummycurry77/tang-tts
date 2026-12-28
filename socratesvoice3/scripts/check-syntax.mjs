import { readFile } from 'node:fs/promises'
import { SourceTextModule } from 'node:vm'

const files = ['js/board.js', 'js/ai-board.js', 'js/ai-board-examples.js', 'js/board-plan.js', 'js/math-render.js', 'js/latex-speech.js', 'js/character-profiles.js', 'js/character-speaker.js', 'js/app.js', 'js/feature-settings.js', 'js/question.js', 'js/guided.js', 'js/gemini-client.js', 'js/search-client.js', 'js/settings.js', 'js/lesson.js', 'js/speech-recognition.js', 'js/speech-synthesis.js', 'js/state-machine.js', 'js/avatar.js']
for (const file of [...files, 'js/diagram-engine.js', 'js/hologram.js', 'avatar/characters.config.js', 'avatar/avatar-manager.js', 'avatar/audio-lipsync.js', 'avatar/live2d-avatar-renderer.js', 'avatar/rigby-avatar-renderer.js', 'avatar/mouth-motion.js', 'avatar/speech-gestures.js']) {
  new SourceTextModule(await readFile(file, 'utf8'), { identifier: file })
  console.log(`syntax ok: ${file}`)
}
