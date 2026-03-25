# -*- coding: utf-8 -*-
"""
Firestore에서 기존 Q-Learning 에이전트 문서를 모두 삭제하는 스크립트
7개 게임 버전에서 8개 게임 버전으로 마이그레이션할 때 사용

주의: 이 스크립트는 모든 사용자의 Q-Learning 데이터를 삭제합니다.
실제 운영 환경에서 사용하기 전에 반드시 백업을 확인하세요.
"""
from firebase.initialize import firestore_db


def clear_all_q_agents():
    """
    rl_q_agents 컬렉션의 모든 문서를 삭제
    """
    if firestore_db is None:
        print("❌ Firestore가 초기화되지 않았습니다.")
        return
    
    try:
        # 모든 사용자 문서 가져오기
        users_ref = firestore_db.collection("rl_q_agents")
        users = users_ref.stream()
        
        deleted_count = 0
        for user_doc in users:
            user_id = user_doc.id
            print(f"🗑️  Deleting Q-agent for user: {user_id}")
            
            # 사용자의 policies 서브컬렉션 삭제
            policies_ref = user_doc.reference.collection("policies")
            policies = policies_ref.stream()
            
            for policy_doc in policies:
                policy_doc.reference.delete()
                print(f"   - Deleted policy: {policy_doc.id}")
            
            # 사용자 문서 삭제
            user_doc.reference.delete()
            deleted_count += 1
        
        print(f"✅ 총 {deleted_count}명의 사용자 Q-agent 데이터가 삭제되었습니다.")
        
    except Exception as e:
        print(f"❌ 오류 발생: {e}")


def clear_specific_user(user_id: str):
    """
    특정 사용자의 Q-Learning 에이전트만 삭제
    """
    if firestore_db is None:
        print("❌ Firestore가 초기화되지 않았습니다.")
        return
    
    try:
        user_ref = firestore_db.collection("rl_q_agents").document(user_id)
        user_doc = user_ref.get()
        
        if not user_doc.exists:
            print(f"⚠️  사용자 {user_id}의 Q-agent 데이터가 없습니다.")
            return
        
        # policies 서브컬렉션 삭제
        policies_ref = user_ref.collection("policies")
        policies = policies_ref.stream()
        
        for policy_doc in policies:
            policy_doc.reference.delete()
            print(f"   - Deleted policy: {policy_doc.id}")
        
        # 사용자 문서 삭제
        user_ref.delete()
        print(f"✅ 사용자 {user_id}의 Q-agent 데이터가 삭제되었습니다.")
        
    except Exception as e:
        print(f"❌ 오류 발생: {e}")


if __name__ == "__main__":
    import sys
    
    if len(sys.argv) > 1:
        # 특정 사용자만 삭제
        user_id = sys.argv[1]
        print(f"특정 사용자 삭제 모드: {user_id}")
        response = input("정말 삭제하시겠습니까? (yes/no): ")
        if response.lower() == "yes":
            clear_specific_user(user_id)
        else:
            print("취소되었습니다.")
    else:
        # 모든 사용자 삭제
        print("⚠️  경고: 모든 사용자의 Q-Learning 데이터를 삭제합니다.")
        response = input("정말 삭제하시겠습니까? (yes/no): ")
        if response.lower() == "yes":
            clear_all_q_agents()
        else:
            print("취소되었습니다.")

