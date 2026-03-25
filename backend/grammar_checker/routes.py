from flask import Blueprint, request, jsonify
import logging
from .services import GeminiGrammarService

logger = logging.getLogger(__name__)

grammar_checker_bp = Blueprint('grammar_checker', __name__)

@grammar_checker_bp.route('/grammar/check', methods=['POST'])
def check_grammar():
    """
    Endpoint for performing grammar checking using Gemini AI
    
    Request Body:
    {
        "text": "Text to check",
        "language": "en-US"  // Optional, default: "en-US"
    }
    
    Returns:
    {
        "success": true,
        "has_errors": true/false,
        "message": "Result message",
        "summary": {
            "total_errors": 0,
            "major_errors": 0,
            "minor_errors": 0,
            "total_score": 100,
            "max_score": 100,
            "language": "en-US"
        },
        "errors": [
            {
                "message": "Error description",
                "short_message": "Short description",
                "error_type": "major" or "minor",
                "category": "Error category",
                "suggestion": "Corrected version",
                "offset": 10,
                "length": 5,
                "explanation": "Why this is an error"
            }
        ]
    }
    """
    try:
        # Add logging for debugging
        logger.info(f"=== Grammar Check Request Received ===")
        logger.info(f"Request URL: {request.url}")
        logger.info(f"Request Method: {request.method}")
        logger.info(f"Request Headers: {dict(request.headers)}")
        logger.info(f"Request Data: {request.get_data()}")
        logger.info(f"=====================================")
        
        # Validate request data
        if not request.is_json:
            return jsonify({
                "success": False,
                "error": "Content-Type must be application/json",
                "message": "Please request in JSON format."
            }), 400
        
        data = request.get_json()
        
        # Validate required parameters
        if not data or 'text' not in data:
            return jsonify({
                "success": False,
                "error": "Missing required parameter: text",
                "message": "Please enter text to check."
            }), 400
        
        text = data.get('text', '').strip()
        
        # Validate text length
        if len(text) > 30000:
            return jsonify({
                "success": False,
                "error": "Text too long",
                "message": "Text is too long. Please enter text with 30,000 characters or less."
            }), 400
        
        if len(text) == 0:
            return jsonify({
                "success": False,
                "error": "Empty text",
                "message": "Please enter text to check."
            }), 400
        
        # Optional parameters
        language = data.get('language', 'en-US')
        
        logger.info(f"Grammar check request: {len(text)} characters, language: {language}")
        
        # Initialize Gemini service
        try:
            grammar_service = GeminiGrammarService()
        except Exception as e:
            logger.error(f"Failed to initialize Gemini service: {str(e)}")
            return jsonify({
                "success": False,
                "error": "Service initialization failed",
                "message": "Grammar checking service is not available."
            }), 500
        
        # Call Gemini grammar checking
        result = grammar_service.check_grammar(text, language)
        
        if not result.get("success"):
            return jsonify(result), 500
        
        return jsonify(result)
        
    except Exception as e:
        logger.error(f"Grammar check endpoint error: {str(e)}")
        return jsonify({
            "success": False,
            "error": f"Internal server error: {str(e)}",
            "message": "An internal server error occurred."
        }), 500

@grammar_checker_bp.route('/grammar/health', methods=['GET'])
def health_check():
    """Grammar checker service health check endpoint"""
    logger.info(f"Health check request received: {request.url}")
    
    try:
        # Try to initialize service to check if it's working
        grammar_service = GeminiGrammarService()
        return jsonify({
            "success": True,
            "message": "Grammar checker service is running",
            "status": "healthy",
            "service": "Gemini AI Grammar Checker"
        })
    except Exception as e:
        logger.error(f"Health check failed: {str(e)}")
        return jsonify({
            "success": False,
            "message": "Grammar checker service is not available",
            "status": "unhealthy",
            "error": str(e)
        }), 500

@grammar_checker_bp.route('/grammar/info', methods=['GET'])
def get_service_info():
    """Grammar checker service information endpoint"""
    return jsonify({
        "success": True,
        "service": "Gemini AI Grammar Checker",
        "ai_model": "gemini-1.5-flash",
        "max_text_length": "30,000 characters",
        "supported_languages": [
            "en-US (English US)",
            "en-GB (English UK)",
            "Other languages supported by Gemini"
        ],
        "features": [
            "Advanced grammar checking using AI",
            "Major/Minor error classification",
            "Scoring system (Major: -3, Minor: -1)",
            "Detailed error explanations",
            "Correction suggestions",
            "Error positioning and categorization"
        ],
        "error_types": {
            "major_errors": {
                "description": "Critical grammar errors (3 points deduction)",
                "examples": [
                    "Subject-verb agreement errors",
                    "Verb tense errors",
                    "Sentence fragments",
                    "Misuse of pronouns",
                    "Incorrect word order",
                    "Faulty parallelism",
                    "Double negatives"
                ]
            },
            "minor_errors": {
                "description": "Minor grammar errors (1 point deduction)",
                "examples": [
                    "Article errors (a, an, the)",
                    "Preposition errors",
                    "Punctuation errors",
                    "Word form errors"
                ]
            }
        },
        "scoring": {
            "perfect_score": 100,
            "major_error_deduction": 3,
            "minor_error_deduction": 1,
            "minimum_score": 0
        }
    })
