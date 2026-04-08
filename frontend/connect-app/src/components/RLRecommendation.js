import React, { useState } from 'react';
import './RLRecommendation.css';

/**
 * RL 추천 표시 컴포넌트
 * @param {Object} props - 컴포넌트 props
 * @param {Object} props.recommendation - RL 추천 데이터
 * @param {boolean} props.isLoading - 로딩 상태
 * @param {string} props.error - 에러 메시지
 * @param {boolean} props.isHealthy - RL 시스템 상태
 * @param {Function} props.onGameSelect - 게임 선택 콜백
 */
const RLRecommendation = ({ 
  recommendation, 
  isLoading, 
  error, 
  isHealthy, 
  onGameSelect 
}) => {
  const [isCollapsed, setIsCollapsed] = useState(true);
  const hiddenGameTypes = new Set(['speed_listening', 'speed-listening']);
  
  // 디버깅: 추천 데이터 확인
  console.log('RLRecommendation props:', {
    recommendation,
    isLoading,
    error,
    isHealthy
  });
  // 로딩 상태 표시
  if (isLoading) {
    return (
      <div className="rl-recommendation loading">
        <div className="rl-spinner"></div>
        <p>AI is analyzing the optimal game...</p>
      </div>
    );
  }

  // 에러 상태 표시
  if (error) {
    return (
      <div className="rl-recommendation error">
        <div className="rl-error-icon">⚠️</div>
        <p>There was a problem with the recommendation system.</p>
        <small>{error}</small>
      </div>
    );
  }

  // 시스템 상태 불량 시 표시
  if (!isHealthy) {
    return (
      <div className="rl-recommendation warning">
        <div className="rl-warning-icon">⚠️</div>
        <p>The recommendation system is unavailable.</p>
        <small>Please use the regular game selection.</small>
      </div>
    );
  }

  // 추천 데이터가 없는 경우
  if (!recommendation) {
    return (
      <div className="rl-recommendation no-recommendation">
        <div className="rl-info-icon">ℹ️</div>
        <p>Please start playing games to receive recommendations!</p>
        <button 
          className="rl-manual-button"
          onClick={() => {
            console.log('Manual recommendation request from no-recommendation state...');
            // 부모 컴포넌트에서 전달받은 onGameSelect를 통해 수동 추천 요청
            if (onGameSelect) {
              onGameSelect('manual_recommendation');
            }
          }}
        >
          Get Recommendation
        </button>
      </div>
    );
  }

  // 모든 게임 정보
  const gameInfo = {
    'number_logic': {
      name: 'Number Logic Game',
      description: 'Find number patterns and guess the next number',
      emoji: '🔢',
      color: '#4CAF50'
    },
    'number-logic': {
      name: 'Number Logic',
      description: 'Find number patterns and guess the next number',
      emoji: '🔢',
      color: '#4CAF50'
    },
    'speed_listening': {
      name: 'Speed Listening',
      description: 'Listen to sounds and match them in order',
      emoji: '🎧',
      color: '#2196F3'
    },
    'speed-listening': {
      name: 'Speed Listening',
      description: 'Listen to sounds and match them in order',
      emoji: '🎧',
      color: '#2196F3'
    },
    'speed_processing': {
      name: 'Number Sprint',
      description: 'Select the largest number in each series.',
      emoji: '⚡',
      color: '#FF9800'
    },
    'number_sprint': {
      name: 'Number Sprint',
      description: 'Select the largest number in each series.',
      emoji: '⚡',
      color: '#FF9800'
    },
    'memorygame': {
      name: 'Thai Game',
      description: 'Connect Thai words with English',
      emoji: '🧩',
      color: '#9C27B0'
    },
    'thai_game': {
      name: 'Thai Game',
      description: 'Connect Thai words with English',
      emoji: '🧩',
      color: '#9C27B0'
    },
    'optionsformatching': {
      name: 'Color/Shape Match',
      description: 'Match colors and shapes',
      emoji: '🎨',
      color: '#E91E63'
    },
    'writingexercise': {
      name: 'Memory Reflections',
      description: 'Reflect on memories and write about them',
      emoji: '✍️',
      color: '#795548'
    },
    'memory_reflection': {
      name: 'Memory Reflections',
      description: 'Reflect on memories and write about them',
      emoji: '✍️',
      color: '#795548'
    },
    'eventsexercise': {
      name: 'Connect the Memories',
      description: 'Connect memories to create stories',
      emoji: '📅',
      color: '#607D8B'
    },
    'wordsearch': {
      name: 'Word Search',
      description: 'Find and mark words in the grid',
      emoji: '🔍',
      color: '#3F51B5'
    },
    'singledigitblitz': {
      name: 'Single-Digit Blitz',
      description: 'Quickly solve single-digit calculations',
      emoji: '🧠',
      color: '#ff7cd4'
    },
    'memory_math_interrupt': {
      name: 'Memory Math',
      description: 'Combine memory and math in this challenge',
      emoji: '🧮',
      color: '#FF5722'
    },
    'memory-math-interrupt': {
      name: 'Memory Math',
      description: 'Combine memory and math in this challenge',
      emoji: '🧮',
      color: '#FF5722'
    },
    'memory_math': {
      name: 'Memory Math',
      description: 'Combine memory and math in this challenge',
      emoji: '🧮',
      color: '#FF5722'
    },
    // 새로운 게임 타입들 추가
    'color-match': {
      name: 'Color Match',
      description: 'Match colors quickly',
      emoji: '🎨',
      color: '#E91E63'
    },
    'shape-match': {
      name: 'Shape Match',
      description: 'Match shapes quickly',
      emoji: '🎨',
      color: '#E91E63'
    },
    'color_shape_match': {
      name: 'Color/Shape Match',
      description: 'Match colors and shapes quickly',
      emoji: '🎨',
      color: '#E91E63'
    },
    'events-exercise': {
      name: 'Connect the Memories',
      description: 'Connect memories to create stories',
      emoji: '📅',
      color: '#607D8B'
    },
    'connect_the_memories': {
      name: 'Connect the Memories',
      description: 'Connect memories to create stories',
      emoji: '📅',
      color: '#607D8B'
    },
    'word-search': {
      name: 'Word Search',
      description: 'Find and mark words in the grid',
      emoji: '🔍',
      color: '#3F51B5'
    },
    'word_search': {
      name: 'Word Search',
      description: 'Find and mark words in the grid',
      emoji: '🔍',
      color: '#3F51B5'
    },
    'single-digit-blitz': {
      name: 'Single-Digit Blitz',
      description: 'Quickly solve single-digit calculations',
      emoji: '🧠',
      color: '#ff7cd4'
    },
    'single_digit_blitz': {
      name: 'Single-Digit Blitz',
      description: 'Quickly solve single-digit calculations',
      emoji: '🧠',
      color: '#ff7cd4'
    }
  };

  const game = gameInfo[recommendation.recommendedGame] || {
    name: recommendation.recommendedGame,
    description: 'AI recommended game',
    emoji: '🎮',
    color: '#9C27B0'
  };

  const confidencePercentage = Math.round(recommendation.confidence * 100);
  
  console.log('Game info:', {
    recommendedGame: recommendation.recommendedGame,
    game: game,
    confidence: recommendation.confidence,
    confidencePercentage: confidencePercentage
  });

  return (
    <div className={`rl-recommendation active ${isCollapsed ? 'collapsed' : ''}`}>
      <div className="rl-header">
        <div className="rl-ai-icon">🤖</div>
        <h3>{recommendation.isDefault ? 'Recommended Game' : 'AI Recommended Game'}</h3>
        <button 
          className="rl-collapse-button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          title={isCollapsed ? 'Expand' : 'Collapse'}
        >
          {isCollapsed ? '▼' : '▲'}
        </button>
      </div>
      
      {!isCollapsed && (
        <>
          {hiddenGameTypes.has(recommendation.recommendedGame) ? (
            <div className="rl-game-card" style={{ borderColor: '#9E9E9E' }}>
              <div className="rl-game-emoji" style={{ fontSize: '2em', marginBottom: '10px' }}>🎮</div>
              <div className="rl-game-info">
                <h4 className="rl-game-name" style={{ fontSize: '1.2em', marginBottom: '5px' }}>Recommended Game</h4>
                <p className="rl-game-description" style={{ fontSize: '0.9em', color: '#666' }}>
                  This game is currently hidden. Please select another game.
                </p>
              </div>
            </div>
          ) : (
            <div className="rl-game-card" style={{ borderColor: game.color }}>
              <div className="rl-game-emoji" style={{ fontSize: '2em', marginBottom: '10px' }}>{game.emoji}</div>
              <div className="rl-game-info">
                <h4 className="rl-game-name" style={{ fontSize: '1.2em', marginBottom: '5px' }}>{game.name}</h4>
                <p className="rl-game-description" style={{ fontSize: '0.9em', color: '#666' }}>{game.description}</p>
              </div>
            </div>
          )}

          <div className="rl-actions">
            <button 
              className="rl-play-button"
              style={{ backgroundColor: hiddenGameTypes.has(recommendation.recommendedGame) ? '#9E9E9E' : game.color }}
              onClick={() => onGameSelect && onGameSelect(hiddenGameTypes.has(recommendation.recommendedGame) ? 'other' : recommendation.recommendedGame)}
            >
              {hiddenGameTypes.has(recommendation.recommendedGame) ? 'Select Other Game' : 'Play Recommended Game'}
            </button>
            <button 
              className="rl-other-button"
              onClick={() => onGameSelect && onGameSelect('other')}
            >
              Select Other Game
            </button>
          </div>

          <div className="rl-footer">
            <small>
              {recommendation.isDefault 
                ? '💡 Please start playing games to receive recommendations!'
                : '💡 AI has analyzed your learning patterns to recommend the optimal game'
              }
            </small>
          </div>
        </>
      )}
    </div>
  );
};

export default RLRecommendation;
