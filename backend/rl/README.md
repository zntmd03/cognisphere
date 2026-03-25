# 🧠 RL (Reinforcement Learning) 게임 추천 시스템

강화학습을 통한 개인화된 게임 추천 시스템입니다. 사용자의 게임 플레이 패턴을 학습하여 최적의 게임을 추천합니다.

## 🎯 주요 기능

- **상태 벡터 기반 추천**: 사용자의 게임 플레이 패턴을 분석하여 상태 벡터 생성
- **콘텍스트 밴딧**: Thompson Sampling과 LinUCB 알고리즘을 사용한 게임 추천
- **실시간 피드백**: 게임 완료 시 즉시 보상 계산 및 모델 업데이트
- **세션 관리**: 게임 세션별 추천 히스토리 추적

## 📊 데이터 스키마

### Firestore 컬렉션

#### `sessions/{sessionId}`
```json
{
  "uid": "user_id",
  "startedAt": "2024-01-01T00:00:00Z",
  "endedAt": "2024-01-01T01:00:00Z",
  "timeOfDay": "morning",
  "gamesPlayedInSession": 5
}
```

#### `gameplays/{gameplayId}`
```json
{
  "uid": "user_id",
  "sessionId": "session_id",
  "gameType": "number_logic",
  "score": 85.5,
  "reactionTimeAvg": 1200.0,
  "completed": true,
  "durationSec": 45,
  "skipped": false,
  "terminatedEarly": false,
  "timestamp": "2024-01-01T00:30:00Z"
}
```

#### `rl_events/{eventId}`
```json
{
  "uid": "user_id",
  "sessionId": "session_id",
  "timestep": 3,
  "state": {
    "last_game_type": [1, 0],
    "game_score_recent": 0.2,
    "avg_reaction_time": 0.3,
    "games_played_in_session": 0.2,
    "estimated_fatigue": 0.1,
    "time_of_day": [0.0, 1.0],
    "time_on_task": 0.1,
    "completion_rate": 0.8,
    "consecutive_skips": 0.0
  },
  "action": {
    "recommendedGameType": "speed_listening",
    "policy": {
      "algorithm": "thompson_sampling",
      "confidence": 0.7,
      "exploration_rate": 0.3
    }
  },
  "reward": 1.5,
  "accepted": true,
  "nextState": {...},
  "timestamp": "2024-01-01T00:30:00Z"
}
```

## 🚀 API 사용법

### 1. 세션 시작
```bash
POST /api/rl/session/start
Content-Type: application/json

{
  "uid": "user_123"
}
```

**응답:**
```json
{
  "success": true,
  "sessionId": "session_456"
}
```

### 2. 게임 추천 요청
```bash
POST /api/rl/recommend
Content-Type: application/json

{
  "uid": "user_123",
  "sessionId": "session_456"
}
```

**응답:**
```json
{
  "success": true,
  "recommended": "number_logic",
  "eventId": "event_789",
  "confidence": 0.7
}
```

### 3. 게임 플레이 로그 저장
```bash
POST /api/rl/gameplay/log
Content-Type: application/json

{
  "uid": "user_123",
  "sessionId": "session_456",
  "gameType": "number_logic",
  "score": 85.5,
  "reactionTimeAvg": 1200.0,
  "completed": true,
  "durationSec": 45,
  "skipped": false,
  "terminatedEarly": false
}
```

### 4. 피드백 제출
```bash
POST /api/rl/feedback
Content-Type: application/json

{
  "eventId": "event_789",
  "accepted": true,
  "terminatedEarly": false,
  "currScore": 85.5,
  "prevScore": 80.0,
  "gameType": "number_logic"
}
```

### 5. 세션 종료
```bash
POST /api/rl/session/end
Content-Type: application/json

{
  "sessionId": "session_456"
}
```

## 🔧 프론트엔드 연동

### 게임 플레이 플로우

