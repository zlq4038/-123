/**
 * 记忆翻牌小游戏 - 微信小游戏模式
 * 使用 Canvas 2D API 渲染，requestAnimationFrame 游戏循环
 */

// ==================== 常量定义 ====================
const EMOJIS = ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮']

const DIFFICULTY_CONFIG = {
  easy: { rows: 3, cols: 4, total: 12, pairs: 6 },
  medium: { rows: 4, cols: 4, total: 16, pairs: 8 },
  hard: { rows: 4, cols: 6, total: 24, pairs: 12 }
}

const GAME_STATES = {
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  WON: 'won'
}

// ==================== 游戏状态 ====================
let gameState = GAME_STATES.MENU
let canvas = null
let ctx = null
let screenWidth = 0
let screenHeight = 0
let dpr = 1

// 游戏数据
let cards = []
let score = 0
let moves = 0
let elapsedTime = 0
let selectedDifficulty = 'easy'
let lastTime = 0

// 交互状态
let flippedCards = []
let canFlip = true

// 按钮区域（用于点击检测）
let menuButtons = []
let gameButtons = []
let modalButtons = []

// ==================== 卡牌类 ====================
class Card {
  constructor(id, emoji, x, y, width, height) {
    this.id = id
    this.emoji = emoji
    this.x = x
    this.y = y
    this.width = width
    this.height = height
    this.flipped = false
    this.matched = false
    this.flipProgress = 0
    this.targetFlipProgress = 0
  }

  update(dt) {
    const speed = 5
    if (this.flipProgress < this.targetFlipProgress) {
      this.flipProgress = Math.min(1, this.flipProgress + speed * dt)
    } else if (this.flipProgress > this.targetFlipProgress) {
      this.flipProgress = Math.max(0, this.flipProgress - speed * dt)
    }
  }

  draw(ctx) {
    const { x, y, width, height, flipProgress, emoji, matched } = this
    
    ctx.save()
    
    const isShowingBack = flipProgress < 0.5
    
    // 绘制卡牌阴影
    ctx.fillStyle = 'rgba(0,0,0,0.15)'
    ctx.fillRect(x + 4, y + 4, width, height)
    
    // 绘制卡牌主体
    if (isShowingBack) {
      // 背面 - 渐变红色
      const gradient = ctx.createLinearGradient(x, y, x + width, y + height)
      gradient.addColorStop(0, '#f093fb')
      gradient.addColorStop(1, '#f5576c')
      ctx.fillStyle = gradient
      ctx.fillRect(x, y, width, height)
      
      // 背面问号图案
      ctx.fillStyle = '#fff'
      ctx.font = `${width * 0.5}px Arial`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('?', x + width / 2, y + height / 2)
    } else {
      // 正面 - 白色背景
      ctx.fillStyle = matched ? '#e8f5e9' : '#fff'
      ctx.fillRect(x, y, width, height)
      
      // 正面图案
      ctx.font = `${width * 0.6}px Arial`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(emoji, x + width / 2, y + height / 2)
    }
    
    // 绘制边框
    ctx.strokeStyle = matched ? '#4caf50' : '#ddd'
    ctx.lineWidth = 2
    ctx.strokeRect(x, y, width, height)
    
    ctx.restore()
  }

  containsPoint(px, py) {
    return px >= this.x && px <= this.x + this.width &&
           py >= this.y && py <= this.y + this.height
  }

  flip() {
    if (!this.flipped && !this.matched) {
      this.flipped = true
      this.targetFlipProgress = 1
    }
  }

  unflip() {
    if (this.flipped && !this.matched) {
      this.flipped = false
      this.targetFlipProgress = 0
    }
  }
}

// ==================== 初始化 ====================
function init() {
  canvas = wx.createCanvas()
  ctx = canvas.getContext('2d')
  
  // 获取屏幕信息
  const systemInfo = wx.getSystemInfoSync()
  screenWidth = systemInfo.windowWidth
  screenHeight = systemInfo.windowHeight
  dpr = systemInfo.pixelRatio
  
  // 设置 Canvas 尺寸
  canvas.width = screenWidth * dpr
  canvas.height = screenHeight * dpr
  ctx.scale(dpr, dpr)
  
  // 加载最高分
  loadBestScore()
  
  // 绑定触摸事件
  canvas.addEventListener('touchstart', handleTouchStart)
  
  // 启动游戏循环
  requestAnimationFrame(gameLoop)
}

