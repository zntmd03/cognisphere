# -*- coding: utf-8 -*-
"""
Firestore에 저장된 Q-Learning 에이전트 확인 스크립트
테스트 후 데이터 확인용
"""
from firebase.initialize import firestore_db
import json


def check_user_agent(user_id: str):
    """특정 사용자의 Q-agent 확인"""
    if firestore_db is None:
        print("❌ Firestore가 초기화되지 않았습니다.")
        return
    
    try:
        doc_ref = (
            firestore_db.collection("rl_q_agents")
            .document(user_id)
            .collection("policies")
            .document("global_v1")
        )
        
        doc = doc_ref.get()
        
        if not doc.exists:
            print(f"⚠️  사용자 {user_id}의 Q-agent 데이터가 없습니다.")
            return
        
        data = doc.to_dict()
        
        print(f"\n{'='*60}")
        print(f"Q-Agent for user: {user_id}")
        print(f"{'='*60}")
        
        # 버전 확인
        version = data.get("version", "N/A")
        print(f"Version: {version}")
        
        # Config 확인
        config = data.get("config", {})
        print(f"\nConfig:")
        print(f"  - Alpha: {config.get('alpha')}")
        print(f"  - Gamma: {config.get('gamma')}")
        print(f"  - Epsilon: {config.get('epsilon')}")
        print(f"  - Num Actions: {config.get('num_actions')}")
        
        # Q-table 확인
        q_table = data.get("q_table", {})
        print(f"\nQ-Table:")
        print(f"  - States count: {len(q_table)}")
        
        # 샘플 상태 몇 개 출력
        if q_table:
            print(f"\n  Sample states (first 3):")
            for i, (state_key, q_values) in enumerate(list(q_table.items())[:3]):
                state = json.loads(state_key)
                max_q = max(q_values) if q_values else 0
                best_action = q_values.index(max_q) if q_values else -1
                print(f"    State {i+1}: {state}")
                print(f"      Max Q-value: {max_q:.3f}")
                print(f"      Best action: {best_action}")
                print(f"      Q-values length: {len(q_values)}")
        
        print(f"\n{'='*60}")
        
    except Exception as e:
        print(f"❌ 오류 발생: {e}")


def list_all_users():
    """모든 사용자 목록 확인"""
    if firestore_db is None:
        print("❌ Firestore가 초기화되지 않았습니다.")
        return
    
    try:
        users_ref = firestore_db.collection("rl_q_agents")
        users = users_ref.stream()
        
        user_list = []
        for user_doc in users:
            user_id = user_doc.id
            user_list.append(user_id)
            
            # 각 사용자의 정책 확인
            policies_ref = user_doc.reference.collection("policies")
            policies = list(policies_ref.stream())
            print(f"User: {user_id}, Policies: {len(policies)}")
        
        print(f"\n총 {len(user_list)}명의 사용자가 있습니다.")
        return user_list
        
    except Exception as e:
        print(f"❌ 오류 발생: {e}")
        return []


if __name__ == "__main__":
    import sys
    
    if len(sys.argv) > 1:
        # 특정 사용자 확인
        user_id = sys.argv[1]
        check_user_agent(user_id)
    else:
        # 모든 사용자 목록
        print("모든 사용자 목록:")
        users = list_all_users()
        
        if users:
            print(f"\n특정 사용자 확인하려면:")
            print(f"  python check_firestore_q_agent.py <user_id>")

