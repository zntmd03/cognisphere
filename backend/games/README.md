# Number Logic Game

A mathematical sequence prediction game that trains logical reasoning skills through progressively challenging number patterns.

## Game Overview

The Number Logic Game presents players with number sequences and challenges them to identify the hidden pattern to predict the next number. The game features 5 difficulty levels, each with specific pattern types designed to gradually build logical reasoning skills.

## Difficulty Levels

### 1. Very Easy
- **Pattern Types**: Addition (+n), Subtraction (-n)
- **Examples**:
  - Addition: 2, 4, 6, 8, __ (Answer: 10, Pattern: +2)
  - Subtraction: 15, 12, 9, 6, __ (Answer: 3, Pattern: -3)

### 2. Easy
- **Pattern Types**: Multiplication (×n), Division (/n)
- **Examples**:
  - Multiplication: 1, 2, 4, 8, __ (Answer: 16, Pattern: ×2)
  - Division: 243, 81, 27, 9, __ (Answer: 3, Pattern: ÷3)

### 3. Medium
- **Pattern Types**: Alternating Addition/Subtraction
- **Examples**:
  - 5, 10, 8, 13, 11, __ (Answer: 16, Pattern: +5, -2 alternates)

### 4. Hard
- **Pattern Types**: Square Patterns, Fibonacci Sequences
- **Examples**:
  - Square: 1, 4, 9, 16, __ (Answer: 25, Pattern: n²)
  - Fibonacci: 1, 1, 2, 3, 5, __ (Answer: 8, Pattern: sum of previous two)

### 5. Very Hard
- **Pattern Types**: Compound Rules, Position-Based Rules
- **Examples**:
  - Compound: 2, 4, 7, 11, 16, __ (Answer: 22, Pattern: +2, +3, +4, +5...)
  - Position: 2, 5, 10, 17, __ (Answer: 26, Pattern: n² + 1)

## API Endpoints

### 1. Generate New Problem
**POST** `/api/number-logic/new-problem`

Generate a new number sequence problem.

**Request Body:**
```json
{
  "difficulty": "very_easy"  // Options: very_easy, easy, medium, hard, very_hard
}
```

**Response:**
```json
{
  "sequence": [2, 4, 6, 8],
  "difficulty": "very_easy",
  "pattern_type": "add_n",
  "explanation": "Increase by 2"
}
```

### 2. Check Answer
**POST** `/api/number-logic/check-answer`

Check if the user's answer is correct.

**Request Body:**
```json
{
  "answer": 10,
  "correct_answer": 10,
  "explanation": "Increase by 2"
}
```

**Response:**
```json
{
  "correct": true,
  "user_answer": 10,
  "correct_answer": 10,
  "explanation": "Increase by 2"
}
```

### 3. Get Difficulty Levels
**GET** `/api/number-logic/difficulty-levels`

Get all available difficulty levels and their pattern types.

**Response:**
```json
{
  "difficulty_levels": {
    "very_easy": ["add_n", "subtract_n"],
    "easy": ["multiply_n", "divide_n"],
    "medium": ["add_subtract_alternate"],
    "hard": ["square_pattern", "fibonacci"],
    "very_hard": ["compound_rule", "position_based"]
  }
}
```

### 4. Get Examples
**GET** `/api/number-logic/examples`

Get example problems for each difficulty level.

**Response:**
```json
{
  "very_easy": {
    "add_n": {
      "sequence": [2, 4, 6, 8],
      "answer": 10,
      "explanation": "Increase by 2"
    },
    "subtract_n": {
      "sequence": [15, 12, 9, 6],
      "answer": 3,
      "explanation": "Decrease by 3"
    }
  },
  // ... other difficulty levels
}
```

## Usage Examples

### JavaScript/React Example
```javascript
// Generate a new problem
const generateProblem = async (difficulty) => {
  const response = await fetch('/api/number-logic/new-problem', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ difficulty })
  });
  return await response.json();
};

// Check user's answer
const checkAnswer = async (userAnswer, correctAnswer, explanation) => {
  const response = await fetch('/api/number-logic/check-answer', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      answer: userAnswer,
      correct_answer: correctAnswer,
      explanation: explanation
    })
  });
  return await response.json();
};

// Usage
const problem = await generateProblem('very_easy');
console.log('Sequence:', problem.sequence); // [2, 4, 6, 8]
console.log('Pattern:', problem.explanation); // "Increase by 2"

const result = await checkAnswer(10, 10, problem.explanation);
console.log('Correct:', result.correct); // true
```

### Python Example
```python
import requests

# Generate a new problem
def generate_problem(difficulty):
    response = requests.post('http://localhost:8080/api/number-logic/new-problem', 
                           json={'difficulty': difficulty})
    return response.json()

# Check user's answer
def check_answer(user_answer, correct_answer, explanation):
    response = requests.post('http://localhost:8080/api/number-logic/check-answer',
                           json={
                               'answer': user_answer,
                               'correct_answer': correct_answer,
                               'explanation': explanation
                           })
    return response.json()

# Usage
problem = generate_problem('very_easy')
print(f"Sequence: {problem['sequence']}")
print(f"Pattern: {problem['explanation']}")

result = check_answer(10, 10, problem['explanation'])
print(f"Correct: {result['correct']}")
```

## Game Flow

1. **Present Problem**: Display the number sequence to the player
2. **User Input**: Player enters their prediction using a numeric keypad
3. **Immediate Feedback**: Show whether the answer is correct/incorrect with explanation
4. **Progressive Difficulty**: Gradually increase difficulty as player improves

## Educational Benefits

- **Logical Reasoning**: Trains pattern recognition and logical thinking
- **Mathematical Skills**: Reinforces arithmetic operations and number relationships
- **Problem Solving**: Develops systematic approach to solving complex patterns
- **Progressive Learning**: Step-by-step difficulty increase builds confidence

## Technical Implementation

The game is built using:
- **Flask**: Web framework for API endpoints
- **Python**: Core game logic and sequence generation
- **Random Generation**: Dynamic problem creation for variety
- **RESTful API**: Clean, stateless interface for frontend integration

## Error Handling

The API includes comprehensive error handling for:
- Invalid difficulty levels
- Missing request parameters
- Server errors
- Invalid data types

All errors return appropriate HTTP status codes and descriptive error messages. 