// ==================== 游戏循环 ====================
function gameLoop(timestamp) {
  const dt = (timestamp - lastTime) / 1000
  lastTime = timestamp
  
  // 更新
  update(dt)
  
  // 渲染
  render()
  
  requestAnimationFrame(gameLoop)
}

// ==================== 更新逻辑 ====================
function update(dt) {
  // 更新卡牌动画
  cards.forEach(card => card.update(dt))
  
  // 更新计时器
  if (gameState === GAME_STATES.PLAYING) {
    elapsedTime += dt
  }
}

// ==================== 渲染逻辑 ====================
function render() {
  // 清空画布
  ctx.clearRect(0, 0, screenWidth, screenHeight)
  
  // 根据状态渲染
  switch (gameState) {
    case GAME_STATES.MENU:
      renderMenu()
      break
    case GAME_STATES.PLAYING:
    case GAME_STATES.PAUSED:
      renderGame()
      if (gameState === GAME_STATES.PAUSED) {
        renderPauseModal()
      }
      break
    case GAME_STATES.WON:
      renderGame()
      renderWinModal()
      break
  }
}

// ==================== 首页渲染 ====================
function renderMenu() {
  // 绘制渐变背景
  const bgGradient = ctx.createLinearGradient(0, 0, 0, screenHeight)
  bgGradient.addColorStop(0, '#667eea')
  bgGradient.addColorStop(1, '#764ba2')
  ctx.fillStyle = bgGradient
  ctx.fillRect(0, 0, screenWidth, screenHeight)
  
  menuButtons = []
  
  // 绘制标题
  const titleY = screenHeight * 0.15
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 48px Arial'
  ctx.textAlign = 'center'
  ctx.fillText('🎮 记忆翻牌', screenWidth / 2, titleY)
  
  ctx.font = '24px Arial'
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.fillText('锻炼你的记忆力', screenWidth / 2, titleY + 50)
  
  // 绘制难度选择
  const diffY = screenHeight * 0.35
  ctx.font = 'bold 28px Arial'
  ctx.fillStyle = '#fff'
  ctx.fillText('选择难度', screenWidth / 2, diffY)
  
  const difficulties = [
    { key: 'easy', name: '简单', icon: '🌱', desc: '4×3' },
    { key: 'medium', name: '中等', icon: '', desc: '4×4' },
    { key: 'hard', name: '困难', icon: '🌳', desc: '6×4' }
  ]
  
  const btnWidth = screenWidth * 0.25
  const btnHeight = 100
  const btnGap = 20
  const totalWidth = btnWidth * 3 + btnGap * 2
  const startX = (screenWidth - totalWidth) / 2
  
  difficulties.forEach((diff, index) => {
    const x = startX + index * (btnWidth + btnGap)
    const y = diffY + 30
    const isActive = selectedDifficulty === diff.key
    
    // 绘制按钮
    ctx.fillStyle = isActive ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.2)'
    ctx.fillRect(x, y, btnWidth, btnHeight)
    
    if (isActive) {
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 3
      ctx.strokeRect(x, y, btnWidth, btnHeight)
    }
    
    // 绘制图标
    ctx.font = '36px Arial'
    ctx.fillStyle = isActive ? '#667eea' : '#fff'
    ctx.fillText(diff.icon, x + btnWidth / 2, y + 35)
    
    // 绘制名称
    ctx.font = 'bold 22px Arial'
    ctx.fillText(diff.name, x + btnWidth / 2, y + 65)
    
    // 绘制描述
    ctx.font = '18px Arial'
    ctx.fillStyle = isActive ? '#667eea' : 'rgba(255,255,255,0.7)'
    ctx.fillText(diff.desc, x + btnWidth / 2, y + 88)
    
    menuButtons.push({
      x, y, width: btnWidth, height: btnHeight,
      action: 'selectDifficulty',
      difficulty: diff.key
    })
  })
  
  // 绘制开始游戏按钮
  const startBtnY = screenHeight * 0.65
  const startBtnWidth = screenWidth * 0.7
  const startBtnHeight = 80
  const startBtnX = (screenWidth - startBtnWidth) / 2
  
  const startGradient = ctx.createLinearGradient(startBtnX, 0, startBtnX + startBtnWidth, 0)
  startGradient.addColorStop(0, '#f093fb')
  startGradient.addColorStop(1, '#f5576c')
  ctx.fillStyle = startGradient
  ctx.fillRect(startBtnX, startBtnY, startBtnWidth, startBtnHeight)
  
  ctx.font = 'bold 32px Arial'
  ctx.fillStyle = '#fff'
  ctx.fillText('开始游戏', screenWidth / 2, startBtnY + startBtnHeight / 2 + 10)
  
  menuButtons.push({
    x: startBtnX, y: startBtnY, width: startBtnWidth, height: startBtnHeight,
    action: 'startGame'
  })
  
  // 绘制最高分
  const bestScore = getBestScore()
  const scoreY = screenHeight * 0.85
  ctx.fillStyle = 'rgba(255,255,255,0.15)'
  ctx.fillRect(screenWidth * 0.1, scoreY, screenWidth * 0.8, 80)
  
  ctx.font = '24px Arial'
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.textAlign = 'left'
  ctx.fillText('我的最高分', screenWidth * 0.15, scoreY + 50)
  
  ctx.font = 'bold 40px Arial'
  ctx.fillStyle = '#ffd700'
  ctx.textAlign = 'right'
  ctx.fillText(bestScore ? bestScore.toString() : '--', screenWidth * 0.85, scoreY + 50)
}

