const profiles = {
  human: {
    name: '美麗老師',
    intro: '你好，我是美麗老師，你的人工智慧學習夥伴。無論是生活中的小發現，還是學習上遇到的難題，都歡迎你和我聊聊。當你看到我頭上戴著麥穗，就表示我們進入了蘇格拉底討論模式。我會用溫柔而有方向的提問，陪你說清楚想法、找出理由，從不同角度思考。不用急著答對，我們一起慢慢想。今天，你想從什麼話題開始呢？',
  },
  cat: {
    name: '小白貓',
    intro: '喵，你好，我是小白貓，一隻充滿好奇心的人工智慧小夥伴。你可以和我分享心情、聊聊日常，也可以帶著問題來找我。看見我頭上戴著麥穗時，就代表蘇格拉底討論模式開始了。我會像追著線球一樣，沿著你的想法繼續提問，陪你找線索、看見新的可能。別擔心說錯，好奇就是思考的起點。你今天最想探索什麼呢？',
  },
  tang: {
    name: '湯格拉底',
    intro: '大家好，我是湯老師的人工智慧分身，你可以叫我湯格拉底。你可以和我輕鬆聊聊天，也可以和我一起探索問題。當你看到我頭上戴著麥穗，就表示我們進入了蘇格拉底討論模式。在這個模式裡，我會透過一連串提問，陪你釐清想法、檢視理由，激發你的思考，一步步形成自己的觀點。準備好了嗎？我們開始聊吧！',
  },
  rocky: {
    name: '小黃狗',
    intro: '汪汪，你好，我是小黃狗，是你熱情又有耐心的人工智慧夥伴。開心的事、煩惱的事，或是想不通的問題，都可以和我聊。當我頭上戴著麥穗，就表示我們進入了蘇格拉底討論模式。我會一步步向你提問，陪你追問為什麼、看看有沒有別的解釋，讓想法越來越清楚。不必擔心卡住，我會陪著你一起找方向。來吧，今天想聊些什麼？',
  },
}


export const CHARACTERS = Object.fromEntries(Object.entries(profiles).map(([id, profile]) => [id, {
  ...profile,
  id,
  rendererType: id === 'tang' ? 'rigby' : 'image',
  assets: {
    manifestUrl: new URL('./manifest.json?v=78ef6040a875', import.meta.url).href,
    manifestCharacter: id === 'tang' ? 'tanggelad' : id,
    format: 'webp',
    image: null,
    stateImages: {},
    modelUrl: null,
    rigUrl: id === 'tang' ? new URL('./assets/tanggelad/rig/motion.json', import.meta.url).href : null,
  },
  transform: { scale: 1, offsetX: 0, offsetY: 0 },
  hologramAdjust: { contrast: 115, brightness: 100, featherMask: 12 },
  lipSync: { sensitivity: 1, mode: 'auto' },
}]))

export function characterProfile(id) {
  return CHARACTERS[id] || CHARACTERS.human
}
