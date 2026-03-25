import React, { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import "./WritingExercise.css";
import { useNavigate } from "react-router-dom";
import DarkModeToggle from "../DarkModeToggle";
import { getRandomizedMedia } from "../../api/database";
import { useAuth } from "../../context/AuthContext";
import RequiredGalleryImages from "../RequiredGalleryImages.js"; 
import { logJournalEntry } from "../../api/database";
import axios from "../../api/axiosInstance";

function WritingExercise() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const { t } = useTranslation();
  const charLimit = 200; // Changed from 400 to 200
  const [text, setText] = useState("");
  const [completed, setCompleted] = useState(false);
  const [ready, setReady] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const [media, setMedia] = useState(null);
  const [loadingMedia, setLoadingMedia] = useState(false);
  
  // Voice recognition related states
  const [isListening, setIsListening] = useState(false);
  const [recognition, setRecognition] = useState(null);
  const [interimTranscript, setInterimTranscript] = useState('');

  // Grammar check related states
  const [grammarErrors, setGrammarErrors] = useState([]);
  const [grammarScore, setGrammarScore] = useState(null);
  const [grammarCheckCompleted, setGrammarCheckCompleted] = useState(false);
  const [showGrammarResults, setShowGrammarResults] = useState(false);

  const fetchRandomMedia = async () => {              
    setLoadingMedia(true);                          
    try {                                           
      const res = await getRandomizedMedia();        
      if (res.status === 200 && res.data.media?.length) {
        setMedia(res.data.media[0]);
      }
    } catch (err) {
      console.error("Fetch error:", err);            
    } finally {
      setLoadingMedia(false);                      
    }
  };

  const handleChange = (e) => {
    setText(e.target.value);
  };

  // basic spam check 
  const isSpam = (text) => {
    const words = text.split(/\s+/);
    const uniqueWords = new Set(words);

    const repeatedChars = /(.)\1{5,}/;
    if (repeatedChars.test(text)) return true;

    if (uniqueWords.size / words.length < 0.3) return true;

    const specialChars = text.replace(/[a-zA-Z0-9\s]/g, "");
    if (specialChars.length / text.length > 0.4) return true;

    const gibberishPatterns = ["asdf", "qwer", "zxcv", "1234", "7777", "0000"];
    for (let pattern of gibberishPatterns) {
      if (text.toLowerCase().includes(pattern)) return true;
    }

    return false;
  };

  // handle Submission
  const handleSubmit = async () => {
    console.log('handleSubmit called');
    console.log('Text length:', text.trim().length);
    console.log('Char limit:', charLimit);
    console.log('Text content:', text);
    
    if (text.trim().length < charLimit) {
      console.log('Text too short, returning');
      return;
    }
  
    if (isSpam(text)) {
      console.log('Spam detected');
      alert(t("exercise.writingExercise.spamWarning"));
      return;
    }

    // 먼저 문법 검사 실행하고 결과 표시
    console.log('Starting grammar check immediately...');
    try {
      await runBackgroundGrammarCheck();
      setCompleted(true);
    } catch (error) {
      console.error("Grammar check failed:", error);
      alert(t("exercise.writingExercise.grammarCheckFailed"));
    }
  };

  const runBackgroundGrammarCheck = async () => {
    console.log('🔍 runBackgroundGrammarCheck started');
    try {
      const { data: result } = await axios.post("/grammar/check", {
        text,
        language: "en-US",
      });
      
      console.log('Background grammar check completed:', result);
      
      if (result.success) {
        if (result.has_errors && result.errors && result.errors.length > 0) {
          const errors = result.errors || [];
          console.log('Found errors:', errors);
          
          // Enhanced error transformation with better validation
          const normalizedErrors = errors.map(error => {
            const offset = Number(error.offset) || 0;
            const length = Number(error.length) || 0;
            
            const validOffset = Math.max(0, Math.min(offset, text.length));
            const validLength = Math.max(1, Math.min(length, text.length - validOffset));
            
            const errorText = text.substring(validOffset, validOffset + validLength);
            const isValidWordBoundary = _isValidWordBoundary(text, validOffset, validLength);
            
            return {
              offset: validOffset,
              length: validLength,
              message: error.message || "Issue detected",
              short_message: error.short_message || error.message,
              error_type: error.error_type || "minor",
              category: error.category || "Grammar",
              suggestion: error.suggestion || "",
              explanation: error.explanation || "",
              replacements: error.suggestion ? [{ value: error.suggestion }] : [],
              is_valid: isValidWordBoundary,
              original_text: errorText
            };
          }).filter(error => error.is_valid);
          
          console.log('Normalized errors:', normalizedErrors);
          setGrammarErrors(normalizedErrors);
          
          // 점수 설정
          if (result.summary && result.summary.total_score !== undefined) {
            console.log('Setting score from backend:', result.summary.total_score);
            setGrammarScore(result.summary.total_score);
          } else {
            const majorErrors = normalizedErrors.filter(e => e.error_type === 'major').length;
            const minorErrors = normalizedErrors.filter(e => e.error_type === 'minor').length;
            const calculatedScore = Math.max(0, 100 - (majorErrors * 3) - (minorErrors * 1));
            console.log('Setting calculated score:', calculatedScore);
            setGrammarScore(calculatedScore);
          }
        } else {
          console.log('No errors found, setting score to 100');
          setGrammarErrors([]);
          setGrammarScore(100);
        }
      } else {
        console.log('API not successful, setting default values');
        setGrammarErrors([]);
        setGrammarScore(100);
      }
      
      console.log('Setting grammarCheckCompleted to true');
      setGrammarCheckCompleted(true);
      

      console.log('Setting showGrammarResults to true');
      setShowGrammarResults(true);
      
      console.log('Final state - grammarErrors:', grammarErrors);
      console.log('Final state - grammarScore:', grammarScore);
      console.log('Final state - showGrammarResults:', true);
      
    } catch (error) {
      console.error('Background grammar check error:', error);

      setGrammarErrors([]);
      setGrammarScore(100);
      setGrammarCheckCompleted(true);
      setShowGrammarResults(true);
    }
  };

  useEffect(() => {
    if (!token) { setTimeout(() => navigate("/"), 100); return; }

    if (countdown === null) return;
    if (countdown > 0) {
      const t = setTimeout(() => setCountdown(c => c - 1), 1000);
      return () => clearTimeout(t);
    }
    setCountdown(null);
    setReady(true);
    fetchRandomMedia();                        
  }, [countdown, navigate, token]);

  // Voice recognition initialization
  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognitionInstance = new SpeechRecognition();
      
      recognitionInstance.continuous = true;
      recognitionInstance.interimResults = true;
      recognitionInstance.lang = 'en-US'; // Set to English
      
      recognitionInstance.onstart = () => {
        setIsListening(true);
        setInterimTranscript('');
      };
      
      recognitionInstance.onresult = (event) => {
        let finalTranscript = '';
        let currentInterim = '';
        
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript;
          } else {
            currentInterim += transcript;
          }
        }
        
        // Add final result to text
        if (finalTranscript) {
          setText(prev => prev + (prev ? ' ' : '') + finalTranscript);
          setInterimTranscript('');
        }
        
        // Show interim result
        setInterimTranscript(currentInterim);
      };
      
      recognitionInstance.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        setInterimTranscript('');
        
        if (event.error === 'not-allowed') {
          alert(t("exercise.writingExercise.micPermissionRequired"));
        } else if (event.error === 'no-speech') {
          alert(t("exercise.writingExercise.noSpeechDetected"));
        } else if (event.error === 'audio-capture') {
          alert(t("exercise.writingExercise.audioCaptureFailed"));
        } else if (event.error === 'network') {
          alert(t("exercise.writingExercise.networkError"));
        }
      };
      
      recognitionInstance.onend = () => {
        setIsListening(false);
        setInterimTranscript('');
      };
      
      setRecognition(recognitionInstance);
    }
  }, [t]);

  // Start/stop voice recognition
  const toggleListening = () => {
    if (!recognition) {
      alert(t("exercise.writingExercise.speechNotSupported"));
      return;
    }
    
    if (isListening) {
      recognition.stop();
    } else {
      recognition.start();
    }
  };

  // Helper function to validate word boundaries (prevents partial word highlighting)
  const _isValidWordBoundary = (text, offset, length) => {
    if (offset < 0 || length <= 0 || offset + length > text.length) {
      return false;
    }
    
    // Check if the error starts and ends at word boundaries
    const beforeChar = offset > 0 ? text[offset - 1] : ' ';
    const afterChar = offset + length < text.length ? text[offset + length] : ' ';
    
    // Word boundary characters (space, punctuation, etc.)
    const wordBoundaryChars = /[\s.,!?;:()[\]{}"'`~@#$%^&*+=|\\/<>]/;
    
    // Error should start and end at word boundaries
    const startsAtBoundary = wordBoundaryChars.test(beforeChar) || offset === 0;
    const endsAtBoundary = wordBoundaryChars.test(afterChar) || offset + length === text.length;
    
    return startsAtBoundary && endsAtBoundary;
  };

  if (completed) {
    console.log('🎯 Render condition check:');
    console.log('  - completed:', completed);
    console.log('  - showGrammarResults:', showGrammarResults);
    console.log('  - grammarScore:', grammarScore);
    console.log('  - grammarCheckCompleted:', grammarCheckCompleted);
    
    if (showGrammarResults) {
      console.log('📊 Rendering Grammar Results Screen');
      return (
        <div className="addpage-container">
          <nav className="nav-bar">
            <div className="title">CogniSphere</div>
            <div className="navbar-separator"></div>
            <DarkModeToggle />
            <button className="logout-button" onClick={() => navigate("/exerciseselection")}>
              ← {t("exercise.common.back")}
            </button>
          </nav>

          <div className="inner-box">
            <div style={{
              textAlign: 'center',
              marginBottom: '30px'
            }}>
              <h2 style={{
                margin: '0 0 10px 0',
                color: '#495057',
                fontSize: '28px'
              }}>
                📊 Grammar Analysis Results
              </h2>
              <p style={{
                margin: '0',
                color: '#6c757d',
                fontSize: '16px'
              }}>
                Your writing has been analyzed for grammar and language usage
              </p>
            </div>

            {/* Grammar Score Display */}
            {grammarScore !== null && (
              <div style={{
                margin: '20px 0',
                padding: '20px',
                background: grammarScore >= 80 ? '#e8f5e8' : grammarScore >= 60 ? '#fff3cd' : '#f8d7da',
                border: `2px solid ${grammarScore >= 80 ? '#28a745' : grammarScore >= 60 ? '#ffc107' : '#dc3545'}`,
                borderRadius: '12px'
              }}>
                <div style={{
                  textAlign: 'center',
                  marginBottom: '20px'
                }}>
                  <div style={{
                    fontSize: '32px',
                    fontWeight: 'bold',
                    color: grammarScore >= 80 ? '#155724' : grammarScore >= 60 ? '#856404' : '#721c24'
                  }}>
                    Final Score: {grammarScore}/100
                  </div>
                  
                  {grammarScore >= 90 && <p style={{color: '#155724', margin: '10px 0', fontSize: '18px'}}>🎉 Excellent writing!</p>}
                  {grammarScore >= 80 && grammarScore < 90 && <p style={{color: '#155724', margin: '10px 0', fontSize: '18px'}}>👍 Good job!</p>}
                  {grammarScore >= 60 && grammarScore < 80 && <p style={{color: '#856404', margin: '10px 0', fontSize: '18px'}}>👌 Keep practicing!</p>}
                  {grammarScore < 60 && <p style={{color: '#721c24', margin: '10px 0', fontSize: '18px'}}>💪 Room for improvement!</p>}
                </div>

                {/* Score Breakdown */}
                {(() => {
                  const majorErrors = grammarErrors.filter(e => e.error_type === 'major').length;
                  const minorErrors = grammarErrors.filter(e => e.error_type === 'minor').length;
                  
                  if (majorErrors > 0 || minorErrors > 0) {
                    return (
                      <div style={{
                        margin: '0 0 20px 0',
                        padding: '15px',
                        background: 'rgba(255, 255, 255, 0.9)',
                        borderRadius: '8px',
                        border: '1px solid #ddd'
                      }}>
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-around',
                          alignItems: 'center',
                          marginBottom: '15px',
                          flexWrap: 'wrap',
                          gap: '15px'
                        }}>
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px'
                          }}>
                            <span style={{
                              background: '#dc3545',
                              color: 'white',
                              padding: '6px 12px',
                              borderRadius: '16px',
                              fontSize: '14px',
                              fontWeight: 'bold'
                            }}>
                              🚨 MAJOR
                            </span>
                            <span style={{
                              color: '#dc3545',
                              fontWeight: 'bold',
                              fontSize: '16px'
                            }}>
                              {majorErrors} error{majorErrors !== 1 ? 's' : ''} (-{majorErrors * 3} points)
                            </span>
                          </div>
                          
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px'
                          }}>
                            <span style={{
                              background: '#fd7e14',
                              color: 'white',
                              padding: '6px 12px',
                              borderRadius: '16px',
                              fontSize: '14px',
                              fontWeight: 'bold'
                            }}>
                              ⚠️ MINOR
                            </span>
                            <span style={{
                              color: '#fd7e14',
                              fontWeight: 'bold',
                              fontSize: '16px'
                            }}>
                              {minorErrors} error{minorErrors !== 1 ? 's' : ''} (-{minorErrors * 1} points)
                            </span>
                          </div>
                        </div>
                        
                        {/* Score Bar */}
                        <div style={{
                          width: '100%',
                          height: '16px',
                          background: '#e9ecef',
                          borderRadius: '8px',
                          overflow: 'hidden',
                          position: 'relative'
                        }}>
                          <div style={{
                            width: `${grammarScore}%`,
                            height: '100%',
                            background: grammarScore >= 80 ? '#28a745' : grammarScore >= 60 ? '#ffc107' : '#dc3545',
                            transition: 'width 1s ease',
                            borderRadius: '8px'
                          }} />
                          
                          <div style={{
                            position: 'absolute',
                            top: '0',
                            left: '0',
                            right: '0',
                            bottom: '0',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '0 12px',
                            fontSize: '12px',
                            color: '#495057',
                            fontWeight: 'bold'
                          }}>
                            <span>0</span>
                            <span>50</span>
                            <span>100</span>
                          </div>
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* Grammar Issues Summary */}
                {grammarErrors.length > 0 ? (
                  <div style={{
                    background: 'rgba(255, 255, 255, 0.8)',
                    padding: '15px',
                    borderRadius: '8px',
                    marginTop: '15px',
                    maxHeight: '400px',
                    overflowY: 'auto'
                  }}>
                    <p style={{margin: '0 0 15px 0', fontWeight: 'bold', color: '#495057', fontSize: '16px'}}>
                      🔍 Grammar Issues Found: {grammarErrors.length}
                    </p>
                    
                    {/* Text with highlighted errors */}
                    <div style={{
                      margin: '15px 0',
                      padding: '15px',
                      background: '#fff',
                      border: '1px solid #ddd',
                      borderRadius: '5px',
                      fontSize: '16px',
                      lineHeight: '1.6',
                      color: '#000'
                    }}>
                      <p style={{margin: '0 0 10px 0', fontWeight: 'bold', color: '#000'}}>Text with highlighted errors:</p>
                      {(() => {
                        if (!grammarErrors.length) return <div style={{color: '#000'}}>{text}</div>;

                        const parts = [];
                        let cursor = 0;
                        const sorted = [...grammarErrors].sort((a, b) => a.offset - b.offset);
                        
                        sorted.forEach((err, idx) => {
                          const start = Math.max(0, err.offset);
                          const end = Math.min(text.length, err.offset + err.length);

                          if (cursor < start) {
                            parts.push(<span key={`t-${idx}-before`} style={{color: '#000'}}>{text.slice(cursor, start)}</span>);
                          }

                          // Enhanced error highlighting with validation status
                          parts.push(
                            <span
                              key={`t-${idx}-err`}
                              style={{
                                backgroundColor: err.error_type === 'major' ? '#ffebee' : '#fff3cd',
                                color: err.error_type === 'major' ? '#c62828' : '#856404',
                                textDecoration: 'underline',
                                fontWeight: 'bold',
                                border: `2px solid ${err.error_type === 'major' ? '#dc3545' : '#fd7e14'}`,
                                borderRadius: '3px',
                                padding: '1px 2px'
                              }}
                              title={`${err.error_type === 'major' ? 'Major' : 'Minor'} Error: ${err.message}\nCategory: ${err.category}\nValidated: ${err.is_valid ? 'Yes' : 'No'}`}
                            >
                              {text.slice(start, end)}
                            </span>
                          );
                  
                          cursor = end;
                        });
                  
                        if (cursor < text.length) {
                          parts.push(<span key="t-last" style={{color: '#000'}}>{text.slice(cursor)}</span>);
                        }
                  
                        return <div>{parts}</div>;
                      })()}
                    </div>
                    
                    <div style={{fontSize: '14px', color: '#666'}}>
                      {grammarErrors.map((error, index) => (
                        <div key={index} style={{
                          margin: '8px 0',
                          padding: '8px',
                          background: '#f8f9fa',
                          borderRadius: '6px',
                          border: `1px solid ${error.error_type === 'major' ? '#dc3545' : '#fd7e14'}`
                        }}>
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '5px'
                          }}>
                            <strong style={{
                              color: error.error_type === 'major' ? '#dc3545' : '#fd7e14'
                            }}>
                              {error.error_type === 'major' ? '🚨' : '⚠️'} {error.message}
                            </strong>
                            <span style={{
                              background: error.error_type === 'major' ? '#dc3545' : '#fd7e14',
                              color: 'white',
                              padding: '2px 8px',
                              borderRadius: '12px',
                              fontSize: '11px',
                              fontWeight: 'bold'
                            }}>
                              {error.error_type === 'major' ? 'MAJOR' : 'MINOR'}
                            </span>
                          </div>
                          {error.suggestion && (
                            <div style={{fontSize: '13px', color: '#155724'}}>
                              💡 Suggestion: <strong>{error.suggestion}</strong>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div style={{
                    textAlign: 'center',
                    padding: '20px',
                    background: '#e8f5e8',
                    borderRadius: '8px',
                    border: '2px solid #28a745'
                  }}>
                    <div style={{fontSize: '48px', marginBottom: '15px'}}>🎉</div>
                    <p style={{margin: '0', color: '#155724', fontWeight: 'bold', fontSize: '18px'}}>
                      Perfect! No grammar issues found!
                    </p>
                    <p style={{margin: '10px 0 0 0', color: '#155724', fontSize: '14px'}}>
                      Your writing looks great from a grammar perspective.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Continue Button */}
            <div style={{
              textAlign: 'center',
              marginTop: '30px'
            }}>
              <button
                onClick={async () => {
                  try {
                    console.log('Saving to backend...');
                    await logJournalEntry({
                      entry: text,
                      timestamp: new Date().toISOString(),
                      destination_path: media?.destination_path || null
                    });
                    console.log('Backend call successful');
                    
                    setShowGrammarResults(false);
                  } catch (err) {
                    console.error("Error saving journal entry:", err);
                    alert(t("exercise.writingExercise.saveFailed"));
                  }
                }}
                style={{
                  background: '#28a745',
                  color: 'white',
                  border: 'none',
                  padding: '15px 30px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '16px',
                  fontWeight: 'bold'
                }}
              >
                Save & Continue
              </button>
            </div>
          </div>
        </div>
      );
    }

    console.log('✅ Rendering Completion Screen');
    return (
      <div className="addpage-container">
        <nav className="nav-bar">
          <div className="title">CogniSphere</div>
          <div className="navbar-separator"></div>
          <DarkModeToggle />
          <button className="logout-button" onClick={() => navigate("/exerciseselection")}>
            ← {t("exercise.common.back")}
          </button>
        </nav>

        <div className="inner-box">
          <p className="epic-text">{t("exercise.writingExercise.thankYouForSharing")}</p>
          <p className="epic-text">{t("exercise.writingExercise.savedToJournal")}</p>
          
          <p className="epic-text">{t("exercise.writingExercise.hopeConnected")}</p>

          <div className="completion-button">
            <button
              onClick={() => navigate("/journal")}
              className="epic-button"
            >
              {t("exercise.writingExercise.viewMyJournal")}
            </button>
            <button
              onClick={() => navigate("/exerciseselection")}
              className="epic-button"
            >
              {t("exercise.writingExercise.moreExercises")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
  <RequiredGalleryImages min={10}>
    <div className="writing-exercise-page" style={{
      height: 'auto',
      minHeight: '100vh',
      overflow: 'visible',
      position: 'relative'
    }}>
      <nav className="nav-bar">
        <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
        <div className="navbar-separator"></div>
        <DarkModeToggle />
        <button className="logout-button" onClick={() => navigate("/exerciseselection")}>
          ← {t("exercise.common.back")}
        </button>
      </nav>

      {countdown !== null ? (
        <div className="countdown-screen">
          <h1>{countdown}</h1>
        </div>
      ) : !ready ? (
        <div className="inner-box">
          <p className="instructions-title">{t("exercise.instructions")}</p>
          <p className="writing-instructions-text">
            {t("exercise.writingExercise.instruction")}
          </p>
          <button className="start-button" onClick={() => setCountdown(3)}>
            {t("exercise.ready")}
          </button>
        </div>
      ) : (
        <div className="writing-exercise-container" style={{
          height: 'auto',
          minHeight: 'auto',
          overflow: 'visible',
          position: 'relative'
        }}>
          <div className="media-container">
            {loadingMedia ? (
              <p>{t("exercise.writingExercise.loadingMedia")}</p>
            ) : media ? (
              <>
                <img
                  src={media.signed_url}
                  alt={t("exercise.writingExercise.memoryPromptAlt")}
                  className="media-image"
                />
                <button
                  className="randomize-button"
                  onClick={() => fetchRandomMedia()}
                  disabled={loadingMedia}
                >
                  ⟳ {t("exercise.writingExercise.randomizeImage")}
                </button>
              </>
            ) : (
              <p className="no-media-text">{t("exercise.writingExercise.noMediaAvailable")}</p>
            )}
          </div>
          
          {/* Voice input section */}
          <div className="voice-input-section" style={{
            marginBottom: '20px',
            padding: '20px',
            background: 'rgba(0, 123, 255, 0.05)',
            border: '2px solid rgba(0, 123, 255, 0.1)',
            borderRadius: '12px',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
            height: 'auto',
            minHeight: 'auto',
            maxHeight: 'none',
            overflow: 'visible',
            position: 'relative',
            zIndex: 1000
          }}>
            <div className="voice-controls">
              <button
                className={`voice-button ${isListening ? 'listening' : ''}`}
                onClick={toggleListening}
                disabled={!recognition}
                style={{
                  background: '#fff',
                  color: '#666',
                  border: '1px solid #ddd',
                  borderRadius: '8px',
                  padding: '10px 20px',
                  fontSize: '16px',
                  cursor: 'pointer',
                  transition: 'all 0.3s ease'
                }}
              >
                {isListening ? '🔴 Stop Recording' : '🎤 Start Voice Input'}
              </button>
              
              {!recognition && (
                <div className="browser-warning">
                  ⚠️ Speech recognition is not supported in this browser.
                </div>
              )}
            </div>
            
            {isListening && (
              <div className="listening-indicator">
                🎧 Listening... Speak now! (Your speech will be automatically converted to text)
              </div>
            )}
            
                         {interimTranscript && (
               <div className="interim-transcript" style={{color: '#fff'}}>
                 <strong>Interim:</strong> {interimTranscript}
               </div>
             )}
            
            <div className="voice-instructions">
              <small style={{color: '#fff'}}>
                Use voice input to write faster! Click the microphone button and start speaking.
                Your speech will be automatically converted to text and added to your writing.
              </small>
            </div>
            
            {/* Writing section moved back inside voice input section */}
            <div className="writing-section" style={{
              background: '#fff',
              padding: '20px',
              marginTop: '20px',
              borderRadius: '8px',
              height: 'auto',
              minHeight: 'auto',
              maxHeight: 'none',
              overflow: 'visible',
              position: 'relative',
              zIndex: 1001
            }}>
              <textarea
                value={text}
                onChange={handleChange}
                placeholder="Start writing here or use voice input above..."
                rows="10"
                style={{margin: '10px 0', width: '100%', padding: '10px'}}
              ></textarea>

              <div className="char-count" style={{margin: '10px 0', fontSize: '16px', color: '#666'}}>
                {text.trim().length} / {charLimit} characters
              </div>
            </div>

             {/* Grammar check results */}
             {grammarScore !== null && (
               <div className="grammar-results" style={{
                 marginTop: '20px',
                 padding: '15px',
                 background: grammarScore >= 80 ? '#e8f5e8' : grammarScore >= 60 ? '#fff3cd' : '#f8d7da',
                 border: `2px solid ${grammarScore >= 80 ? '#28a745' : grammarScore >= 60 ? '#ffc107' : '#dc3545'}`,
                 borderRadius: '8px'
               }}>
                
                <h4 style={{margin: '0 0 10px 0', color: grammarScore >= 80 ? '#155724' : grammarScore >= 60 ? '#856404' : '#721c24'}}>
                  📊 Grammar Score: {grammarScore}/100
                </h4>
                
                {/* Enhanced scoring breakdown with better categorization */}
                {(() => {
                  const majorErrors = grammarErrors.filter(e => e.error_type === 'major').length;
                  const minorErrors = grammarErrors.filter(e => e.error_type === 'minor').length;
                  
                  if (majorErrors > 0 || minorErrors > 0) {
                    return (
                      <div style={{
                        margin: '0 0 15px 0',
                        padding: '15px',
                        background: 'rgba(255, 255, 255, 0.9)',
                        borderRadius: '8px',
                        border: '1px solid #ddd',
                        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                      }}>
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '12px',
                          flexWrap: 'wrap',
                          gap: '10px'
                        }}>
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px'
                          }}>
                            <span style={{
                              background: '#dc3545',
                              color: 'white',
                              padding: '4px 8px',
                              borderRadius: '12px',
                              fontSize: '12px',
                              fontWeight: 'bold'
                            }}>
                              🚨 MAJOR
                            </span>
                            <span style={{
                              color: '#dc3545',
                              fontWeight: 'bold',
                              fontSize: '14px'
                            }}>
                              {majorErrors} error{majorErrors !== 1 ? 's' : ''} (-{majorErrors * 3} points)
                            </span>
                          </div>
                          
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px'
                          }}>
                            <span style={{
                              background: '#fd7e14',
                              color: 'white',
                              padding: '4px 8px',
                              borderRadius: '12px',
                              fontSize: '12px',
                              fontWeight: 'bold'
                            }}>
                              ⚠️ MINOR
                            </span>
                            <span style={{
                              color: '#fd7e14',
                              fontWeight: 'bold',
                              fontSize: '14px'
                            }}>
                              {minorErrors} error{minorErrors !== 1 ? 's' : ''} (-{minorErrors * 1} points)
                            </span>
                          </div>
                        </div>
                        
                        {/* Enhanced score breakdown bar */}
                        <div style={{
                          width: '100%',
                          height: '12px',
                          background: '#e9ecef',
                          borderRadius: '6px',
                          overflow: 'hidden',
                          position: 'relative'
                        }}>
                          <div style={{
                            width: `${grammarScore}%`,
                            height: '100%',
                            background: grammarScore >= 80 ? '#28a745' : grammarScore >= 60 ? '#ffc107' : '#dc3545',
                            transition: 'width 0.8s ease',
                            borderRadius: '6px'
                          }} />
                          
                          {/* Score labels on the bar */}
                          <div style={{
                            position: 'absolute',
                            top: '0',
                            left: '0',
                            right: '0',
                            bottom: '0',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '0 8px',
                            fontSize: '10px',
                            color: '#495057',
                            fontWeight: 'bold'
                          }}>
                            <span>0</span>
                            <span>50</span>
                            <span>100</span>
                          </div>
                        </div>
                        
                        {/* Score interpretation */}
                        <div style={{
                          marginTop: '10px',
                          textAlign: 'center',
                          fontSize: '12px',
                          color: '#6c757d'
                        }}>
                          {grammarScore >= 90 ? '🎉 Excellent!' : 
                           grammarScore >= 80 ? '👍 Good!' : 
                           grammarScore >= 70 ? '👌 Fair' : 
                           grammarScore >= 50 ? '⚠️ Needs Improvement' : '🚨 Poor'}
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}
                
                {grammarErrors.length > 0 ? (
                  <div>
                    <p style={{margin: '0 0 15px 0', fontWeight: 'bold', color: '#dc3545'}}>
                      🔍 Found {grammarErrors.length} grammar issue(s):
                    </p>
                    
                    {/* Text with highlighted errors - Enhanced with word boundary validation */}
                    <div className="highlighted-text" style={{
                      margin: '15px 0',
                      padding: '15px',
                      background: '#fff',
                      border: '1px solid #ddd',
                      borderRadius: '5px',
                      fontSize: '16px',
                      lineHeight: '1.6',
                      color: '#000' // 기본 텍스트를 검은색으로 변경
                    }}>
                      <p style={{margin: '0 0 10px 0', fontWeight: 'bold', color: '#000'}}>Text with highlighted errors:</p>
                      {(() => {
                        if (!grammarErrors.length) return <div style={{color: '#000'}}>{text}</div>;

                        const parts = [];
                        let cursor = 0;
                        const sorted = [...grammarErrors].sort((a, b) => a.offset - b.offset);
                        
                        sorted.forEach((err, idx) => {
                          const start = Math.max(0, err.offset);
                          const end = Math.min(text.length, err.offset + err.length);

                          if (cursor < start) {
                            parts.push(<span key={`t-${idx}-before`} style={{color: '#000'}}>{text.slice(cursor, start)}</span>);
                          }

                          // Enhanced error highlighting with validation status
                          parts.push(
                            <span
                              key={`t-${idx}-err`}
                              style={{
                                backgroundColor: err.error_type === 'major' ? '#ffebee' : '#fff3cd',
                                color: err.error_type === 'major' ? '#c62828' : '#856404',
                                textDecoration: 'underline',
                                fontWeight: 'bold',
                                border: `2px solid ${err.error_type === 'major' ? '#dc3545' : '#fd7e14'}`,
                                borderRadius: '3px',
                                padding: '1px 2px'
                              }}
                              title={`${err.error_type === 'major' ? 'Major' : 'Minor'} Error: ${err.message}\nCategory: ${err.category}\nValidated: ${err.is_valid ? 'Yes' : 'No'}`}
                            >
                              {text.slice(start, end)}
                            </span>
                          );
                  
                          cursor = end;
                        });
                  
                        if (cursor < text.length) {
                          parts.push(<span key="t-last" style={{color: '#000'}}>{text.slice(cursor)}</span>);
                        }
                  
                        return <div>{parts}</div>;
                      })()}
                    </div>
                        
                    {/* Detailed error list - Enhanced with validation status */}
                    <div className="grammar-errors" style={{
                      maxHeight: '400px',
                      overflowY: 'auto'
                    }}>
                      {grammarErrors.map((error, index) => (
                        <div key={index} className="grammar-error" style={{
                          margin: '10px 0',
                          padding: '15px',
                          background: '#fff',
                          border: `2px solid ${error.error_type === 'major' ? '#dc3545' : '#fd7e14'}`,
                          borderRadius: '8px',
                          boxShadow: `0 2px 4px ${error.error_type === 'major' ? 'rgba(220, 53, 69, 0.2)' : 'rgba(253, 126, 20, 0.2)'}`
                        }}>
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '8px'
                          }}>
                            <div style={{
                              fontWeight: 'bold', 
                              color: error.error_type === 'major' ? '#dc3545' : '#fd7e14', 
                              fontSize: '16px'
                            }}>
                              {error.error_type === 'major' ? '🚨' : '⚠️'} {error.message}
                            </div>
                            <div style={{
                              display: 'flex',
                              gap: '8px',
                              alignItems: 'center'
                            }}>
                              {/* Validation status indicator */}
                              <span style={{
                                background: error.is_valid ? '#28a745' : '#dc3545',
                                color: 'white',
                                padding: '2px 6px',
                                borderRadius: '8px',
                                fontSize: '10px',
                                fontWeight: 'bold'
                              }}>
                                {error.is_valid ? '✓ Valid' : '✗ Invalid'}
                              </span>
                              <span style={{
                                background: error.error_type === 'major' ? '#dc3545' : '#fd7e14',
                                color: 'white',
                                padding: '2px 8px',
                                borderRadius: '12px',
                                fontSize: '12px',
                                fontWeight: 'bold'
                              }}>
                                {error.error_type === 'major' ? 'MAJOR' : 'MINOR'}
                              </span>
                            </div>
                          </div>
                          
                          {error.category && (
                            <div style={{marginBottom: '8px', fontSize: '14px', color: '#666'}}>
                              📂 Category: <strong>{error.category}</strong>
                              {error.error_type === 'major' && (
                                <span style={{
                                  background: '#dc3545',
                                  color: 'white',
                                  padding: '1px 4px',
                                  borderRadius: '4px',
                                  marginLeft: '8px',
                                  fontSize: '10px'
                                }}>
                                  -3 points
                                </span>
                              )}
                              {error.error_type === 'minor' && (
                                <span style={{
                                  background: '#fd7e14',
                                  color: 'white',
                                  padding: '1px 4px',
                                  borderRadius: '4px',
                                  marginLeft: '8px',
                                  fontSize: '10px'
                                }}>
                                  -1 point
                                </span>
                              )}
                            </div>
                          )}
                          
                          <div style={{marginBottom: '8px'}}>
                            <strong style={{color: '#721c24'}}>{t("exercise.common.incorrectLabel")}</strong> 
                            <span style={{
                              background: '#ffebee',
                              color: '#c62828',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              marginLeft: '8px',
                              fontFamily: 'monospace'
                            }}>
                              {error.original_text || text.substring(error.offset, error.offset + error.length)}
                            </span>
                          </div>
                          
                          {error.suggestion && (
                            <div style={{marginBottom: '8px'}}>
                              <strong style={{color: '#155724'}}>💡 Suggestion:</strong> 
                              <span style={{
                                background: '#e8f5e8',
                                color: '#155724',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                marginLeft: '8px',
                                fontFamily: 'monospace',
                                fontWeight: 'bold'
                              }}>
                                {error.suggestion}
                              </span>
                            </div>
                          )}
                          
                          {error.explanation && (
                            <div style={{
                              marginBottom: '8px',
                              padding: '8px',
                              background: '#f8f9fa',
                              border: '1px solid #dee2e6',
                              borderRadius: '4px',
                              fontSize: '14px',
                              color: '#495057'
                            }}>
                              <strong>💭 Explanation:</strong> {error.explanation}
                            </div>
                          )}
                          
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: '12px',
                            color: '#666',
                            fontStyle: 'italic'
                          }}>
                            <span>📍 Position: Character {error.offset + 1} to {error.offset + error.length}</span>
                            {error.is_valid && (
                              <span style={{
                                color: '#28a745',
                                fontWeight: 'bold'
                              }}>
                                ✨ Word boundary validated
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div style={{
                    textAlign: 'center',
                    padding: '20px',
                    background: '#e8f5e8',
                    borderRadius: '8px',
                    border: '2px solid #28a745'
                  }}>
                    <div style={{fontSize: '48px', marginBottom: '15px'}}>🎉</div>
                    <p style={{margin: '0', color: '#155724', fontWeight: 'bold', fontSize: '18px'}}>
                      Perfect! No grammar issues found!
                    </p>
                    <p style={{margin: '10px 0 0 0', color: '#155724', fontSize: '14px'}}>
                      Your writing looks great from a grammar perspective.
                    </p>
                  </div>
                )}
              </div>
            )}
            
            {/* Button group - Submit button only */}
            <div className="button-group" style={{
              display: 'flex',
              justifyContent: 'center',
              marginTop: '30px'
            }}>
              <button 
                onClick={() => {
                  console.log('Submit button clicked!');
                  console.log('Button disabled state:', text.trim().length < charLimit);
                  console.log('Text length:', text.trim().length);
                  console.log('Char limit:', charLimit);
                  handleSubmit();
                }}
                disabled={text.trim().length < charLimit}
                style={{
                  background: text.trim().length < charLimit ? '#ccc' : '#ffba57',
                  color: 'white',
                  padding: '15px 40px',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: text.trim().length < charLimit ? 'not-allowed' : 'pointer',
                  margin: '10px 0',
                  fontSize: '18px',
                  fontWeight: 'bold',
                  minWidth: '200px'
                }}
              >
{t("exercise.common.submit")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </RequiredGalleryImages>
  );
}

export default WritingExercise;