// ==================== 游戏界面渲染 ====================
function renderGame() {
  // 绘制背景
  const bgGradient = ctx.createLinearGradient(0, 0, 0, screenHeight)
  bgGradient.addColorStop(0, '#667eea')
  bgGradient.addColorStop(1, '#764ba2')
  ctx.fillStyle = bgGradient
  ctx.fillRect(0, 0, screenWidth, screenHeight)
  
  gameButtons = []
  
  // 绘制顶部信息栏
  const headerHeight = 100
  ctx.fillStyle = 'rgba(255,255,255,0.1)'
  ctx.fillRect(0, 0, screenWidth, headerHeight)
  
  // 返回按钮
  const backBtnSize = 60
  ctx.fillStyle = 'rgba(255,255,255,0.2)'
  ctx.beginPath()
  ctx.arc(40, headerHeight / 2, backBtnSize / 2, 0, Math.PI * 2)
  ctx.fill()
  
  ctx.font = '32px Arial'
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.fillText('←', 40, headerHeight / 2 + 10)
  
  gameButtons.push({
    x: 40 - backBtnSize / 2, y: headerHeight / 2 - backBtnSize / 2,
    width: backBtnSize, height: backBtnSize,
    action: 'goBack'
  })
  
  // 绘制统计信息
  ctx.font = '18px Arial'
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.textAlign = 'center'
  
  const statsX = [screenWidth * 0.3, screenWidth * 0.5, screenWidth * 0.7]
  const statsLabels = ['分数', '步数', '时间']
  const statsValues = [score.toString(), moves.toString(), formatTime(elapsedTime)]
  const statsColors = ['#ffd700', '#fff', '#fff']
  
  statsX.forEach((x, index) => {
    ctx.fillText(statsLabels[index], x, 35)
    ctx.font = 'bold 32px Arial'
    ctx.fillStyle = statsColors[index]
    ctx.fillText(statsValues[index], x, 75)
    ctx.font = '18px Arial'
    ctx.fillStyle = 'rgba(255,255,255,0.8)'
  })
  
  // 绘制暂停按钮
  const pauseBtnSize = 60
  const pauseBtnX = screenWidth - 40
  ctx.fillStyle = 'rgba(255,255,255,0.2)'
  ctx.beginPath()
  ctx.arc(pauseBtnX, headerHeight / 2, pauseBtnSize / 2, 0, Math.PI * 2)
  ctx.fill()
  
  ctx.font = '28px Arial'
  ctx.fillStyle = '#fff'
  ctx.fillText('⏸', pauseBtnX, headerHeight / 2 + 10)
  
  gameButtons.push({
    x: pauseBtnX - pauseBtnSize / 2, y: headerHeight / 2 - pauseBtnSize / 2,
    width: pauseBtnSize, height: pauseBtnSize,
    action: 'pauseGame'
  })
  
  // 绘制卡牌网格
  renderCards()
  
  // 绘制重新开始按钮
  const footerY = screenHeight - 120
  const restartBtnWidth = screenWidth * 0.7
  const restartBtnHeight = 70
  const restartBtnX = (screenWidth - restartBtnWidth) / 2
  
  ctx.fillStyle = 'rgba(255,255,255,0.2)'
  ctx.fillRect(restartBtnX, footerY, restartBtnWidth, restartBtnHeight)
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'
  ctx.lineWidth = 2
  ctx.strokeRect(restartBtnX, footerY, restartBtnWidth, restartBtnHeight)
  
  ctx.font = 'bold 28px Arial'
  ctx.fillStyle = '#fff'
  ctx.fillText('🔄 重新开始', screenWidth / 2, footerY + restartBtnHeight / 2 + 10)
  
  gameButtons.push({
    x: restartBtnX, y: footerY, width: restartBtnWidth, height: restartBtnHeight,
    action: 'restartGame'
  })
}

