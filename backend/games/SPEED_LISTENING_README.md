# 🎧 Speed Listening Training Game

## 📖 Game Overview

Speed Listening Training is a cognitive training game that enhances auditory processing speed, attention switching, and working memory.

## 🎯 Game Objectives

- Remember and select the correct order of 3-5 sound effects played for 2 seconds each based on difficulty level
- Enhance auditory processing speed
- Strengthen attention switching ability
- Train working memory

## 🕹 Game Flow

### 1. Game Explanation Phase
- Display rule explanation on screen: "Listen to the sounds played for 2 seconds and remember their order."

### 2. Listening Phase (Stimulus Phase)
- System plays 3-5 sound effects consecutively for 2 seconds each
- Playback speed adjusts based on difficulty:
  - **Easy**: 3 sound effects (total 6 seconds)
  - **Medium**: 4 sound effects (total 8 seconds)
  - **Hard**: 5 sound effects (total 10 seconds)

### 3. Response Phase (Response Phase)
- Display candidate icons/buttons on screen
- User clicks in sequence
- Time limit: 10 seconds

### 4. Feedback Phase
- **Correct**: ✅ "Correct!"
- **Incorrect**: ❌ "Incorrect. Correct answer: Bird → Car → Bell"

### 5. Scoring
- Score calculation: Convert correct count to 100-point scale
- Provide final score screen

## ⚙️ Game Difficulty Adjustment Elements

- **Sound count**: 3 → 4 → 5
- **Response options**: Add confusing icons beyond correct answers

## 🔊 Audio Sources

### Supported Sound Effects
- 🐦 Bird chirping (`bird_chirp`)
- 🚗 Car horn (`car_horn`)
- 🔔 Bell ringing (`bell_ring`)
- 👏 Applause (`applause`)
- 💧 Water drop (`water_drop`)
- 🐕 Dog barking (`dog_bark`)
- 👣 Footsteps (`footsteps`)
- 🚪 Door knocking (`door_knock`)
- ⏰ Clock ticking (`clock_tick`)
- 🌧️ Rain drop (`rain_drop`)

### Sound File Requirements
- **Format**: MP3, WAV, OGG, M4A
- **Location**: `sounds/` directory
- **Filename**: Must exactly match the IDs above (e.g., `bird_chirp.mp3`)

## 🖥 UI/UX Guidelines

### Listening Phase
- "🎧 Listen!" animation in center of screen
- Progress bar display
- Remaining time display

### Response Phase
- Icon button array (🐦 🚗 🔔)
- Sequential click selection
- Selected order display

### Results Phase
- Score display
- Problems solved count
- Accuracy
- Difficulty-specific statistics

## 📊 Cognitive Training Effects

1. **Auditory Processing Speed** → Enhance ability to quickly recognize short stimuli
2. **Attention Switching** → Train distinguishing and switching between rapidly changing sounds
3. **Working Memory** → Strengthen ability to maintain and reproduce input order in short time

## 🚀 API Usage

### Start Game
```bash
POST /api/speed-listening/new-game
Content-Type: application/json

{
  "difficulty": "easy"  # "easy", "medium", "hard"
}
```

### Submit Answer
```bash
POST /api/speed-listening/check-answer
Content-Type: application/json

{
  "answer": [0, 1, 2]  # 0-based index array
}
```

### Get Statistics
```bash
GET /api/speed-listening/statistics
```

### Get Sound Information
```bash
GET /api/speed-listening/sounds
```

### Stream Sound Files
```bash
GET /api/sounds/bird_chirp
```

## 🧪 Testing

To test game logic:

```bash
python test_speed_listening.py
```

## 📁 File Structure

```
games/
├── speed_listening.py      # Core game logic
├── routes.py              # Game API routes
├── sound_service.py       # Sound file management
├── sound_routes.py        # Sound API routes
└── SPEED_LISTENING_README.md  # This file
```

## 🔧 Configuration and Customization

### Difficulty Adjustment
Modify the `difficulty_config` dictionary in `speed_listening.py` to adjust difficulty-specific settings.

### Adding New Sounds
1. Add new sound ID to `AVAILABLE_SOUNDS` list
2. Add filename mapping to `sound_mapping`
3. Add name and emoji to `get_sound_info()` method
4. Add Korean name to `_generate_feedback()` method

## 🐛 Troubleshooting

### When Sound Files Don't Play
1. Check if `sounds/` directory exists
2. Verify filename accuracy
3. Check if format is supported
4. Verify file permissions

### When API Errors Occur
1. Check if Flask app is running
2. Verify correct endpoint is called
3. Check request data format

## 📈 Performance Optimization

- Optimize sound files with appropriate quality and size
- Utilize browser caching
- Consider CDN usage (production environment)

## 🔮 Future Improvement Plans

- [ ] Real-time multiplayer support
- [ ] More diverse sound categories
- [ ] Personalized difficulty adjustment
- [ ] Progress tracking and analysis
- [ ] Mobile app support
