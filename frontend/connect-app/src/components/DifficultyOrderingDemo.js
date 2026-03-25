/**
 * Difficulty Ordering Demo Component
 * 난이도 순서 재정렬 시스템 테스트를 위한 데모 컴포넌트
 */
import React, { useState, useEffect } from 'react';
import DifficultyOrderingService from '../api/difficultyOrderingService';

const DifficultyOrderingDemo = () => {
  const [userId, setUserId] = useState('demo_user');
  const [selectedGame, setSelectedGame] = useState('single_digit_blitz');
  const [difficultyOrder, setDifficultyOrder] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [statistics, setStatistics] = useState(null);
  const [availableGames, setAvailableGames] = useState([]);

  // 사용 가능한 게임 목록 로드
  useEffect(() => {
    const loadGames = async () => {
      try {
        const result = await DifficultyOrderingService.getAvailableGames();
        if (result.success) {
          setAvailableGames(result.games);
        }
      } catch (error) {
        console.error('Error loading games:', error);
      }
    };
    loadGames();
  }, []);

  // 난이도 순서 로드
  const loadDifficultyOrder = async () => {
    setIsLoading(true);
    setError(null);
    try {
      console.log(`Loading difficulty order for user: ${userId}, game: ${selectedGame}`);
      const result = await DifficultyOrderingService.getDifficultyOrdering(userId, selectedGame);
      console.log('Difficulty ordering result:', result);
      
      if (result.success) {
        const orderedLevels = result.ordered_levels.map((level, index) => ({
          level,
          confidence: result.level_confidences[level],
          displayName: DifficultyOrderingService.getDifficultyDisplayName(level),
          rank: index + 1
        }));
        console.log('Ordered levels:', orderedLevels);
        setDifficultyOrder(orderedLevels);
      } else {
        console.error('Failed to load difficulty order:', result.error);
        setError(result.error);
      }
    } catch (error) {
      console.error('Error loading difficulty order:', error);
      setError(error.message);
    } finally {
      setIsLoading(false);
    }
  };

  // 사용자 통계 로드
  const loadStatistics = async () => {
    try {
      console.log(`Loading statistics for user: ${userId}`);
      const result = await DifficultyOrderingService.getUserStatistics(userId);
      console.log('Statistics result:', result);
      
      if (result.success) {
        setStatistics(result.statistics);
        console.log('Statistics loaded successfully:', result.statistics);
      } else {
        console.error('Failed to load statistics:', result.error);
        setError(result.error);
      }
    } catch (error) {
      console.error('Error loading statistics:', error);
      setError(error.message);
    }
  };

  // 시뮬레이션 데이터로 성과 업데이트
  const simulatePerformance = async (game, level) => {
    try {
      // 랜덤한 성과 데이터 생성
      const accuracy = Math.random() * 0.4 + 0.5; // 0.5 ~ 0.9
      const reactionTimeMs = Math.random() * 2000 + 1000; // 1000 ~ 3000ms
      const completed = Math.random() > 0.1; // 90% 완료율

      console.log(`Simulating performance for ${game}/${level}: accuracy=${accuracy.toFixed(2)}, reactionTime=${reactionTimeMs.toFixed(0)}ms, completed=${completed}`);

      const result = await DifficultyOrderingService.updatePerformance(
        userId, game, level, accuracy, reactionTimeMs, completed
      );

      if (result.success) {
        console.log('Performance updated successfully, reloading data...');
        // 난이도 순서 다시 로드
        await loadDifficultyOrder();
        await loadStatistics();
        alert(`Performance updated for ${game}/${level}: accuracy=${accuracy.toFixed(2)}, reactionTime=${reactionTimeMs.toFixed(0)}ms, completed=${completed}\n\nDifficulty order has been updated!`);
      } else {
        alert(`Error: ${result.error}`);
      }
    } catch (error) {
      console.error('Simulation error:', error);
      alert(`Error: ${error.message}`);
    }
  };

  return (
    <div style={{ padding: '20px', maxWidth: '800px', margin: '0 auto' }}>
      <h1>Difficulty Ordering System Demo</h1>
      
      <div style={{ marginBottom: '20px' }}>
        <label>
          User ID: 
          <input 
            type="text" 
            value={userId} 
            onChange={(e) => setUserId(e.target.value)}
            style={{ marginLeft: '10px', padding: '5px' }}
          />
        </label>
      </div>

      <div style={{ marginBottom: '20px' }}>
        <label>
          Game: 
          <select 
            value={selectedGame} 
            onChange={(e) => setSelectedGame(e.target.value)}
            style={{ marginLeft: '10px', padding: '5px' }}
          >
            {availableGames.map(game => (
              <option key={game} value={game}>{game}</option>
            ))}
          </select>
        </label>
      </div>

      <div style={{ marginBottom: '20px' }}>
        <button 
          onClick={loadDifficultyOrder} 
          disabled={isLoading}
          style={{ padding: '10px 20px', marginRight: '10px' }}
        >
          {isLoading ? 'Loading...' : 'Load Difficulty Order'}
        </button>
        
        <button 
          onClick={loadStatistics}
          style={{ padding: '10px 20px', marginRight: '10px' }}
        >
          Load Statistics
        </button>
      </div>

      {error && (
        <div style={{ color: 'red', marginBottom: '20px' }}>
          Error: {error}
        </div>
      )}

      {difficultyOrder.length > 0 && (
        <div style={{ marginBottom: '30px' }}>
          <h2>Difficulty Order for {selectedGame}</h2>
          <p style={{ color: '#666', fontSize: '14px', marginBottom: '15px' }}>
            Click "Simulate" to test different performance levels and see how the order changes!
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {difficultyOrder.map((item, index) => (
              <div 
                key={item.level}
                style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  alignItems: 'center',
                  padding: '15px',
                  border: '2px solid #007bff',
                  borderRadius: '8px',
                  backgroundColor: `rgba(0, 123, 255, ${item.confidence * 0.2})`,
                  transition: 'all 0.3s ease',
                  transform: `scale(${0.95 + item.confidence * 0.1})`
                }}
              >
                <div>
                  <strong style={{ fontSize: '18px', color: '#007bff' }}>#{item.rank}</strong> 
                  <span style={{ fontSize: '16px', fontWeight: 'bold', marginLeft: '8px' }}>{item.displayName}</span>
                  <div style={{ marginTop: '5px', color: '#666', fontSize: '12px' }}>
                    Confidence: {(item.confidence * 100).toFixed(1)}%
                  </div>
                </div>
                <button 
                  onClick={() => simulatePerformance(selectedGame, item.level)}
                  style={{ 
                    padding: '8px 16px', 
                    fontSize: '14px',
                    backgroundColor: '#28a745',
                    color: 'white',
                    border: 'none',
                    borderRadius: '5px',
                    cursor: 'pointer',
                    fontWeight: 'bold'
                  }}
                >
                  Simulate
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <h2>User Statistics</h2>
        <p style={{ color: '#666', fontSize: '14px', marginBottom: '15px' }}>
          Beta distribution parameters for each difficulty level
        </p>
        
        {statistics ? (
          statistics.games && Object.keys(statistics.games).length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
              {Object.entries(statistics.games).map(([gameName, gameStats]) => (
                <div key={gameName} style={{ border: '1px solid #ccc', padding: '15px', borderRadius: '5px' }}>
                  <h3>{gameName}</h3>
                  {Object.entries(gameStats).map(([level, levelStats]) => (
                    <div key={level} style={{ marginBottom: '10px', padding: '5px', backgroundColor: '#f5f5f5' }}>
                      <strong>{DifficultyOrderingService.getDifficultyDisplayName(level)}</strong>
                      <div style={{ fontSize: '12px', color: '#666' }}>
                        Expected Reward: {(levelStats.expected_reward * 100).toFixed(1)}%
                        <br />
                        Confidence: {(levelStats.confidence * 100).toFixed(1)}%
                        <br />
                        Total Trials: {levelStats.total_trials}
                        <br />
                        Alpha: {levelStats.alpha.toFixed(2)}, Beta: {levelStats.beta.toFixed(2)}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: '20px', textAlign: 'center', color: '#666' }}>
              No statistics available. Try simulating some game performances first!
            </div>
          )
        ) : (
          <div style={{ padding: '20px', textAlign: 'center', color: '#666' }}>
            Click "Load Statistics" to load user statistics
          </div>
        )}
      </div>

      <div style={{ marginTop: '30px', padding: '20px', backgroundColor: '#f8f9fa', borderRadius: '5px' }}>
        <h3>How to Test:</h3>
        <ol>
          <li>Select a user ID and game</li>
          <li>Click "Load Difficulty Order" to see the current difficulty ranking</li>
          <li>Click "Simulate" on any difficulty to simulate a game performance</li>
          <li>Watch how the difficulty order changes based on simulated performance</li>
          <li>Click "Load Statistics" to see detailed Beta distribution parameters</li>
        </ol>
        
        <h4>API Endpoints:</h4>
        <ul>
          <li><code>POST /rl/difficulty/update-performance</code> - Update user performance</li>
          <li><code>GET /rl/difficulty/ordering/&#123;userId&#125;/&#123;game&#125;</code> - Get difficulty ordering</li>
          <li><code>GET /rl/difficulty/statistics/&#123;userId&#125;</code> - Get user statistics</li>
          <li><code>GET /rl/difficulty/games</code> - Get available games</li>
        </ul>
      </div>
    </div>
  );
};

export default DifficultyOrderingDemo;
