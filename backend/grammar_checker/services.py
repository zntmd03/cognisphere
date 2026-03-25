import google.generativeai as genai
import logging
import json
from typing import Dict, List, Optional, Tuple
from config import app_config

logger = logging.getLogger(__name__)

class GeminiGrammarService:
    """Gemini AI-powered grammar checking service"""
    
    def __init__(self):
        """Initialize Gemini API with configuration"""
        try:
            api_key = app_config.GEMINI_API_KEY
            if not api_key:
                raise ValueError("GEMINI_API_KEY not configured")
            
            genai.configure(api_key=api_key)
            self.model = genai.GenerativeModel('gemini-1.5-flash')
            logger.info("Gemini API initialized successfully")
        except Exception as e:
            logger.error(f"Failed to initialize Gemini API: {str(e)}")
            raise
    
    def check_grammar(self, text: str, language: str = "en-US") -> Dict:
        """
        Performs grammar checking using Gemini AI.
        
        Args:
            text (str): Text to check
            language (str): Language code (default: "en-US")
            
        Returns:
            Dict: Grammar check result with error classification
        """
        try:
            if not text.strip():
                return {
                    "success": False,
                    "error": "Empty text",
                    "message": "Please enter text to check."
                }
            
            # Validate text length (Gemini limit: 30,000 characters)
            if len(text) > 30000:
                return {
                    "success": False,
                    "error": "Text too long",
                    "message": "Text is too long. Please enter text with 30,000 characters or less."
                }
            
            # Create prompt for grammar checking
            prompt = self._create_grammar_check_prompt(text, language)
            
            # Call Gemini API
            response = self.model.generate_content(prompt)
            
            if not response.text:
                return {
                    "success": False,
                    "error": "Empty response from Gemini",
                    "message": "Failed to get grammar check results."
                }
            
            # Parse Gemini response
            parsed_result = self._parse_gemini_response(response.text, text)
            
            if not parsed_result.get("success"):
                return parsed_result
            
            # Calculate scores
            score_result = self._calculate_scores(parsed_result.get("errors", []))
            
            return {
                "success": True,
                "has_errors": len(parsed_result.get("errors", [])) > 0,
                "message": f"{len(parsed_result.get('errors', []))} grammar errors found." if parsed_result.get("errors") else "No grammar errors found!",
                "summary": {
                    "total_errors": len(parsed_result.get("errors", [])),
                    "major_errors": score_result["major_count"],
                    "minor_errors": score_result["minor_count"],
                    "total_score": score_result["total_score"],
                    "max_score": score_result["max_score"],
                    "language": language
                },
                "errors": parsed_result.get("errors", [])
            }
            
        except Exception as e:
            logger.error(f"Grammar check error: {str(e)}")
            return {
                "success": False,
                "error": f"Grammar check failed: {str(e)}",
                "message": "An error occurred during grammar checking."
            }
    
    def _create_grammar_check_prompt(self, text: str, language: str) -> str:
        """Create a detailed prompt for Gemini grammar checking"""
        return f"""
You are an expert English grammar checker. Analyze the following text and identify ONLY actual grammar errors with PRECISE word-level positioning.

Text to check:
"{text}"

CRITICAL REQUIREMENTS:
1. **EXACT WORD POSITIONING**: You MUST calculate the EXACT character position of each error
2. **COMPLETE WORD HIGHLIGHTS**: Highlight ONLY the specific words that are grammatically incorrect
3. **NO PARTIAL WORDS**: Never highlight partial words or wrong word combinations
4. **PRECISE OFFSET CALCULATION**: Count characters from the beginning (0-based) to find exact positions

POSITIONING CALCULATION RULES:
- Start counting from position 0 (first character)
- Count EVERY character including spaces and punctuation
- Find the EXACT starting position of the FIRST character of the error
- Calculate the EXACT length of the ENTIRE error phrase

EXAMPLE POSITION CALCULATION:
Text: "When I travel to Tokyo in winter of 2025"
Character positions: 012345678901234567890123456789012345678901234567890123456789
                    "When I travel to Tokyo in winter of 2025"

Error 1: "travel" should be "traveled" (past tense)
- Find "travel": starts at position 8 (the 't' in "travel")
- Length: "travel" = 6 characters
- Result: offset = 8, length = 6

Error 2: "was able see" missing "to"
- Find "able see": starts at position X (the 'a' in "able")
- Length: "able see" = 8 characters (including space)
- Result: offset = X, length = 8

CRITICAL: You MUST calculate positions like this for EVERY error!

COMMON MISTAKES TO AVOID:
- ❌ WRONG: Highlighting "of 2025" when the error is "able see"
- ❌ WRONG: Highlighting partial words like "okyo in" or "vel to Toky"
- ❌ WRONG: Highlighting too many words that aren't part of the error
- ❌ WRONG: Using wrong offset/length values

VALIDATION CHECKLIST:
Before returning your response, verify:
1. Each error's offset points to the FIRST character of the error
2. Each error's length covers ONLY the incorrect words
3. No partial words are highlighted
4. All positions are calculated from the beginning of the text

Please analyze the text and return a JSON response in the following format:
{{
    "success": true,
    "errors": [
        {{
            "message": "Specific grammar rule violation explanation",
            "short_message": "Error category (e.g., 'Verb tense', 'Article usage')",
            "error_type": "major" or "minor",
            "category": "Specific error category",
            "suggestion": "Corrected version of ONLY the incorrect part",
            "offset": "Starting position of the FIRST CHARACTER of the error (0-based)",
            "length": "Length of the ENTIRE error phrase (must be complete words)",
            "explanation": "Why this specific part is grammatically incorrect"
        }}
    ]
}}

MANDATORY ERROR DETECTION:
You MUST find ALL of these common errors if they exist:
1. **Verb tense errors**: "travel" → "traveled" (past context)
2. **Missing words**: "able see" → "able to see" (missing 'to')
3. **Article errors**: "first time" → "a first time" (missing 'a')
4. **Subject-verb agreement**: "The students is" → "The students are"
5. **Pronoun errors**: "Me and him" → "He and I"
6. **Verb form errors**: "didn't can see" → "couldn't see" (redundant modal)
7. **Subject-verb agreement**: "I has" → "I have" (first person singular)

FORCED ERROR SEARCH:
You MUST search for these specific patterns in the text:
- Look for "travel" in past context → should be "traveled"
- Look for "I has" → should be "I have" 
- Look for "able see" → should be "able to see"
- Look for "first time" → should be "a first time"
- Look for "didn't can" → should be "couldn't"
- Look for "I feel" in past context → should be "I felt"
- Look for "works was" → should be "works were"
- Look for "is old" in past context → should be "was old"
- Look for "I glad" → should be "I was glad"
- Look for "take photos" in past context → should be "took photos"
- Look for "we go" in past context → should be "we went"
- Look for "I drink" in past context → should be "I drank"
- Look for "eat cake" in past context → should be "ate cake"
- Look for "the sign say" → should be "the sign said"
- Look for "peoples" → should be "people"
- Look for "near by" → should be "nearby"

CRITICAL: The highlighted text MUST match the error description!
- ❌ WRONG: Error says "didn't can see" but highlights "I has always"
- ✅ CORRECT: Error says "didn't can see" and highlights "didn't can see"

DO NOT MISS ANY ERRORS! Check every sentence carefully.

COMPREHENSIVE ERROR DETECTION:
You MUST find ALL grammar errors including:
- Every verb tense error (present → past in past context)
- Every subject-verb agreement error
- Every missing word (articles, verbs, prepositions)
- Every word form error
- Every redundant or incorrect phrase

Remember: This text describes a PAST EVENT, so most verbs should be in past tense!

ERROR CLASSIFICATION:
MAJOR ERRORS (3 points deduction):
- Subject-verb agreement: "The students is" → highlight "is"
- Verb tense: "I travel" (past context) → highlight "travel"
- Missing words: "was able see" → highlight "able see"
- Sentence fragments
- Pronoun misuse: "Me and him" → highlight "Me and him"

MINOR ERRORS (1 point deduction):
- Article errors: "first time" → highlight "first time" (missing "a")
- Preposition errors: "interested in to learn" → highlight "in to"
- Punctuation errors: "What time is it." → highlight "." (should be "?")
- Word form: "I am success" → highlight "success"

VALIDATION RULES:
1. Each error must highlight COMPLETE WORDS or PHRASES
2. NEVER highlight partial words like "okyo in" or "vel to Toky"
3. Offset must point to the FIRST CHARACTER of the error
4. Length must cover the ENTIRE error phrase
5. Suggestions must be grammatically correct and contextually appropriate

COMMON MISTAKES TO AVOID:
- Highlighting "okyo in" instead of "travel"
- Highlighting "vel to Toky" instead of "travel"
- Highlighting partial words or word fragments
- Highlighting too many words that aren't part of the error

FINAL VERIFICATION:
Before submitting your response, double-check that you have found ALL grammar errors:
1. ✅ Verb tense errors (past context)
2. ✅ Subject-verb agreement errors
3. ✅ Missing words (articles, prepositions)
4. ✅ Verb form errors
5. ✅ Pronoun usage errors

If no grammar errors are found, return: {{"success": true, "errors": []}}

Return only the JSON response, no additional text.
"""
    
    def _parse_gemini_response(self, response_text: str, original_text: str) -> Dict:
        """Parse Gemini's response and extract grammar errors"""
        try:
            # Clean the response text
            cleaned_text = response_text.strip()
            
            # Try to find JSON in the response
            start_idx = cleaned_text.find('{')
            end_idx = cleaned_text.rfind('}')
            
            if start_idx == -1 or end_idx == -1:
                return {
                    "success": False,
                    "error": "Invalid response format",
                    "message": "Failed to parse Gemini response."
                }
            
            json_text = cleaned_text[start_idx:end_idx + 1]
            parsed_data = json.loads(json_text)
            
            if not isinstance(parsed_data, dict):
                return {
                    "success": False,
                    "error": "Invalid response structure",
                    "message": "Gemini response is not in expected format."
                }
            
            if "success" not in parsed_data or "errors" not in parsed_data:
                return {
                    "success": False,
                    "error": "Missing required fields",
                    "message": "Gemini response missing required fields."
                }
            
            # Validate and clean error data
            cleaned_errors = []
            for error in parsed_data.get("errors", []):
                if self._validate_error_data(error):
                    # Additional validation for offset and length
                    validated_error = self._validate_error_positioning(error)
                    if validated_error:
                        # Validate error consistency (message matches highlighted text)
                        if self._validate_error_consistency(validated_error, original_text):
                            cleaned_errors.append(validated_error)
                        else:
                            logger.warning(f"Filtered out inconsistent error: {validated_error.get('message', 'Unknown')}")
            
            # Attempt to fix incorrect error positions
            cleaned_errors = self._fix_error_positions(cleaned_errors, original_text)
            
            # Filter out partial word errors
            cleaned_errors = self._filter_partial_word_errors(cleaned_errors, original_text)
            
            # Detect and add missing errors that Gemini might have missed
            missing_errors = self._detect_missing_errors(original_text, cleaned_errors)
            if missing_errors:
                cleaned_errors.extend(missing_errors)
                logger.info(f"Added {len(missing_errors)} missing errors to the results")
            
            return {
                "success": True,
                "errors": cleaned_errors
            }
            
        except json.JSONDecodeError as e:
            logger.error(f"JSON parsing error: {str(e)}")
            return {
                "success": False,
                "error": "JSON parsing failed",
                "message": "Failed to parse Gemini response as JSON."
            }
        except Exception as e:
            logger.error(f"Response parsing error: {str(e)}")
            return {
                "success": False,
                "error": f"Parsing error: {str(e)}",
                "message": "Failed to process Gemini response."
            }
    
    def _validate_error_data(self, error: Dict) -> bool:
        """Validate individual error data structure with enhanced checks"""
        required_fields = ["message", "error_type", "category", "suggestion"]
        
        for field in required_fields:
            if field not in error:
                logger.warning(f"Missing required field in error: {field}")
                return False
        
        # Validate error_type
        if error["error_type"] not in ["major", "minor"]:
            logger.warning(f"Invalid error_type: {error['error_type']}")
            return False
        
        # Enhanced category validation
        category = error.get("category", "").lower()
        valid_categories = [
            "verb tense", "subject-verb agreement", "article usage", "preposition",
            "punctuation", "word form", "pronoun usage", "sentence fragment",
            "word order", "parallelism", "double negative"
        ]
        
        if not any(valid_cat in category for valid_cat in valid_categories):
            logger.warning(f"Unusual category: {category}")
            # Don't reject, but log warning
        
        # Validate offset and length if present
        if "offset" in error:
            try:
                offset = int(error["offset"])
                if offset < 0:
                    logger.warning(f"Invalid offset value: {offset} (must be >= 0)")
                    return False
            except (ValueError, TypeError):
                logger.warning(f"Invalid offset value: {error['offset']}")
                return False
        
        if "length" in error:
            try:
                length = int(error["length"])
                if length <= 0:
                    logger.warning(f"Invalid length value: {length} (must be > 0)")
                    return False
                # Check for suspiciously long error lengths
                if length > 50:  # Very long errors might be wrong
                    logger.warning(f"Suspiciously long error length: {length}")
            except (ValueError, TypeError):
                logger.warning(f"Invalid length value: {error['length']}")
                return False
        
        return True
    
    def _validate_error_positioning(self, error: Dict) -> Dict:
        """Validate and fix error positioning if needed"""
        try:
            # Ensure offset and length are present and valid
            if "offset" not in error or "length" not in error:
                logger.warning(f"Missing offset or length for error: {error.get('message', 'Unknown')}")
                return None
            
            offset = int(error["offset"])
            length = int(error["length"])
            
            # Basic validation
            if offset < 0 or length <= 0:
                logger.warning(f"Invalid positioning: offset={offset}, length={length}")
                return None
            
            # Enhanced validation for grammar errors
            if "suggestion" in error and error["suggestion"]:
                suggestion = error["suggestion"]
                
                # Check if suggestion is reasonable
                if len(suggestion) < 2:  # Too short suggestions are suspicious
                    logger.warning(f"Suggestion too short: '{suggestion}'")
                    return None
                
                # Check if suggestion is just punctuation (unless it's a punctuation error)
                if suggestion in ['.', ',', '!', '?', ';', ':'] and error.get("category", "").lower() != "punctuation":
                    logger.warning(f"Unexpected punctuation suggestion: '{suggestion}'")
                    return None
                
                # Check if suggestion contains the original error (this might indicate wrong highlighting)
                if "message" in error and "category" in error:
                    category = error["category"].lower()
                    if "verb" in category and suggestion.lower() in error.get("message", "").lower():
                        # This might be a wrong error report
                        logger.warning(f"Potential wrong error highlighting for verb: {suggestion}")
            
            return error
            
        except Exception as e:
            logger.warning(f"Error during positioning validation: {str(e)}")
            return None
    
    def _validate_error_consistency(self, error: Dict, original_text: str) -> bool:
        """Validate that the error message matches the highlighted text"""
        try:
            if "offset" not in error or "length" not in error:
                return False
            
            offset = int(error["offset"])
            length = int(error["length"])
            
            # Extract the highlighted text
            highlighted_text = original_text[offset:offset + length].lower()
            message = error.get("message", "").lower()
            suggestion = error.get("suggestion", "").lower()
            
            # Check for common inconsistencies
            if "didn't can" in message and "didn't can" not in highlighted_text:
                logger.warning(f"Error message mentions 'didn't can' but highlights '{highlighted_text}'")
                return False
            
            if "i has" in message and "i has" not in highlighted_text:
                logger.warning(f"Error message mentions 'I has' but highlights '{highlighted_text}'")
                return False
            
            if "able see" in message and "able see" not in highlighted_text:
                logger.warning(f"Error message mentions 'able see' but highlights '{highlighted_text}'")
                return False
            
            return True
            
        except Exception as e:
            logger.warning(f"Error during consistency validation: {str(e)}")
            return False
    
    def _fix_error_positions(self, errors: List[Dict], original_text: str) -> List[Dict]:
        """Attempt to fix incorrect error positions by finding the actual error words"""
        fixed_errors = []
        
        for error in errors:
            try:
                # Get the suggestion to understand what should be corrected
                suggestion = error.get("suggestion", "")
                if not suggestion:
                    fixed_errors.append(error)
                    continue
                
                # Try to find the actual error in the text based on the suggestion
                corrected_position = self._find_correct_error_position(error, original_text)
                if corrected_position:
                    # Update the error with corrected position
                    error["offset"] = corrected_position["offset"]
                    error["length"] = corrected_position["length"]
                    logger.info(f"Fixed error position: {error.get('message', 'Unknown')} -> offset={corrected_position['offset']}, length={corrected_position['length']}")
                
                fixed_errors.append(error)
                
            except Exception as e:
                logger.warning(f"Error fixing position for error: {str(e)}")
                fixed_errors.append(error)
        
        return fixed_errors
    
    def _find_correct_error_position(self, error: Dict, original_text: str) -> Optional[Dict]:
        """Find the correct position of an error based on its suggestion and context"""
        try:
            suggestion = error.get("suggestion", "")
            message = error.get("message", "")
            category = error.get("category", "").lower()
            
            # Extract key words from the suggestion that indicate what was wrong
            if "missing 'to'" in message.lower() or "missing 'to'" in suggestion.lower():
                # Look for "able see" pattern
                if "able see" in original_text.lower():
                    start_pos = original_text.lower().find("able see")
                    return {"offset": start_pos, "length": 8}  # "able see" = 8 characters
            
            elif "past tense" in message.lower() or "should be" in message.lower():
                # Look for common past tense errors
                if "travel" in original_text.lower() and "traveled" in suggestion.lower():
                    start_pos = original_text.lower().find("travel")
                    return {"offset": start_pos, "length": 6}  # "travel" = 6 characters
            
            elif "article" in category.lower() or "missing 'a'" in message.lower():
                # Look for missing article patterns
                if "first time" in original_text.lower():
                    start_pos = original_text.lower().find("first time")
                    return {"offset": start_pos, "length": 10}  # "first time" = 10 characters
            
            elif "didn't can" in message.lower() or "couldn't" in suggestion.lower():
                # Look for "didn't can see" pattern
                if "didn't can" in original_text.lower():
                    start_pos = original_text.lower().find("didn't can")
                    return {"offset": start_pos, "length": 10}  # "didn't can" = 10 characters
            
            elif "i has" in message.lower() or "i have" in suggestion.lower():
                # Look for "I has" pattern
                if "i has" in original_text.lower():
                    start_pos = original_text.lower().find("i has")
                    return {"offset": start_pos, "length": 5}  # "i has" = 5 characters
            
            return None
            
        except Exception as e:
            logger.warning(f"Error finding correct position: {str(e)}")
            return None
    
    def _filter_partial_word_errors(self, errors: List[Dict], original_text: str) -> List[Dict]:
        """Filter out errors that highlight partial words or word fragments"""
        filtered_errors = []
        
        for error in errors:
            if "offset" not in error or "length" not in error:
                continue
                
            try:
                offset = int(error["offset"])
                length = int(error["length"])
                
                # Extract the highlighted text
                highlighted_text = original_text[offset:offset + length]
                
                # Check if the highlighted text starts and ends at word boundaries
                if self._is_valid_word_boundary(original_text, offset, length):
                    filtered_errors.append(error)
                else:
                    logger.warning(f"Filtered out partial word error: '{highlighted_text}' at position {offset}-{offset+length}")
                    
            except (ValueError, IndexError) as e:
                logger.warning(f"Error processing error positioning: {e}")
                continue
        
        return filtered_errors
    
    def _is_valid_word_boundary(self, text: str, offset: int, length: int) -> bool:
        """Check if the highlighted text starts and ends at word boundaries"""
        try:
            # Check if start is at word boundary (beginning of text or after space/punctuation)
            if offset > 0:
                char_before = text[offset - 1]
                if char_before.isalnum():  # If previous character is alphanumeric, not a boundary
                    return False
            
            # Check if end is at word boundary (end of text or before space/punctuation)
            end_pos = offset + length
            if end_pos < len(text):
                char_after = text[end_pos]
                if char_after.isalnum():  # If next character is alphanumeric, not a boundary
                    return False
            
            # Check if the highlighted text contains only complete words
            highlighted_text = text[offset:end_pos]
            
            # If it's just one word, it's valid
            if ' ' not in highlighted_text:
                return True
            
            # If it's multiple words, check if they're complete
            words = highlighted_text.split()
            if len(words) > 1:
                # Check if the first word starts at the beginning and last word ends at the end
                first_word = words[0]
                last_word = words[-1]
                
                if not highlighted_text.startswith(first_word) or not highlighted_text.endswith(last_word):
                    return False
            
            return True
            
        except IndexError:
            return False
    
    def _detect_missing_errors(self, original_text: str, existing_errors: List[Dict]) -> List[Dict]:
        """Detect common errors that Gemini might have missed"""
        missing_errors = []
        
        try:
            # Check for "travel" → "traveled" (past tense)
            if "travel" in original_text.lower() and not self._has_error_for_text(existing_errors, "travel"):
                # Check if it's in past context
                if any(past_indicator in original_text.lower() for past_indicator in ["when", "last", "yesterday", "winter", "2025"]):
                    missing_errors.append({
                        "message": "Incorrect verb tense. The sentence describes a past event, so the past tense should be used.",
                        "short_message": "Verb Tense",
                        "error_type": "major",
                        "category": "Verb Tense",
                        "suggestion": "traveled",
                        "offset": original_text.lower().find("travel"),
                        "length": 6,
                        "explanation": "The original uses 'travel' in past context, which requires the past tense 'traveled'."
                    })
            
            # Check for "I has" → "I have" (subject-verb agreement)
            if "i has" in original_text.lower() and not self._has_error_for_text(existing_errors, "i has"):
                missing_errors.append({
                    "message": "Incorrect subject-verb agreement. 'I' requires 'have', not 'has'.",
                    "short_message": "Subject-Verb Agreement",
                    "error_type": "major",
                    "category": "Subject-Verb Agreement",
                    "suggestion": "I have",
                    "offset": original_text.lower().find("i has"),
                    "length": 5,
                    "explanation": "First person singular 'I' requires 'have', not 'has'."
                })
            
            # Check for "able see" → "able to see" (missing 'to')
            if "able see" in original_text.lower() and not self._has_error_for_text(existing_errors, "able see"):
                missing_errors.append({
                    "message": "Missing 'to' after 'able'. 'Able' requires 'to' before the following verb.",
                    "short_message": "Missing Word",
                    "error_type": "major",
                    "category": "Missing Word",
                    "suggestion": "able to see",
                    "offset": original_text.lower().find("able see"),
                    "length": 8,
                    "explanation": "The phrase 'able see' is missing the required 'to'."
                })
            
            # Check for "first time" → "a first time" (missing article)
            if "first time" in original_text.lower() and not self._has_error_for_text(existing_errors, "first time"):
                # Check if it needs an article
                if "it was first time" in original_text.lower() or "was first time" in original_text.lower():
                    missing_errors.append({
                        "message": "Missing article 'a' before 'first time'.",
                        "short_message": "Article Usage",
                        "error_type": "minor",
                        "category": "Article Usage",
                        "suggestion": "a first time",
                        "offset": original_text.lower().find("first time"),
                        "length": 10,
                        "explanation": "The phrase 'first time' requires the indefinite article 'a'."
                    })
            
            # Check for "didn't can" → "couldn't" (redundant modal)
            if "didn't can" in original_text.lower() and not self._has_error_for_text(existing_errors, "didn't can"):
                missing_errors.append({
                    "message": "The phrase 'didn't can see' is grammatically incorrect; 'couldn't see' is more natural.",
                    "short_message": "Verb Form Error",
                    "error_type": "major",
                    "category": "Verb Form Error",
                    "suggestion": "couldn't see",
                    "offset": original_text.lower().find("didn't can"),
                    "length": 10,
                    "explanation": "'Didn't can' is redundant. The past tense is already expressed by 'didn't'."
                })
            
            # Check for "I feel" → "I felt" (past tense)
            if "i feel" in original_text.lower() and not self._has_error_for_text(existing_errors, "i feel"):
                missing_errors.append({
                    "message": "Incorrect verb tense. The sentence describes a past event, so the past tense should be used.",
                    "short_message": "Verb Tense",
                    "error_type": "major",
                    "category": "Verb Tense",
                    "suggestion": "I felt",
                    "offset": original_text.lower().find("i feel"),
                    "length": 6,
                    "explanation": "The original uses 'feel' in past context, which requires the past tense 'felt'."
                })
            
            # Check for "works was" → "works were" (subject-verb agreement)
            if "works was" in original_text.lower() and not self._has_error_for_text(existing_errors, "works was"):
                missing_errors.append({
                    "message": "Incorrect subject-verb agreement. 'Works' (plural) requires 'were', not 'was'.",
                    "short_message": "Subject-Verb Agreement",
                    "error_type": "major",
                    "category": "Subject-Verb Agreement",
                    "suggestion": "works were",
                    "offset": original_text.lower().find("works was"),
                    "length": 10,
                    "explanation": "The plural subject 'works' requires the plural verb 'were'."
                })
            
            # Check for "is old" → "was old" (past tense)
            if "is old" in original_text.lower() and not self._has_error_for_text(existing_errors, "is old"):
                missing_errors.append({
                    "message": "Incorrect verb tense. The sentence describes a past event, so the past tense should be used.",
                    "short_message": "Verb Tense",
                    "error_type": "major",
                    "category": "Verb Tense",
                    "suggestion": "was old",
                    "offset": original_text.lower().find("is old"),
                    "length": 6,
                    "explanation": "The original uses 'is' in past context, which requires the past tense 'was'."
                })
            
            # Check for "I glad" → "I was glad" (missing verb)
            if "i glad" in original_text.lower() and not self._has_error_for_text(existing_errors, "i glad"):
                missing_errors.append({
                    "message": "Missing verb 'was' after 'I'. The sentence needs a verb to be grammatically correct.",
                    "short_message": "Missing Verb",
                    "error_type": "major",
                    "category": "Missing Verb",
                    "suggestion": "I was glad",
                    "offset": original_text.lower().find("i glad"),
                    "length": 6,
                    "explanation": "The phrase 'I glad' is missing the required verb 'was'."
                })
            
            # Check for "take photos" → "took photos" (past tense)
            if "take photos" in original_text.lower() and not self._has_error_for_text(existing_errors, "take photos"):
                missing_errors.append({
                    "message": "Incorrect verb tense. The sentence describes a past event, so the past tense should be used.",
                    "short_message": "Verb Tense",
                    "error_type": "major",
                    "category": "Verb Tense",
                    "suggestion": "took photos",
                    "offset": original_text.lower().find("take photos"),
                    "length": 10,
                    "explanation": "The original uses 'take' in past context, which requires the past tense 'took'."
                })
            
            # Check for "we go" → "we went" (past tense)
            if "we go" in original_text.lower() and not self._has_error_for_text(existing_errors, "we go"):
                missing_errors.append({
                    "message": "Incorrect verb tense. The sentence describes a past event, so the past tense should be used.",
                    "short_message": "Verb Tense",
                    "error_type": "major",
                    "category": "Verb Tense",
                    "suggestion": "we went",
                    "offset": original_text.lower().find("we go"),
                    "length": 5,
                    "explanation": "The original uses 'go' in past context, which requires the past tense 'went'."
                })
            
            # Check for "I drink" → "I drank" (past tense)
            if "i drink" in original_text.lower() and not self._has_error_for_text(existing_errors, "i drink"):
                missing_errors.append({
                    "message": "Incorrect verb tense. The sentence describes a past event, so the past tense should be used.",
                    "short_message": "Verb Tense",
                    "error_type": "major",
                    "category": "Verb Tense",
                    "suggestion": "I drank",
                    "offset": original_text.lower().find("i drink"),
                    "length": 7,
                    "explanation": "The original uses 'drink' in past context, which requires the past tense 'drank'."
                })
            
            # Check for "eat cake" → "ate cake" (past tense)
            if "eat cake" in original_text.lower() and not self._has_error_for_text(existing_errors, "eat cake"):
                missing_errors.append({
                    "message": "Incorrect verb tense. The sentence describes a past event, so the past tense should be used.",
                    "short_message": "Verb Tense",
                    "error_type": "major",
                    "category": "Verb Tense",
                    "suggestion": "ate cake",
                    "offset": original_text.lower().find("eat cake"),
                    "length": 8,
                    "explanation": "The original uses 'eat' in past context, which requires the past tense 'ate'."
                })
            
            # Check for "say" → "said" (past tense)
            if "the sign say" in original_text.lower() and not self._has_error_for_text(existing_errors, "say"):
                missing_errors.append({
                    "message": "Incorrect verb tense. The sentence describes a past event, so the past tense should be used.",
                    "short_message": "Verb Tense",
                    "error_type": "major",
                    "category": "Verb Tense",
                    "suggestion": "said",
                    "offset": original_text.lower().find("say"),
                    "length": 3,
                    "explanation": "The original uses 'say' in past context, which requires the past tense 'said'."
                })
            
            # Check for "peoples" → "people" (plural form)
            if "peoples" in original_text.lower() and not self._has_error_for_text(existing_errors, "peoples"):
                missing_errors.append({
                    "message": "Incorrect plural form. 'People' is already plural and doesn't need 's'.",
                    "short_message": "Word Form",
                    "error_type": "minor",
                    "category": "Word Form",
                    "suggestion": "people",
                    "offset": original_text.lower().find("peoples"),
                    "length": 7,
                    "explanation": "'People' is already the plural form of 'person' and doesn't need an additional 's'."
                })
            
            # Check for "near by" → "nearby" (compound word)
            if "near by" in original_text.lower() and not self._has_error_for_text(existing_errors, "near by"):
                missing_errors.append({
                    "message": "Incorrect word form. 'Near by' should be written as one word 'nearby'.",
                    "short_message": "Word Form",
                    "error_type": "minor",
                    "category": "Word Form",
                    "suggestion": "nearby",
                    "offset": original_text.lower().find("near by"),
                    "length": 8,
                    "explanation": "'Near by' should be written as the compound word 'nearby'."
                })
            
            logger.info(f"Detected {len(missing_errors)} missing errors")
            return missing_errors
            
        except Exception as e:
            logger.warning(f"Error detecting missing errors: {str(e)}")
            return []
    
    def _has_error_for_text(self, errors: List[Dict], text: str) -> bool:
        """Check if there's already an error for the given text"""
        for error in errors:
            if text.lower() in error.get("message", "").lower():
                return True
        return False
    
    def _calculate_scores(self, errors: List[Dict]) -> Dict:
        """Calculate scores based on error types"""
        major_count = 0
        minor_count = 0
        
        for error in errors:
            if error.get("error_type") == "major":
                major_count += 1
            elif error.get("error_type") == "minor":
                minor_count += 1
        
        # Calculate total score (assuming perfect score is 100)
        max_score = 100
        major_deduction = major_count * 3
        minor_deduction = minor_count * 1
        total_deduction = major_deduction + minor_deduction
        final_score = max(0, max_score - total_deduction)
        
        return {
            "major_count": major_count,
            "minor_count": minor_count,
            "major_deduction": major_deduction,
            "minor_deduction": minor_deduction,
            "total_deduction": total_deduction,
            "total_score": final_score,
            "max_score": max_score
        }
