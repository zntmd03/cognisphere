import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import "../ExerciseSelection.css";
import "./MemoryGame.css";
import DarkModeToggle from "../DarkModeToggle";
import DifficultyOrderingService from "../../api/difficultyOrderingService";
import { useAuth } from "../../context/AuthContext";
import { getRLUserId } from "../../utils/rlUserIdResolver";

function OptionsForColor() {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { user } = useAuth();
    // Get RL User ID - 일관된 RL용 사용자 ID 사용
    const rlUserId = useMemo(() => {
        return getRLUserId(user, null);
    }, [user]);
    
    const [difficultyOrder, setDifficultyOrder] = useState(
        DifficultyOrderingService.getDefaultDifficultyOrder('color-match')
    );
    const [isLoadingDifficulties, setIsLoadingDifficulties] = useState(false);
    const [showLearningNotice, setShowLearningNotice] = useState(false);

    // Map backend levels (snake_case) -> i18n keys (camelCase used in exercise.common)
    const getLevelI18nKey = (level) => {
        if (!level) return "easy";
        const raw = String(level).replace(/^unknown:/, "").toLowerCase();
        if (raw === "very_easy") return "veryEasy";
        if (raw === "very_hard") return "veryHard";
        // expected: easy | medium | hard
        return raw;
    };
    
    // 디버깅: difficultyOrder 변경 감지
    useEffect(() => {
        console.log('🔄 OptionsForColor: difficultyOrder 변경됨:', 
            difficultyOrder?.length || 0, 'items');
        if (difficultyOrder && difficultyOrder.length > 0) {
            console.log('📊 OptionsForColor: difficultyOrder 내용:', 
                difficultyOrder.map(item => `${item.level} (${(item.confidence * 100).toFixed(1)}%)`));
        }
    }, [difficultyOrder]);
    
    // Load difficulty order with safe unmount handling
    useEffect(() => {
        console.log('🚀 OptionsForColor: Start loading the order of difficulty (rlUserId:', rlUserId, ')');
        const ac = new AbortController();
        let alive = true;

        const loadDifficultyOrder = async () => {
            try {
                console.log('⏳ OptionsForColor: Start API Calls...');
                setIsLoadingDifficulties(true);
                const order = await DifficultyOrderingService.getDifficultyButtonOrder(
                    rlUserId,
                    'color-match',
                    { signal: ac.signal, forceRefresh: true }
                );
                console.log('✅ OptionsForColor: Receive API Response, order:', order?.length || 0, 'items');
                if (alive && order && order.length > 0) {
                    console.log('📥 OptionsForColor: Setting Order:', order.map(item => item.level));
                    setDifficultyOrder([...order]);
                    setShowLearningNotice(DifficultyOrderingService.isColdStartButtonOrder(order));
                } else if (alive) {
                    console.log('⚠️ OptionsForColor: order is empty, keep default value');
                }
            } catch (e) {
                if (e?.code === 'ERR_CANCELED' || e?.name === 'CanceledError' || e?.name === 'AbortError') {
                    console.log('⚠️ OptionsForColor: Request Canceled (Normal)');
                } else {
                    console.error('❌ OptionsForColor: Failed to load difficulty order:', e);
                    if (alive) {
                        console.log('🔄 OptionsForColor: Fallback to default order');
                        setDifficultyOrder(DifficultyOrderingService.getDefaultDifficultyOrder('color-match'));
                        setShowLearningNotice(false);
                    }
                }
            } finally {
                if (alive) {
                    setIsLoadingDifficulties(false);
                    console.log('✅ OptionsForColor: Loading Completed');
                }
            }
        };

        loadDifficultyOrder();

        return () => {
            console.log('🧹 OptionsForColor: Cleanup Executed');
            alive = false;
            ac.abort(); // Cancel the request       
        };
    }, [rlUserId]); // Use rlUserId as dependency (일관된 RL용 사용자 ID)
    
    const handleDifficultySelect = (level) => {
        if (level === 'easy') {
            navigate("/easycolormatch");
        } else if (level === 'medium') {
            navigate("/mediumcolormatch");
        } else if (level === 'hard') {
            // ✅ Hard는 ColorMatch(=hard 전용 컴포넌트 역할)로 라우팅되므로
            //    ColorMatch가 바로 게임 시작하도록 initialDifficulty를 state로 전달
            navigate("/colormatch", { state: { initialDifficulty: "hard" } });
        }
    };

    return (
        <div className="exercise-container">
            <nav className="nav-bar">
                <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
                <div className="navbar-separator"></div>
                <DarkModeToggle />
                <button
                    className="logout-button"
                    onClick={() => navigate("/exerciseselection")}
                >
                    ← {t("exercise.common.back")}
                </button>
            </nav>

            <div className="inner-box">
                <div className="difficulty-selection" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px' }}>
                    <h3 className="game-title">{t("exercise.common.selectDifficulty")}</h3>
                    {isLoadingDifficulties ? (
                        <div style={{ marginTop: '40px', textAlign: 'center' }}>
                            <p>{t("exercise.common.loadingDifficultyOptions")}</p>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: '20px', flexWrap: 'nowrap' }}>
                            {difficultyOrder && Array.isArray(difficultyOrder) && difficultyOrder.length > 0 ? (
                                difficultyOrder.map((opt, index) => {
                                    const confidence = opt.confidence ?? 0.5;
                                    
                                    const explanation = DifficultyOrderingService.explainRecommendation(opt);
                                    const hintId = `hint-${opt.level}-${index}`;
                                    const levelKey = getLevelI18nKey(opt.level);
                                    
                                    return (
                                        <div key={opt.level} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                            <button
                                                className={`difficulty-button ${opt.level}`}
                                                onClick={() => handleDifficultySelect(opt.level)}
                                                aria-describedby={hintId}
                                                style={{
                                                    opacity: Math.max(0.6, confidence),
                                                    transform: `scale(${0.97 + confidence * 0.12})`,
                                                    transition: 'opacity 160ms ease, transform 160ms ease',
                                                    position: 'relative'
                                                }}
                                                title={explanation}
                                            >
                                                {t(`exercise.common.${levelKey}`)}
                                            </button>
                                            <div 
                                                id={hintId}
                                                role="tooltip"
                                                style={{ fontSize: '12px', marginTop: '5px', color: '#666', minHeight: '20px', textAlign: 'center' }}>
                                                {index === 0
                                                    ? t("exercise.common.mostRecommended")
                                                    : index === difficultyOrder.length - 1
                                                        ? t("exercise.common.leastRecommended")
                                                        : ''}
                                            </div>
                                        </div>
                                    );
                                })
                            ) : (
                                // Default buttons (RL system is not initialized yet or failed)
                                <>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                        <button
                                            className="difficulty-button easy"
                                            onClick={() => navigate("/easycolormatch")}
                                        >
                                            {t("exercise.common.easy")}
                                        </button>
                                        <div style={{ fontSize: '12px', marginTop: '5px', color: '#666', minHeight: '20px' }}>
                                            {t("exercise.common.mostRecommended")}
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                        <button
                                            className="difficulty-button medium"
                                            onClick={() => navigate("/mediumcolormatch")}
                                        >
                                            {t("exercise.common.medium")}
                                        </button>
                                        <div style={{ fontSize: '12px', marginTop: '5px', color: '#666', minHeight: '20px' }}></div>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                        <button
                                            className="difficulty-button hard"
                                            onClick={() => navigate("/colormatch", { state: { initialDifficulty: "hard" } })}
                                        >
                                            {t("exercise.common.hard")}
                                        </button>
                                        <div style={{ fontSize: '12px', marginTop: '5px', color: '#666', minHeight: '20px' }}>
                                            {t("exercise.common.leastRecommended")}
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                    {showLearningNotice && !isLoadingDifficulties && (
                        <div style={{
                            width: 'min(640px, 100%)',
                            margin: '12px auto 0',
                            padding: '10px 12px',
                            borderRadius: 10,
                            background: 'rgba(255, 255, 255, 0.7)',
                            fontSize: 20,
                            lineHeight: 1.4,
                            color: '#333',
                            textAlign: 'center',
                            alignSelf: 'center'
                        }}>
                            <strong>{t("exercise.common.learningInProgressTitle")}</strong>
                            <br />
                            {t("exercise.common.learningInProgressBody")}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default OptionsForColor;