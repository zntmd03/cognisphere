# 🔊 Sound Files Directory

This directory stores sound effect files used in the Speed Listening Training Game.

## 📁 Required Sound Files

The following sound files are required for the game to function properly:

### Essential Sound File List
- `bird_chirp.mp3` - 🐦 Bird chirping
- `car_horn.mp3` - 🚗 Car horn
- `bell_ring.mp3` - 🔔 Bell ringing
- `applause.mp3` - 👏 Applause
- `water_drop.mp3` - 💧 Water drop
- `dog_bark.mp3` - 🐕 Dog barking
- `footsteps.mp3` - 👣 Footsteps
- `door_knock.mp3` - 🚪 Door knocking
- `clock_tick.mp3` - ⏰ Clock ticking
- `rain_drop.mp3` - 🌧️ Rain drop

## 📋 File Requirements

### Supported Formats
- MP3 (recommended)
- WAV
- OGG
- M4A

### Quality Recommendations
- **Sample Rate**: 44.1kHz or higher
- **Bitrate**: 128kbps or higher
- **Length**: Approximately 2 seconds per sound (automatically adjusted)
- **File Size**: 1MB or less per file

## ⚡ Automatic Length Adjustment Feature

### 🎯 Key Features
- **Automatic Adjustment**: Uploaded sound files are automatically adjusted to 2 seconds
- **Front Portion Usage**: Files longer than 2 seconds use only the beginning portion
- **Repetition Compensation**: Files shorter than 2 seconds are repeated to match 2 seconds
- **Game Compatibility**: All sounds play for exactly 2 seconds, ensuring consistent game timing

### 🔧 How It Works
1. **Long Files (e.g., 5 seconds)**: Use only the first 2 seconds
2. **Short Files (e.g., 1 second)**: Repeat 1 second twice to match 2 seconds
3. **Exact Files (2 seconds)**: Use as is

### 📡 API Endpoints
- **`/api/sounds/<sound_id>`**: 2-second adjusted sound (for game use)
- **`/api/sounds/<sound_id>/original`**: Original sound (no length adjustment)

## 🎵 Sound File Preparation Methods

### 1. Download Free Sound Effects
- [Freesound.org](https://freesound.org/)
- [Zapsplat](https://www.zapsplat.com/)
- [BBC Sound Effects](https://sound-effects.bbcrewind.co.uk/)
- [OpenGameArt](https://opengameart.org/)

### 2. Rename Files
Rename downloaded files to exactly match the list above.

### 3. Format Conversion (if needed)
Use audio editing software or online converters to convert to MP3 format.

### 4. Length Considerations
- **Recommended**: Files close to 2 seconds in length
- **Acceptable**: Files in the 1-10 second range (automatically adjusted)
- **Caution**: Very short files (less than 0.5 seconds) may have quality degradation when repeated

## 🔧 Troubleshooting

### When Sounds Don't Play
1. Check if the filename is correct
2. Verify the file is not corrupted
3. Ensure the format is supported
4. Check file permissions

### When Sound Quality is Poor
1. Replace with higher quality files
2. Improve quality using audio editing software
3. Apply noise reduction and normalization

### When Length Adjustment Doesn't Work Properly
1. Verify PyAudio library is installed
2. Check if file format can be converted to WAV
3. Test original file using `/original` endpoint

## 📝 Notes

- Use only sound files that are free of copyright issues
- Check licenses if considering commercial use
- Sound files are core elements of the game, so choose carefully
- **Length adjustment is automatic, so you don't need to worry about original file length**

## 🚀 Game Testing

After preparing all sound files, test the game with:

```bash
python test_speed_listening.py
```

Then run Flask app to test actual API:

```bash
python app.py
```

## 🔍 Sound Information Check

To check sound file status:

```bash
# List of available sounds (including length information)
GET /api/sounds

# Sound directory information
GET /api/sounds/directory-info
```

This allows you to check the original length and adjusted length of each sound.