// ==================== 卡牌渲染 ====================
function renderCards() {
  cards.forEach(card => card.draw(ctx))
}

// ==================== 暂停弹窗渲染 ====================
function renderPauseModal() {
  modalButtons = []
  
  // 绘制半透明遮罩
  ctx.fillStyle = 'rgba(0,0,0,0.6)'
  ctx.fillRect(0, 0, screenWidth, screenHeight)
  
  // 绘制弹窗
  const modalWidth = screenWidth * 0.7
  const modalHeight = 300
  const modalX = (screenWidth - modalWidth) / 2
  const modalY = (screenHeight - modalHeight) / 2
  
  ctx.fillStyle = '#fff'
  ctx.fillRect(modalX, modalY, modalWidth, modalHeight)
  
  // 绘制标题
  ctx.font = 'bold 36px Arial'
  ctx.fillStyle = '#333'
  ctx.textAlign = 'center'
  ctx.fillText('游戏暂停', screenWidth / 2, modalY + 60)
  
  // 绘制按钮
  const btnWidth = modalWidth * 0.8
  const btnHeight = 70
  const btnX = (screenWidth - btnWidth) / 2
  
  // 继续游戏按钮
  const continueBtnY = modalY + 100
  const continueGradient = ctx.createLinearGradient(btnX, 0, btnX + btnWidth, 0)
  continueGradient.addColorStop(0, '#667eea')
  continueGradient.addColorStop(1, '#764ba2')
  ctx.fillStyle = continueGradient
  ctx.fillRect(btnX, continueBtnY, btnWidth, btnHeight)
  
  ctx.font = 'bold 28px Arial'
  ctx.fillStyle = '#fff'
  ctx.fillText('继续游戏', screenWidth / 2, continueBtnY + btnHeight / 2 + 10)
  
  modalButtons.push({
    x: btnX, y: continueBtnY, width: btnWidth, height: btnHeight,
    action: 'resumeGame'
  })
  
  // 返回主页按钮
  const backBtnY = modalY + 190
  ctx.fillStyle = '#f5f5f5'
  ctx.fillRect(btnX, backBtnY, btnWidth, btnHeight)
  
  ctx.font = 'bold 28px Arial'
  ctx.fillStyle = '#666'
  ctx.fillText('返回主页', screenWidth / 2, backBtnY + btnHeight / 2 + 10)
  
  modalButtons.push({
    x: btnX, y: backBtnY, width: btnWidth, height: btnHeight,
    action: 'goBack'
  })
}