1. **세션 시작**
   ```javascript
   const sessionResponse = await fetch('/api/rl/session/start', {
     method: 'POST',
     headers: { 'Content-Type': 'application/json' },
     body: JSON.stringify({ uid: userId })
   });
   const { sessionId } = await sessionResponse.json();
   ```

2. **게임 추천 요청**
   ```javascript
   const recommendationResponse = await fetch('/api/rl/recommend', {
     method: 'POST',
     headers: { 'Content-Type': 'application/json' },
     body: JSON.stringify({ uid: userId, sessionId })
   });
   const { recommended, eventId } = await recommendationResponse.json();
   ```

3. **게임 플레이 (기존 API 사용)**
   ```javascript
   // 게임 시작
   const gameResponse = await fetch('/api/number-logic/new-problem', {
     method: 'POST',
     headers: { 'Content-Type': 'application/json' },
     body: JSON.stringify({ 
       difficulty: 'medium',
       uid: userId,
       sessionId: sessionId,
       eventId: eventId
     })
   });
   
   // 게임 완료
   const answerResponse = await fetch('/api/number-logic/check-answer', {
     method: 'POST',
     headers: { 'Content-Type': 'application/json' },
     body: JSON.stringify({
       answer: userAnswer,
       correct_answer: correctAnswer,
       uid: userId,
       sessionId: sessionId,
       eventId: eventId
     })
   });
   ```

4. **세션 종료**
   ```javascript
   await fetch('/api/rl/session/end', {
     method: 'POST',
     headers: { 'Content-Type': 'application/json' },
     body: JSON.stringify({ sessionId })
   });
   ```

## 🧪 테스트

```bash
python test_rl_system.py
```

## 📈 상태 벡터 설명

### 특징 (Features)

1. **last_game_type**: 마지막 플레이한 게임 타입 (one-hot 인코딩)
2. **game_score_recent**: 최근 3회 평균 점수 (z-score 정규화)
3. **avg_reaction_time**: 최근 3회 평균 반응시간 (MinMax 정규화)
4. **games_played_in_session**: 세션 내 게임 수 (0~1 정규화)
5. **estimated_fatigue**: 추정 피로도 (반응시간 + 완료율 기반)
6. **time_of_day**: 시간대 (sin/cos 2차원 임베딩)
7. **time_on_task**: 세션 내 평균 소요시간 (정규화)
8. **completion_rate**: 최근 5게임 완료 비율
9. **consecutive_skips**: 최근 연속 skip 수 (정규화)

## 🎯 보상 함수

- **+1.0**: 권고 게임을 플레이 시작
- **+1.0**: 조기 종료 없음
- **+0.5 × clipped(개선율, -0.2, +0.2)**: 점수 개선 보너스
- **-1.0**: 권고 거절/즉시 종료

## 🔄 알고리즘

### Phase 1: 콘텍스트 밴딧
- **Thompson Sampling**: 베타 분포 기반 탐험-활용 균형
- **LinUCB**: 선형 모델 기반 신뢰 구간 상한

### Phase 2: 심화 RL (향후)
- **DQN**: 딥 Q-네트워크
- **PPO**: Proximal Policy Optimization

## 📊 모니터링

### 통계 조회
```bash
GET /api/rl/statistics
```

### 서비스 상태 확인
```bash
GET /api/rl/health
```

## 🚨 주의사항

1. **Firestore 연결**: 실제 운영 시 Firestore 인증 설정 필요
2. **정규화 파라미터**: 운영 데이터 기반으로 업데이트 필요
3. **에러 처리**: RL 시스템 에러는 게임 플레이에 영향을 주지 않음
4. **데이터 보존**: 사용자 데이터는 개인정보 보호 정책에 따라 관리

## 🔮 향후 계획

- [ ] DQN/PPO 기반 심화 RL 모델
- [ ] A/B 테스트 프레임워크
- [ ] 실시간 대시보드
- [ ] 다중 게임 타입 지원 확장
- [ ] 사용자 그룹별 개인화
