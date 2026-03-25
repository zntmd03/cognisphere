# Gemini AI Grammar Checker

This service performs advanced grammar checking using Google's Gemini AI. It provides more accurate and detailed grammar error detection compared to the LanguageTool API.

## Key Features

### 1. AI-Powered Grammar Checking
- Uses Gemini 1.5 Flash model
- Context-aware accurate error detection
- Natural language-based error explanations

### 2. Error Classification System
- **Major Errors (3 points deduction)**: Critical grammar errors
- **Minor Errors (1 point deduction)**: Minor grammar errors

### 3. Scoring System
- Base score: 100 points
- Major Error: -3 points
- Minor Error: -1 point
- Minimum score: 0 points

## Major Errors (3 points deduction)

1. **Subject-verb agreement errors**: Subject-verb agreement issues
2. **Verb tense errors**: Verb tense inconsistencies
3. **Sentence fragments**: Incomplete sentences
4. **Misuse of pronouns**: Incorrect pronoun usage
5. **Incorrect word order**: Word order errors that distort meaning
6. **Faulty parallelism**: Parallel structure errors
7. **Double negatives**: Double negative constructions

## Minor Errors (1 point deduction)

1. **Article errors**: Article usage errors (a, an, the)
2. **Preposition errors**: Preposition usage errors
3. **Punctuation errors**: Punctuation mark errors
4. **Word form errors**: Word form errors (noun vs verb, etc.)

## API Endpoints

### 1. Grammar Check
```
POST /api/grammar/check
```

**Request Body:**
```json
{
    "text": "Text to check",
    "language": "en-US"  // Optional, default: "en-US"
}
```

**Response:**
```json
{
    "success": true,
    "has_errors": true,
    "message": "2 grammar errors found.",
    "summary": {
        "total_errors": 2,
        "major_errors": 1,
        "minor_errors": 1,
        "total_score": 96,
        "max_score": 100,
        "language": "en-US"
    },
    "errors": [
        {
            "message": "Subject-verb agreement error",
            "short_message": "Agreement error",
            "error_type": "major",
            "category": "Subject-verb agreement",
            "suggestion": "are",
            "offset": 15,
            "length": 3,
            "explanation": "The subject 'students' is plural, so the verb should be 'are'"
        }
    ]
}
```

### 2. Service Health Check
```
GET /api/grammar/health
```

### 3. Service Information
```
GET /api/grammar/info
```

## Configuration

### Environment Variables
Add the following to your `.env` file:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

### Google Cloud Secret Manager (Production)
For production environments, store `GEMINI_API_KEY` in Google Cloud Secret Manager.

## Installation and Setup

1. **Install Dependencies**
```bash
pip install -r requirements.txt
```

2. **Set Environment Variables**
```bash
export GEMINI_API_KEY="your_api_key"
```

3. **Run Server**
```bash
python app.py
```

## Usage Examples

### Python Client
```python
import requests

url = "http://localhost:5000/api/grammar/check"
data = {
    "text": "The students is studying hard for the exam.",
    "language": "en-US"
}

response = requests.post(url, json=data)
result = response.json()

print(f"Score: {result['summary']['total_score']}")
print(f"Major errors: {result['summary']['major_errors']}")
print(f"Minor errors: {result['summary']['minor_errors']}")

for error in result['errors']:
    print(f"- {error['message']} (Type: {error['error_type']})")
```

### cURL
```bash
curl -X POST http://localhost:5000/api/grammar/check \
  -H "Content-Type: application/json" \
  -d '{"text": "The students is studying hard for the exam."}'
```

## Limitations

- **Text Length**: Maximum 30,000 characters
- **API Calls**: Subject to Gemini API usage limits
- **Language Support**: Primarily English (can utilize Gemini's multilingual support)

## Error Handling

The service handles the following error scenarios:

- Missing or invalid API keys
- Text length exceeded
- Empty text
- Gemini API response errors
- JSON parsing errors

## Performance Optimization

- Uses Gemini 1.5 Flash model for fast responses
- Efficient prompt engineering
- Error data validation and cleaning
- Debugging support through logging