// ==================== 胜利弹窗渲染 ====================
function renderWinModal() {
  modalButtons = []
  
  // 绘制半透明遮罩
  ctx.fillStyle = 'rgba(0,0,0,0.6)'
  ctx.fillRect(0, 0, screenWidth, screenHeight)
  
  // 绘制弹窗
  const modalWidth = screenWidth * 0.75
  const modalHeight = 400
  const modalX = (screenWidth - modalWidth) / 2
  const modalY = (screenHeight - modalHeight) / 2
  
  ctx.fillStyle = '#fff'
  ctx.fillRect(modalX, modalY, modalWidth, modalHeight)
  
  // 绘制庆祝图标
  ctx.font = '80px Arial'
  ctx.textAlign = 'center'
  ctx.fillText('🎉', screenWidth / 2, modalY + 80)
  
  // 绘制标题
  ctx.font = 'bold 40px Arial'
  ctx.fillStyle = '#333'
  ctx.fillText('恭喜通关！', screenWidth / 2, modalY + 140)
  
  // 绘制统计信息
  const statsY = modalY + 180
  ctx.fillStyle = '#f8f9fa'
  ctx.fillRect(modalX + 20, statsY, modalWidth - 40, 100)
  
  const statsX = [modalX + modalWidth * 0.25, modalX + modalWidth * 0.5, modalX + modalWidth * 0.75]
  const statsLabels = ['最终得分', '翻牌次数', '用时']
  const statsValues = [score.toString(), moves.toString(), formatTime(elapsedTime)]
  
  statsX.forEach((x, index) => {
    ctx.font = 'bold 36px Arial'
    ctx.fillStyle = '#667eea'
    ctx.fillText(statsValues[index], x, statsY + 45)
    
    ctx.font = '20px Arial'
    ctx.fillStyle = '#999'
    ctx.fillText(statsLabels[index], x, statsY + 75)
  })
  
  // 绘制按钮
  const btnWidth = modalWidth * 0.8
  const btnHeight = 70
  const btnX = (screenWidth - btnWidth) / 2
  
  // 再来一局按钮
  const replayBtnY = modalY + 300
  const replayGradient = ctx.createLinearGradient(btnX, 0, btnX + btnWidth, 0)
  replayGradient.addColorStop(0, '#f093fb')
  replayGradient.addColorStop(1, '#f5576c')
  ctx.fillStyle = replayGradient
  ctx.fillRect(btnX, replayBtnY, btnWidth, btnHeight)
  
  ctx.font = 'bold 28px Arial'
  ctx.fillStyle = '#fff'
  ctx.fillText('🔄 再来一局', screenWidth / 2, replayBtnY + btnHeight / 2 + 10)
  
  modalButtons.push({
    x: btnX, y: replayBtnY, width: btnWidth, height: btnHeight,
    action: 'restartGame'
  })
  
  // 返回主页按钮
  const homeBtnY = modalY + 385
  ctx.fillStyle = '#f5f5f5'
  ctx.fillRect(btnX, homeBtnY, btnWidth, btnHeight)
  
  ctx.font = 'bold 28px Arial'
  ctx.fillStyle = '#666'
  ctx.fillText('🏠 返回主页', screenWidth / 2, homeBtnY + btnHeight / 2 + 10)
  
  modalButtons.push({
    x: btnX, y: homeBtnY, width: btnWidth, height: btnHeight,
    action: 'goBack'
  })
}

// ==================== 触摸事件处理 ====================
function handleTouchStart(e) {
  const touch = e.touches[0]
  const x = touch.clientX
  const y = touch.clientY
  
  // 根据当前状态处理点击
  switch (gameState) {
    case GAME_STATES.MENU:
      handleMenuTouch(x, y)
      break
    case GAME_STATES.PLAYING:
      handleGameTouch(x, y)
      break
    case GAME_STATES.PAUSED:
    case GAME_STATES.WON:
      handleModalTouch(x, y)
      break
  }
}

// ==================== 首页触摸处理 ====================
function handleMenuTouch(x, y) {
  for (const btn of menuButtons) {
    if (x >= btn.x && x <= btn.x + btn.width &&
        y >= btn.y && y <= btn.y + btn.height) {
      
      if (btn.action === 'selectDifficulty') {
        selectedDifficulty = btn.difficulty
      } else if (btn.action === 'startGame') {
        startGame()
      }
      break
    }
  }
}

// ==================== 游戏触摸处理 ====================
function handleGameTouch(x, y) {
  // 检查按钮点击
  for (const btn of gameButtons) {
    if (x >= btn.x && x <= btn.x + btn.width &&
        y >= btn.y && y <= btn.y + btn.height) {
      
      if (btn.action === 'goBack') {
        goBack()
      } else if (btn.action === 'pauseGame') {
        pauseGame()
      } else if (btn.action === 'restartGame') {
        restartGame()
      }
      return
    }
  }
  
  // 检查卡牌点击
  if (canFlip && gameState === GAME_STATES.PLAYING) {
    for (const card of cards) {
      if (card.containsPoint(x, y) && !card.flipped && !card.matched) {
        flipCard(card)
        break
      }
    }
  }
}

// ==================== 弹窗触摸处理 ====================
function handleModalTouch(x, y) {
  for (const btn of modalButtons) {
    if (x >= btn.x && x <= btn.x + btn.width &&
        y >= btn.y && y <= btn.y + btn.height) {
      
      if (btn.action === 'resumeGame') {
        resumeGame()
      } else if (btn.action === 'restartGame') {
        restartGame()
      } else if (btn.action === 'goBack') {
        goBack()
      }
      break
    }
  }
}

// ==================== 游戏逻辑 ====================
function startGame() {
  gameState = GAME_STATES.PLAYING
  score = 0
  moves = 0
  elapsedTime = 0
  flippedCards = []
  canFlip = true
  
  initCards()
}

