# -*- coding: utf-8 -*-
"""
RL 엔드포인트 테스트 스크립트
백엔드 단독 점검용 (1단계 테스트)

사용법:
    python rl/scripts/test_rl_endpoints.py
"""
import requests
import json
from datetime import datetime

BASE_URL = "http://localhost:5000/api/rl/global"
TEST_USER_ID = "test_user_rl"


def test_meta():
    """1. /meta 엔드포인트 테스트"""
    print("\n" + "="*60)
    print("1. Testing /meta endpoint")
    print("="*60)
    
    try:
        response = requests.get(f"{BASE_URL}/meta")
        response.raise_for_status()
        data = response.json()
        
        print(f"✅ Success: {response.status_code}")
        print(f"   Games count: {len(data.get('games', []))}")
        print(f"   Games: {data.get('games', [])}")
        print(f"   Difficulties: {data.get('difficulties', [])}")
        print(f"   Actions count: {len(data.get('actions', []))}")
        
        # 몇 개 액션 매핑 확인
        actions = data.get('actions', [])
        if actions:
            print(f"\n   Sample action mappings:")
            for idx in [0, 1, 2, 3, 21, 22, 23]:  # 처음 3개, 마지막 3개
                if idx < len(actions):
                    action = actions[idx]
                    print(f"     Action {action['actionIndex']}: {action['gameType']} (difficulty {action['difficultyLevel']})")
        
        return True
    except Exception as e:
        print(f"❌ Error: {e}")
        return False


def test_next():
    """2. /next 엔드포인트 테스트"""
    print("\n" + "="*60)
    print("2. Testing /next endpoint")
    print("="*60)
    
    payload = {
        "userId": TEST_USER_ID,
        "context": {
            "globalRecentAccuracy": 0.8,
            "globalAvgReactionTimeMs": 1200,
            "fatigueScore": 0.3,
            "hourOfDay": datetime.now().hour,
            "lastGameType": None,
            "lastGameAccuracy": 0.8
        }
    }
    
    try:
        response = requests.post(
            f"{BASE_URL}/next",
            json=payload,
            headers={"Content-Type": "application/json"}
        )
        response.raise_for_status()
        data = response.json()
        
        print(f"✅ Success: {response.status_code}")
        print(f"   State: {json.dumps(data.get('state', {}), indent=2)}")
        print(f"   ActionIndex: {data.get('actionIndex')}")
        print(f"   GameType: {data.get('gameType')}")
        print(f"   DifficultyLevel: {data.get('difficultyLevel')}")
        
        return data
    except Exception as e:
        print(f"❌ Error: {e}")
        if hasattr(e, 'response'):
            print(f"   Response: {e.response.text}")
        return None


def test_update(prev_state, action_index, game_type, difficulty_level):
    """3. /update 엔드포인트 테스트"""
    print("\n" + "="*60)
    print("3. Testing /update endpoint")
    print("="*60)
    
    payload = {
        "userId": TEST_USER_ID,
        "prevState": prev_state,
        "actionIndex": action_index,
        "gameType": game_type,
        "difficultyLevel": difficulty_level,
        "episodeAccuracy": 0.85,
        "episodeAvgRtMs": 1000,
        "completed": True,
        "earlyExit": False,
        "nextContext": {
            "globalRecentAccuracy": 0.82,
            "globalAvgReactionTimeMs": 1100,
            "fatigueScore": 0.4,
            "hourOfDay": datetime.now().hour,
            "lastGameType": game_type,
            "lastGameAccuracy": 0.85
        }
    }
    
    try:
        response = requests.post(
            f"{BASE_URL}/update",
            json=payload,
            headers={"Content-Type": "application/json"}
        )
        response.raise_for_status()
        data = response.json()
        
        print(f"✅ Success: {response.status_code}")
        print(f"   Reward: {data.get('reward')}")
        print(f"   NextState: {json.dumps(data.get('nextState', {}), indent=2)}")
        
        return True
    except Exception as e:
        print(f"❌ Error: {e}")
        if hasattr(e, 'response'):
            print(f"   Response: {e.response.text}")
        return False


def test_full_cycle():
    """전체 사이클 테스트"""
    print("\n" + "="*60)
    print("FULL CYCLE TEST")
    print("="*60)
    
    # 1. Meta 확인
    if not test_meta():
        return False
    
    # 2. Next 호출
    next_result = test_next()
    if not next_result:
        return False
    
    # 3. Update 호출
    prev_state = next_result.get('state')
    action_index = next_result.get('actionIndex')
    game_type = next_result.get('gameType')
    difficulty_level = next_result.get('difficultyLevel')
    
    if not test_update(prev_state, action_index, game_type, difficulty_level):
        return False
    
    print("\n" + "="*60)
    print("✅ ALL TESTS PASSED!")
    print("="*60)
    print("\n다음 단계:")
    print("1. Firestore에서 rl_q_agents/test_user_rl 문서 확인")
    print("2. version 필드가 2인지 확인")
    print("3. q_table이 생성되었는지 확인")
    
    return True


if __name__ == "__main__":
    print("RL Endpoint Test Script")
    print("="*60)
    print(f"Base URL: {BASE_URL}")
    print(f"Test User ID: {TEST_USER_ID}")
    
    # 서버가 실행 중인지 확인
    try:
        response = requests.get(f"{BASE_URL}/meta", timeout=2)
        print("✅ Server is running")
    except Exception as e:
        print(f"❌ Server is not running. Please start the Flask server first.")
        print(f"   Error: {e}")
        exit(1)
    
    # 전체 사이클 테스트 실행
    test_full_cycle()

