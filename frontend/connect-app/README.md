# Connect the Memories - CogniSphere

A comprehensive cognitive training and memory connection application built with React, featuring AI-powered grammar checking using Google Gemini.

## 🚀 Features

### Core Functionality
- **Memory Reflections**: Writing exercises with AI-powered grammar checking
- **Cognitive Training Games**: Various exercises for memory, logic, and processing speed
- **Memory Gallery**: Personal photo collection and memory management
- **Progress Tracking**: Monitor cognitive improvement over time
- **User Management**: Support for primary users and support users

### 🧠 New Gemini Grammar Checker
- **AI-Powered Analysis**: Uses Google Gemini 1.5 Flash for advanced grammar checking
- **Smart Error Classification**: Major and minor error categorization with intelligent scoring
- **Word Boundary Validation**: Prevents partial word highlighting for accurate error positioning
- **Enhanced Error Filtering**: Automatic filtering of invalid or suspicious error reports
- **Dynamic Scoring System**: Major errors (-3 points), Minor errors (-1 point)
- **Detailed Explanations**: Comprehensive error explanations and suggestions
- **Real-time Feedback**: Instant grammar analysis with visual error highlighting

### 🔧 Enhanced Backend Features
- **Word-Level Positioning**: Only complete words are highlighted, preventing partial word errors
- **Automatic Validation**: Backend automatically filters out invalid error reports
- **Improved Accuracy**: Better error detection with reduced false positives
- **Smart Categorization**: Intelligent classification of grammar errors by severity
- **Quality Assurance**: Built-in validation ensures only high-quality results reach the frontend

## 🔧 Technology Stack

- **Frontend**: React 18, React Router, CSS3
- **AI Grammar Checking**: Google Gemini API
- **Backend**: Node.js/Express (referenced)
- **Authentication**: JWT-based auth system
- **Database**: Firebase (referenced)

## 📱 Getting Started

### Prerequisites
- Node.js 16+ 
- npm or yarn
- Google Gemini API key (for backend)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd connect-the-memories/connect-app
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start development server**
   ```bash
   npm start
   ```

4. **Open your browser**
   Navigate to [http://localhost:3000](http://localhost:3000)

## 🧪 Testing the Grammar Checker

### Test Component
Access the grammar checker test at `/grammar-checker-test` to:
- Test API endpoints (health, info, grammar check)
- Try sample texts with common grammar errors
- View detailed error analysis and scoring
- Examine raw API responses

### Sample Test Texts
The test component includes pre-loaded examples:
- Subject-verb agreement errors
- Verb tense issues
- Article usage problems
- Plural/singular mismatches

## 🔌 API Endpoints

### Grammar Checking
- `POST /grammar/check` - Analyze text for grammar errors
- `GET /grammar/health` - Service health check
- `GET /grammar/info` - Service information

### Response Format
```json
{
  "success": true,
  "has_errors": true,
  "summary": {
    "total_errors": 2,
    "major_errors": 1,
    "minor_errors": 1,
    "total_score": 96,
    "max_score": 100
  },
  "errors": [
    {
      "error_type": "major",
      "category": "Subject-verb agreement",
      "message": "Subject-verb agreement error",
      "suggestion": "are",
      "explanation": "The subject 'students' is plural...",
      "offset": 15,
      "length": 3
    }
  ]
}
```

## 🎨 UI Components

### WritingExercise
- Enhanced with new Gemini grammar checking
- Real-time error highlighting
- Error type-based color coding
- Interactive score breakdown

### GrammarCheckerTest
- Comprehensive testing interface
- Sample text library
- API endpoint testing
- Response visualization

## 🎯 Error Classification

### Major Errors (-3 points)
- **Subject-verb agreement**: Incorrect verb forms for subject number
- **Verb tense**: Wrong tense usage in context
- **Missing words**: Essential words omitted from sentences
- **Sentence fragments**: Incomplete sentence structures
- **Pronoun misuse**: Incorrect pronoun references

### Minor Errors (-1 point)
- **Article errors**: Incorrect use of a/an/the
- **Preposition errors**: Wrong preposition usage
- **Punctuation errors**: Missing or incorrect punctuation
- **Word form errors**: Incorrect word forms (e.g., adjective vs. adverb)

### 🔍 Word Boundary Validation
- **Complete Word Highlighting**: Only full words are highlighted, never partial words
- **Automatic Filtering**: Backend automatically removes invalid error reports
- **Quality Assurance**: Ensures accurate and reliable grammar checking results
- **Reduced False Positives**: Better accuracy through intelligent validation

## 🌙 Dark Mode Support
- Automatic theme detection
- Consistent styling across components
- Enhanced readability in low-light conditions

## 📱 Responsive Design
- Mobile-first approach
- Adaptive layouts for all screen sizes
- Touch-friendly interactions

## 🚀 Available Scripts

- `npm start` - Development server
- `npm test` - Run test suite
- `npm run build` - Production build
- `npm run eject` - Eject from Create React App

## 🔒 Environment Variables

Ensure your backend has:
```bash
GEMINI_API_KEY=your_gemini_api_key_here
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License.

## 🆘 Support

For issues and questions:
- Check the test component for API validation
- Review console logs for debugging
- Ensure backend services are running
- Verify API key configuration

---

**Built with ❤️ for cognitive health and memory connection**