function initCards() {
  const config = DIFFICULTY_CONFIG[selectedDifficulty]
  const emojis = EMOJIS.slice(0, config.pairs)
  const cardPairs = [...emojis, ...emojis]

  // 洗牌
  for (let i = cardPairs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[cardPairs[i], cardPairs[j]] = [cardPairs[j], cardPairs[i]]
  }

  // 计算卡牌布局（只计算一次，存储到卡牌对象上）
  const headerHeight = 100
  const footerHeight = 120
  const availableHeight = screenHeight - headerHeight - footerHeight - 40
  const padding = 20

  // 计算卡牌尺寸
  const cardWidth = (screenWidth - padding * 2 - (config.cols - 1) * 10) / config.cols
  const cardHeight = Math.min(cardWidth, (availableHeight - (config.rows - 1) * 10) / config.rows)
  const actualCardWidth = cardHeight * 0.85

  // 计算网格起始位置
  const totalWidth = actualCardWidth * config.cols + 10 * (config.cols - 1)
  const totalHeight = cardHeight * config.rows + 10 * (config.rows - 1)
  const startX = (screenWidth - totalWidth) / 2
  const startY = headerHeight + (availableHeight - totalHeight) / 2

  // 创建卡牌并计算位置
  cards = cardPairs.map((emoji, index) => {
    const col = index % config.cols
    const row = Math.floor(index / config.cols)
    const x = startX + col * (actualCardWidth + 10)
    const y = startY + row * (cardHeight + 10)
    return new Card(index, emoji, x, y, actualCardWidth, cardHeight)
  })
}

function flipCard(card) {
  card.flip()
  flippedCards.push(card)
  
  if (flippedCards.length === 2) {
    canFlip = false
    moves++
    checkMatch()
  }
}

function checkMatch() {
  const [card1, card2] = flippedCards

  if (card1.emoji === card2.emoji) {
    // 配对成功
    setTimeout(() => {
      // 添加状态守卫，确保游戏仍在进行中
      if (gameState !== GAME_STATES.PLAYING) return
      card1.matched = true
      card2.matched = true
      addScore()
      checkWin()
      flippedCards = []
      canFlip = true
    }, 500)
  } else {
    // 配对失败
    setTimeout(() => {
      // 添加状态守卫，确保游戏仍在进行中
      if (gameState !== GAME_STATES.PLAYING) return
      card1.unflip()
      card2.unflip()
      flippedCards = []
      canFlip = true
    }, 1000)
  }
}

function addScore() {
  const baseScore = 100
  const movePenalty = moves * 2
  const timeBonus = Math.max(0, 300 - Math.floor(elapsedTime)) * 2
  
  let difficultyMultiplier = 1
  if (selectedDifficulty === 'medium') difficultyMultiplier = 1.5
  if (selectedDifficulty === 'hard') difficultyMultiplier = 2
  
  const points = Math.max(0, Math.floor((baseScore - movePenalty + timeBonus) * difficultyMultiplier))
  score += points
}

function checkWin() {
  const allMatched = cards.every(card => card.matched)
  if (allMatched) {
    gameState = GAME_STATES.WON
    saveScore()
  }
}

function pauseGame() {
  gameState = GAME_STATES.PAUSED
}

function resumeGame() {
  gameState = GAME_STATES.PLAYING
}

function restartGame() {
  startGame()
}

function goBack() {
  gameState = GAME_STATES.MENU
  loadBestScore()
}

// ==================== 本地存储 ====================
function saveScore() {
  try {
    const record = {
      score,
      difficulty: selectedDifficulty,
      moves,
      time: Math.floor(elapsedTime),
      timestamp: Date.now()
    }
    
    // 获取历史记录
    const records = wx.getStorageSync('gameRecords') || []
    records.push(record)
    
    // 只保留最近 50 条记录
    if (records.length > 50) {
      records.splice(0, records.length - 50)
    }
    
    wx.setStorageSync('gameRecords', records)
    
    // 更新最高分
    const bestScore = getBestScore()
    if (!bestScore || score > bestScore) {
      wx.setStorageSync('bestScore', score)
    }
  } catch (err) {
    console.error('保存分数失败:', err)
  }
}

function getBestScore() {
  try {
    return wx.getStorageSync('bestScore') || 0
  } catch (err) {
    console.error('读取最高分失败:', err)
    return 0
  }
}

function loadBestScore() {
  // 在首页渲染时使用 getBestScore()
}

// ==================== 工具函数 ====================
function formatTime(seconds) {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

// ==================== 启动游戏 ====================
init()
