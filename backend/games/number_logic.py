from flask import Blueprint, request, jsonify
import random
import math
from typing import Dict, List, Tuple, Optional

number_logic_bp = Blueprint('number_logic', __name__)

def normalize_difficulty(raw_difficulty: str) -> str:
    """
    Normalize 5-level difficulty to 3-level (easy/medium/hard)
    - very_easy + easy → easy
    - medium → medium
    - hard + very_hard → hard
    """
    if raw_difficulty in ['very_easy', 'easy']:
        return 'easy'
    elif raw_difficulty == 'medium':
        return 'medium'
    elif raw_difficulty in ['hard', 'very_hard']:
        return 'hard'
    else:
        # Default to easy for unknown values
        return 'easy'

class NumberLogicGame:
    """Number Logic Game with 3 difficulty levels (easy/medium/hard)"""
    
    def __init__(self):
        # 3단계 난이도: very_easy + easy → easy, medium → medium, hard + very_hard → hard
        self.difficulty_levels = {
            'easy': ['add_n', 'subtract_n', 'multiply_n', 'divide_n'],  # very_easy + easy 패턴 통합
            'medium': ['add_subtract_alternate'],
            'hard': ['square_pattern', 'fibonacci', 'compound_rule', 'position_based']  # hard + very_hard 패턴 통합
        }
    
    def generate_sequence(self, difficulty: str, pattern_type: str) -> Tuple[List[int], int, str]:
        """Generate a sequence based on difficulty and pattern type"""
        # Normalize difficulty to 3 levels
        normalized_difficulty = normalize_difficulty(difficulty)
        
        if normalized_difficulty == 'easy':
            if pattern_type == 'add_n':
                return self._generate_add_sequence()
            elif pattern_type == 'subtract_n':
                return self._generate_subtract_sequence()
            elif pattern_type == 'multiply_n':
                return self._generate_multiply_sequence()
            elif pattern_type == 'divide_n':
                return self._generate_divide_sequence()
        
        elif normalized_difficulty == 'medium':
            if pattern_type == 'add_subtract_alternate':
                return self._generate_add_subtract_alternate_sequence()
        
        elif normalized_difficulty == 'hard':
            if pattern_type == 'square_pattern':
                return self._generate_square_sequence()
            elif pattern_type == 'fibonacci':
                return self._generate_fibonacci_sequence()
            elif pattern_type == 'compound_rule':
                return self._generate_compound_sequence()
            elif pattern_type == 'position_based':
                return self._generate_position_based_sequence()
        
        # Default fallback
        return self._generate_add_sequence()
    
    def _generate_add_sequence(self) -> Tuple[List[int], int, str]:
        """Generate sequence with constant addition"""
        # Very Easy mode: Limit numbers to 1~30 range
        start = random.randint(1, 15)  # Limit start number to 1~15 so that 4 additions don't exceed 30
        
        # Calculate the maximum safe increment to ensure answer <= 30
        # We need 5 numbers total (4 in sequence + 1 answer)
        # If start is X, we need: X + 4*increment <= 30
        # So: increment <= (30 - X) / 4
        max_safe_increment = (30 - start) // 4
        if max_safe_increment < 1:
            max_safe_increment = 1
        
        # Use an increment that's safe but still challenging
        increment = random.randint(1, min(5, max_safe_increment))
        
        sequence = [start]
        
        for i in range(4):
            next_num = sequence[-1] + increment
            sequence.append(next_num)
        
        answer = sequence[-1] + increment
        
        # Double-check that answer is valid
        if answer > 30:
            answer = 30
        
        explanation = f"Increase by {increment}"
        return sequence, answer, explanation
    
    def _generate_subtract_sequence(self) -> Tuple[List[int], int, str]:
        """Generate sequence with constant subtraction"""
        # Very Easy mode: Limit numbers to 1~30 range and ensure no negative answers
        start = random.randint(15, 30)  # Limit start number to 15~30
        
        # Calculate the maximum safe decrement to ensure answer >= 1
        # We need 5 numbers total (4 in sequence + 1 answer)
        # If start is X, we need: X - 4*decrement >= 1
        # So: decrement <= (X - 1) / 4
        max_safe_decrement = (start - 1) // 4
        if max_safe_decrement < 1:
            max_safe_decrement = 1
        
        # Use a decrement that's safe but still challenging
        decrement = random.randint(1, min(5, max_safe_decrement))
        
        sequence = [start]
        
        for i in range(4):
            next_num = sequence[-1] - decrement
            sequence.append(next_num)
        
        answer = sequence[-1] - decrement
        
        # Verify that the entire sequence and answer are valid (no negative numbers)
        if answer < 1:
            # If answer would be negative, regenerate with a smaller decrement
            # Recalculate with a smaller decrement that ensures answer >= 1
            adjusted_decrement = max(1, (start - 1) // 5)  # 5 steps total
            if adjusted_decrement < decrement:
                # Regenerate sequence with adjusted decrement
                sequence = [start]
                for i in range(4):
                    next_num = sequence[-1] - adjusted_decrement
                    sequence.append(next_num)
                answer = sequence[-1] - adjusted_decrement
                decrement = adjusted_decrement
        
        explanation = f"Decrease by {decrement}"
        return sequence, answer, explanation
    
    def _generate_multiply_sequence(self) -> Tuple[List[int], int, str]:
        """Generate sequence with constant multiplication"""
        # Easy mode: Ensure all numbers (including start) are 200 or below
        multiplier = random.randint(2, 5)
        
        # Calculate maximum safe start number to ensure all numbers <= 200
        # We need 5 numbers total (4 in sequence + 1 answer)
        # If start is X, we need: X * (multiplier^4) <= 200
        # So: X <= 200 / (multiplier^4)
        max_safe_start = 200 // (multiplier ** 4)
        if max_safe_start < 1:
            max_safe_start = 1
        
        # Use a start number that's safe but still challenging
        start = random.randint(1, max_safe_start)
        
        sequence = [start]
        
        for i in range(4):
            next_num = sequence[-1] * multiplier
            sequence.append(next_num)
        
        answer = sequence[-1] * multiplier
        
        # Double-check that all numbers including answer are valid
        if answer > 200:
            answer = 200
        
        explanation = f"Multiplied by {multiplier} each time"
        return sequence, answer, explanation
    
    def _generate_divide_sequence(self) -> Tuple[List[int], int, str]:
        """Generate sequence with constant division"""
        # Easy mode: Ensure all numbers are natural numbers and use exact divisors
        # Allow starting numbers up to 500 for more variety
        divisor = random.choice([2, 3, 4])
        
        # Use exact powers of the divisor to ensure clean division
        # For divisor 2: use 2^4 = 16, 2^5 = 32, 2^6 = 64, 2^7 = 128, 2^8 = 256, 2^9 = 512
        # For divisor 3: use 3^4 = 81, 3^5 = 243, 3^6 = 729 (but limit to 500)
        # For divisor 4: use 4^4 = 256, 4^5 = 1024 (but limit to 500)
        
        if divisor == 2:
            start_number = random.choice([16, 32, 64, 128, 256, 512])
        elif divisor == 3:
            start_number = random.choice([81, 243])
        elif divisor == 4:
            start_number = 256
        
        sequence = []
        current = start_number
        
        # Generate 4 numbers in the sequence (ensure all numbers are divisible by divisor)
        for i in range(4):
            sequence.append(current)
            # Next number is current number divided by divisor (guarantee remainder = 0)
            current = current // divisor
        
        # The answer should be the divisor itself
        answer = divisor
        
        explanation = f"Each number is divided by {divisor}"
        return sequence, answer, explanation
    
    def _generate_add_subtract_alternate_sequence(self) -> Tuple[List[int], int, str]:
        """Generate sequence with alternating add/subtract pattern"""
        start = random.randint(20, 60)
        add_value = random.randint(8, 25)
        subtract_value = random.randint(3, 12)
        sequence = [start]
        
        for i in range(4):
            if i % 2 == 0:  # Even index: add
                sequence.append(sequence[-1] + add_value)
            else:  # Odd index: subtract
                sequence.append(sequence[-1] - subtract_value)
        
        # Next should be add (even index)
        answer = sequence[-1] + add_value
        explanation = f"+{add_value}, -{subtract_value} alternates"
        return sequence, answer, explanation
    
    def _generate_square_sequence(self) -> Tuple[List[int], int, str]:
        """Generate sequence with square pattern"""
        max_start = 10
        
        start = random.randint(3, max_start)
        sequence = []
        
        for i in range(5):
            sequence.append((start + i) ** 2)
        
        answer = (start + 5) ** 2
        
        # Double-check that answer is within limit
        if answer > 225:
            answer = 225
        
        explanation = f"Squares: n²"
        return sequence, answer, explanation
    
    def _generate_fibonacci_sequence(self) -> Tuple[List[int], int, str]:
        """Generate Fibonacci-like sequence"""
        start1 = random.randint(2, 8)
        start2 = random.randint(2, 8)
        sequence = [start1, start2]
        
        for i in range(3):
            sequence.append(sequence[-1] + sequence[-2])
        
        answer = sequence[-1] + sequence[-2]
        explanation = "Sum of previous two numbers"
        return sequence, answer, explanation
    
    def _generate_compound_sequence(self) -> Tuple[List[int], int, str]:
        """Generate sequence with increasing increment"""
        start = random.randint(5, 25)
        sequence = [start]
        increment = random.randint(3, 8)
        
        for i in range(4):
            sequence.append(sequence[-1] + increment)
            increment += random.randint(1, 3)
        
        answer = sequence[-1] + increment
        explanation = f"Increasing increment pattern"
        return sequence, answer, explanation
    
    def _generate_position_based_sequence(self) -> Tuple[List[int], int, str]:
        """Generate sequence based on position (n² + offset)"""
        offset = random.randint(2, 15)
        sequence = []
        
        for i in range(5):
            sequence.append((i + 1) ** 2 + offset)
        
        answer = 6 ** 2 + offset
        explanation = f"nth term = n² + {offset}"
        return sequence, answer, explanation
    
    def check_answer(self, user_answer: int, correct_answer: int) -> Dict[str, any]:
        """Check if user answer is correct"""
        is_correct = user_answer == correct_answer
        return {
            'correct': is_correct,
            'user_answer': user_answer,
            'correct_answer': correct_answer
        }

# Initialize game instance
game = NumberLogicGame()

@number_logic_bp.route('/number-logic/new-problem', methods=['POST'])
def new_problem():
    """Generate a new number logic problem"""
    try:
        data = request.get_json()
        raw_difficulty = data.get('difficulty', 'easy')
        
        # Normalize difficulty to 3 levels (easy/medium/hard)
        normalized_difficulty = normalize_difficulty(raw_difficulty)
        
        if normalized_difficulty not in game.difficulty_levels:
            return jsonify({'error': 'Invalid difficulty level'}), 400
        
        # Randomly select pattern type for the normalized difficulty
        pattern_type = random.choice(game.difficulty_levels[normalized_difficulty])
        
        sequence, answer, explanation = game.generate_sequence(normalized_difficulty, pattern_type)
        
        return jsonify({
            'sequence': sequence,
            'difficulty': normalized_difficulty,  # Return normalized difficulty
            'pattern_type': pattern_type,
            'explanation': explanation
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@number_logic_bp.route('/number-logic/check-answer', methods=['POST'])
def check_answer():
    """Check user's answer"""
    try:
        data = request.get_json()
        user_answer = data.get('answer')
        correct_answer = data.get('correct_answer')
        explanation = data.get('explanation', '')
        uid = data.get('uid')
        session_id = data.get('sessionId')
        event_id = data.get('eventId')
        
        if user_answer is None or correct_answer is None:
            return jsonify({'error': 'Missing answer or correct_answer'}), 400
        
        result = game.check_answer(user_answer, correct_answer)
        result['explanation'] = explanation
        
        if uid and session_id and event_id:
            try:
                from rl.services import RLService
                rl_service = RLService()
                
                gameplay_id = rl_service.log_gameplay(
                    uid=uid,
                    session_id=session_id,
                    game_type="number_logic",
                    score=result.get('score', 0.0),
                    reaction_time_avg=result.get('reaction_time', 0.0),
                    completed=result.get('is_correct', False),
                    duration_sec=result.get('duration', 0),
                    skipped=False,
                    terminated_early=False
                )
                
                feedback = rl_service.submit_feedback(
                    event_id=event_id,
                    accepted=True,
                    terminated_early=False,
                    curr_score=result.get('score', 0.0),
                    prev_score=0.0,
                    game_type="number_logic"
                )
                
                result['rl_feedback'] = {
                    'gameplay_id': gameplay_id,
                    'reward': feedback.get('reward', 0.0)
                }
                
            except Exception as rl_error:
                print(f"RL feedback error: {rl_error}")
        
        return jsonify(result)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@number_logic_bp.route('/number-logic/difficulty-levels', methods=['GET'])
def get_difficulty_levels():
    """Get available difficulty levels and their pattern types"""
    return jsonify({
        'difficulty_levels': game.difficulty_levels
    })

@number_logic_bp.route('/number-logic/examples', methods=['GET'])
def get_examples():
    """Get example problems for each difficulty level (3 levels: easy/medium/hard)"""
    examples = {
        'easy': {
            'add_n': {
                'sequence': [2, 4, 6, 8],
                'answer': 10,
                'explanation': 'Increase by 2'
            },
            'subtract_n': {
                'sequence': [15, 12, 9, 6],
                'answer': 3,
                'explanation': 'Decrease by 3'
            },
            'multiply_n': {
                'sequence': [1, 2, 4, 8],
                'answer': 16,
                'explanation': 'Multiplied by 2 each time'
            },
            'divide_n': {
                'sequence': [81, 27, 9, 3],
                'answer': 3,
                'explanation': 'Each number is divided by 3'
            }
        },
        'medium': {
            'add_subtract_alternate': {
                'sequence': [5, 10, 8, 13, 11],
                'answer': 16,
                'explanation': '+5, -2 alternates'
            }
        },
        'hard': {
            'square_pattern': {
                'sequence': [1, 4, 9, 16],
                'answer': 25,
                'explanation': 'Squares: n²'
            },
            'fibonacci': {
                'sequence': [1, 1, 2, 3, 5],
                'answer': 8,
                'explanation': 'Sum of previous two numbers'
            },
            'compound_rule': {
                'sequence': [2, 4, 7, 11, 16],
                'answer': 22,
                'explanation': '+2, +3, +4, +5...'
            },
            'position_based': {
                'sequence': [2, 5, 10, 17],
                'answer': 26,
                'explanation': 'nth term = n² + 1'
            }
        }
    }
    
    return jsonify(examples) 