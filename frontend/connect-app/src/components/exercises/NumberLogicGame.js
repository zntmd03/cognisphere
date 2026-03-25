import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import DarkModeToggle from "../DarkModeToggle";
import axiosInstance from "../../api/axiosInstance";
import { logExerciseAttempt } from "../../api/database";
import { 
  startNumberLogicGameWithRL, 
  submitNumberLogicAnswerWithRL 
} from "../../api/rlService";
import DifficultyOrderingService from "../../api/difficultyOrderingService";
import { useAuth } from "../../context/AuthContext";
import { getRLUserId } from "../../utils/rlUserIdResolver";
import "./NumberLogicGame.css";
import "./ColorMatch.css"; // difficulty-row, difficulty-button 스타일 통일

// Mock data for when backend is not available
const MOCK_PROBLEMS = {
  very_easy: [
     { sequence: [2, 4, 6, 8], answer: 10, explanation: "This sequence increases by 2 each time." },
     { sequence: [5, 10, 15, 20], answer: 25, explanation: "This sequence increases by 5 each time." },
     { sequence: [15, 12, 9, 6], answer: 3, explanation: "This sequence decreases by 3 each time." },
     { sequence: [8, 6, 4, 2], answer: 0, explanation: "This sequence decreases by 2 each time." },
     { sequence: [3, 6, 9, 12], answer: 15, explanation: "This sequence increases by 3 each time." },
     { sequence: [7, 14, 21, 28], answer: 35, explanation: "This sequence increases by 7 each time." },
     { sequence: [20, 17, 14, 11], answer: 8, explanation: "This sequence decreases by 3 each time." },
     { sequence: [12, 10, 8, 6], answer: 4, explanation: "This sequence decreases by 2 each time." },
     { sequence: [1, 4, 7, 10], answer: 13, explanation: "This sequence increases by 3 each time." },
     { sequence: [25, 22, 19, 16], answer: 13, explanation: "This sequence decreases by 3 each time." },
     { sequence: [4, 7, 10, 13], answer: 16, explanation: "This sequence increases by 3 each time." },
     { sequence: [18, 15, 12, 9], answer: 6, explanation: "This sequence decreases by 3 each time." },
     { sequence: [6, 9, 12, 15], answer: 18, explanation: "This sequence increases by 3 each time." },
     { sequence: [22, 19, 16, 13], answer: 10, explanation: "This sequence decreases by 3 each time." },
     { sequence: [11, 14, 17, 20], answer: 23, explanation: "This sequence increases by 3 each time." },
     { sequence: [28, 25, 22, 19], answer: 16, explanation: "This sequence decreases by 3 each time." },
     { sequence: [9, 12, 15, 18], answer: 21, explanation: "This sequence increases by 3 each time." },
     { sequence: [24, 21, 18, 15], answer: 12, explanation: "This sequence decreases by 3 each time." },
     { sequence: [13, 16, 19, 22], answer: 25, explanation: "This sequence increases by 3 each time." },
     { sequence: [30, 27, 24, 21], answer: 18, explanation: "This sequence decreases by 3 each time." },
     { sequence: [16, 19, 22, 25], answer: 28, explanation: "This sequence increases by 3 each time." },
     { sequence: [32, 29, 26, 23], answer: 20, explanation: "This sequence decreases by 3 each time." },
     { sequence: [14, 17, 20, 23], answer: 26, explanation: "This sequence increases by 3 each time." },
     { sequence: [35, 32, 29, 26], answer: 23, explanation: "This sequence decreases by 3 each time." },
     { sequence: [17, 20, 23, 26], answer: 29, explanation: "This sequence increases by 3 each time." },
     { sequence: [38, 35, 32, 29], answer: 26, explanation: "This sequence decreases by 3 each time." },
     { sequence: [19, 22, 25, 28], answer: 31, explanation: "This sequence increases by 3 each time." },
     { sequence: [40, 37, 34, 31], answer: 28, explanation: "This sequence decreases by 3 each time." },
     { sequence: [21, 24, 27, 30], answer: 33, explanation: "This sequence increases by 3 each time." },
     { sequence: [39, 36, 33, 30], answer: 27, explanation: "This sequence decreases by 3 each time." },
     { sequence: [23, 26, 29, 32], answer: 35, explanation: "This sequence increases by 3 each time." },
     { sequence: [37, 34, 31, 28], answer: 25, explanation: "This sequence decreases by 3 each time." },
     { sequence: [25, 28, 31, 34], answer: 37, explanation: "This sequence increases by 3 each time." },
     { sequence: [36, 33, 30, 27], answer: 24, explanation: "This sequence decreases by 3 each time." },
     { sequence: [27, 30, 33, 36], answer: 39, explanation: "This sequence increases by 3 each time." },
     { sequence: [34, 31, 28, 25], answer: 22, explanation: "This sequence decreases by 3 each time." },
     { sequence: [29, 32, 35, 38], answer: 41, explanation: "This sequence increases by 3 each time." },
     { sequence: [33, 30, 27, 24], answer: 21, explanation: "This sequence decreases by 3 each time." },
     { sequence: [31, 34, 37, 40], answer: 43, explanation: "This sequence increases by 3 each time." },
     { sequence: [31, 28, 25, 22], answer: 19, explanation: "This sequence decreases by 3 each time." },
     { sequence: [22, 18, 14, 10], answer: 6, explanation: "This sequence decreases by 4 each time." },
     { sequence: [26, 22, 18, 14], answer: 10, explanation: "This sequence decreases by 4 each time." }
  ],
     easy: [
     // Multiplication by 2 
     { sequence: [2, 4, 8], answer: 16, explanation: "Each number is multiplied by 2." },
     { sequence: [3, 6, 12], answer: 24, explanation: "Each number is multiplied by 2." },
     { sequence: [4, 8, 16], answer: 32, explanation: "Each number is multiplied by 2." },
     { sequence: [5, 10, 20], answer: 40, explanation: "Each number is multiplied by 2." },
     { sequence: [6, 12, 24], answer: 48, explanation: "Each number is multiplied by 2." },
     { sequence: [8, 16, 32], answer: 64, explanation: "Each number is multiplied by 2." },
     { sequence: [10, 20, 40], answer: 80, explanation: "Each number is multiplied by 2." },
     { sequence: [12, 24, 48], answer: 96, explanation: "Each number is multiplied by 2." },
     
     // Division by 2 
     { sequence: [64, 32, 16], answer: 8, explanation: "Each number is divided by 2." },
     { sequence: [80, 40, 20], answer: 10, explanation: "Each number is divided by 2." },
     { sequence: [144, 72, 36], answer: 18, explanation: "Each number is divided by 2." },
     { sequence: [176, 88, 44], answer: 22, explanation: "Each number is divided by 2." },
     { sequence: [112, 56, 28], answer: 14, explanation: "Each number is divided by 2." },
     { sequence: [48, 24, 12], answer: 6, explanation: "Each number is divided by 2." },
     { sequence: [96, 48, 24], answer: 12, explanation: "Each number is divided by 2." },
     { sequence: [128, 64, 32], answer: 16, explanation: "Each number is divided by 2." },
     { sequence: [160, 80, 40], answer: 20, explanation: "Each number is divided by 2." },
     { sequence: [192, 96, 48], answer: 24, explanation: "Each number is divided by 2." },
     { sequence: [224, 112, 56], answer: 28, explanation: "Each number is divided by 2." },
     { sequence: [256, 128, 64], answer: 32, explanation: "Each number is divided by 2." },
     { sequence: [288, 144, 72], answer: 36, explanation: "Each number is divided by 2." },
     { sequence: [320, 160, 80], answer: 40, explanation: "Each number is divided by 2." },
     { sequence: [352, 176, 88], answer: 44, explanation: "Each number is divided by 2." },
     { sequence: [384, 192, 96], answer: 48, explanation: "Each number is divided by 2." },
     { sequence: [416, 208, 104], answer: 52, explanation: "Each number is divided by 2." },
     { sequence: [448, 224, 112], answer: 56, explanation: "Each number is divided by 2." },
     { sequence: [480, 240, 120], answer: 60, explanation: "Each number is divided by 2." },
     
     // Multiplication by 3 
     { sequence: [2, 6, 18], answer: 54, explanation: "Each number is multiplied by 3." },
     { sequence: [1, 3, 9], answer: 27, explanation: "Each number is multiplied by 3." },
     { sequence: [3, 9, 27], answer: 81, explanation: "Each number is multiplied by 3." },
     { sequence: [1, 5, 15], answer: 45, explanation: "Each number is multiplied by 3." },
     { sequence: [2, 6, 18], answer: 54, explanation: "Each number is multiplied by 3." },
     { sequence: [1, 7, 21], answer: 63, explanation: "Each number is multiplied by 3." },
     { sequence: [1, 10, 30], answer: 90, explanation: "Each number is multiplied by 3." },
     
     // Division by 3 
     { sequence: [54, 18, 6], answer: 2, explanation: "Each number is divided by 3." },
     { sequence: [81, 27, 9], answer: 3, explanation: "Each number is divided by 3." },
     { sequence: [108, 36, 12], answer: 4, explanation: "Each number is divided by 3." },
     { sequence: [135, 45, 15], answer: 5, explanation: "Each number is divided by 3." },
     { sequence: [162, 54, 18], answer: 6, explanation: "Each number is divided by 3." },
     { sequence: [189, 63, 21], answer: 7, explanation: "Each number is divided by 3." },
     { sequence: [216, 72,24], answer: 8, explanation: "Each number is divided by 3." },
     { sequence: [243, 81, 27], answer: 9, explanation: "Each number is divided by 3." },
     { sequence: [270, 90, 30], answer: 10, explanation: "Each number is divided by 3." },
     { sequence: [297, 99,33], answer: 11, explanation: "Each number is divided by 3." },
     { sequence: [324, 108, 36], answer: 12, explanation: "Each number is divided by 3." },
     { sequence: [351, 117, 39], answer: 13, explanation: "Each number is divided by 3." },
     { sequence: [378, 126, 42], answer: 14, explanation: "Each number is divided by 3." },
     { sequence: [405, 135, 45], answer: 15, explanation: "Each number is divided by 3." },
     { sequence: [540, 180, 60], answer: 20, explanation: "Each number is divided by 3." },
     { sequence: [810, 270, 90], answer: 30, explanation: "Each number is divided by 3." },
     { sequence: [1080, 360, 120], answer: 40, explanation: "Each number is divided by 3." },
     { sequence: [1620, 540, 180], answer: 60, explanation: "Each number is divided by 3." },
     
     // Division by 4 
     { sequence: [128, 32, 8], answer: 2, explanation: "Each number is divided by 4." },
     { sequence: [192, 48, 12], answer: 3, explanation: "Each number is divided by 4." },
     { sequence: [256, 64, 16], answer: 4, explanation: "Each number is divided by 4." },
     { sequence: [320, 80, 20], answer: 5, explanation: "Each number is divided by 4." },
     { sequence: [384, 96, 24], answer: 6, explanation: "Each number is divided by 4." },
     { sequence: [448, 112, 28], answer: 7, explanation: "Each number is divided by 4." },
     { sequence: [512, 128, 32], answer: 8, explanation: "Each number is divided by 4." },
     { sequence: [576, 144, 36], answer: 9, explanation: "Each number is divided by 4." },
     { sequence: [640, 160, 40], answer: 10, explanation: "Each number is divided by 4." },
     { sequence: [704, 176, 44], answer: 11, explanation: "Each number is divided by 4." },
     { sequence: [768, 192, 48], answer: 12, explanation: "Each number is divided by 4." },
     { sequence: [832, 208, 52], answer: 13, explanation: "Each number is divided by 4." },
     { sequence: [896, 224, 56], answer: 14, explanation: "Each number is divided by 4." },
     { sequence: [960, 240, 60], answer: 15, explanation: "Each number is divided by 4." },
     { sequence: [1024, 256, 64], answer: 16, explanation: "Each number is divided by 4." },
  ],
  medium: [
    { sequence: [5, 10, 8, 13, 11], answer: 16, explanation: "The pattern alternates: +5, then -2." },
    { sequence: [2, 9, 6, 13, 10], answer: 17, explanation: "The pattern alternates: +7, then -3." },
    { sequence: [1, 11, 6, 16, 11], answer: 21, explanation: "The pattern alternates: +10, then -5." },
    { sequence: [3, 12, 8, 17, 13], answer: 22, explanation: "The pattern alternates: +9, then -4." },
    { sequence: [4, 7, 6, 9, 8], answer: 11, explanation: "The pattern alternates: +3, then -1." },
    { sequence: [6, 16, 14, 24, 22], answer: 32, explanation: "The pattern alternates: +10, then -2." },
    { sequence: [7, 12, 10, 15, 13], answer: 18, explanation: "The pattern alternates: +5, then -2." },
    { sequence: [15, 20, 12, 17, 9], answer: 14, explanation: "The pattern alternates: +5, then -8." },
    { sequence: [42, 58, 54, 70, 66], answer: 82, explanation: "The pattern alternates: +16, then -4." },
    { sequence: [10, 25, 20, 35, 30], answer: 45, explanation: "The pattern alternates: +15, then -5." },
    { sequence: [8, 18, 14, 24, 20], answer: 30, explanation: "The pattern alternates: +10, then -4." },
    { sequence: [12, 28, 24, 40, 36], answer: 52, explanation: "The pattern alternates: +16, then -4." }
  ],
  hard: [
    { sequence: [1, 4, 9, 16], answer: 25, explanation: "These are square numbers: 1², 2², 3², 4², 5²." },
    { sequence: [1, 1, 2, 3, 5], answer: 8, explanation: "This is the Fibonacci sequence: each number is the sum of the previous two." },
    { sequence: [2, 4, 8, 16], answer: 32, explanation: "Each number is multiplied by 2 (powers of 2)." },
    { sequence: [4, 16, 36, 64], answer: 100, explanation: "These are square numbers: 2², 4², 6², 8², 10²." },
    { sequence: [2, 2, 4, 6, 10], answer: 16, explanation: "This is the Fibonacci sequence: each number is the sum of the previous two." },
    { sequence: [3, 6, 12, 24], answer: 48, explanation: "Each number is multiplied by 2." },
    { sequence: [1, 8, 27, 64], answer: 125, explanation: "These are cube numbers: 1³, 2³, 3³, 4³, 5³." },
    { sequence: [3, 3, 6, 9, 15], answer: 24, explanation: "This is the Fibonacci sequence: each number is the sum of the previous two." },
    { sequence: [49, 64, 81, 100, 121], answer: 144, explanation: "These are square numbers: 7², 8², 9², 10², 11², 12²." },
    { sequence: [16, 25, 36, 49, 64], answer: 81, explanation: "These are square numbers: 4², 5², 6², 7², 8², 9²." },
    { sequence: [9, 16, 25, 36, 49], answer: 64, explanation: "These are square numbers: 3², 4², 5², 6², 7², 8²." },
    { sequence: [25, 36, 49, 64, 81], answer: 100, explanation: "These are square numbers: 5², 6², 7², 8², 9², 10²." }
  ],
     very_hard: [
     { sequence: [2, 4, 7, 11, 16], answer: 22, explanation: "The difference increases by 1 each time: +2, +3, +4, +5, +6." },
     { sequence: [2, 5, 10, 17, 26], answer: 37, explanation: "This follows the pattern n²+1 (position-based rule)." },
     { sequence: [1, 3, 6, 10, 15], answer: 21, explanation: "These are triangular numbers: n(n+1)/2." },
     { sequence: [3, 6, 10, 15, 21], answer: 28, explanation: "The difference increases by 1 each time: +3, +4, +5, +6, +7." },
     { sequence: [1, 4, 9, 16, 25], answer: 36, explanation: "This follows the pattern n² (position-based rule)." },
     { sequence: [2, 4, 7, 11, 16], answer: 22, explanation: "These are triangular numbers plus 1: n(n+1)/2 + 1." },
     { sequence: [4, 8, 13, 19, 26], answer: 34, explanation: "The difference increases by 1 each time: +4, +5, +6, +7, +8." },
     { sequence: [3, 7, 12, 18, 25], answer: 33, explanation: "These are triangular numbers plus 2: n(n+1)/2 + 2." },
     { sequence: [5, 11, 19, 29, 41], answer: 55, explanation: "The difference increases by 2 each time: +6, +8, +10, +12, +14." },
     { sequence: [7, 15, 25, 37, 51], answer: 67, explanation: "The difference increases by 2 each time: +8, +10, +12, +14, +16." }
   ]
};

// 3단계 난이도용 Mock 문제 매핑
const THREE_LEVEL_MOCK_PROBLEMS = {
  // 새 easy = 기존 very_easy + easy
  easy: [
    ...MOCK_PROBLEMS.very_easy,
    ...MOCK_PROBLEMS.easy,
  ],
  // 새 medium = 기존 medium 그대로
  medium: MOCK_PROBLEMS.medium,
  // 새 hard = 기존 hard 그대로
  hard: MOCK_PROBLEMS.hard,
};

// Calculate next number based on pattern type
const calculateNextNumber = (sequence, patternType) => {
  if (!sequence || sequence.length < 2) return 0;
  
  const last = sequence[sequence.length - 1];
  const secondLast = sequence[sequence.length - 2];
  
  switch (patternType) {
    case 'add_n':
      // For add_n pattern, find the most consistent difference
      if (sequence.length >= 3) {
        const differences = [];
        for (let i = 1; i < sequence.length; i++) {
          differences.push(sequence[i] - sequence[i-1]);
        }
        
        // Find the most common difference (mode)
        const differenceCounts = {};
        differences.forEach(diff => {
          differenceCounts[diff] = (differenceCounts[diff] || 0) + 1;
        });
        
        let mostCommonDiff = differences[0];
        let maxCount = 1;
        
        for (const [diff, count] of Object.entries(differenceCounts)) {
          if (count > maxCount) {
            mostCommonDiff = parseInt(diff);
            maxCount = count;
          }
        }
        
        // If the most common difference appears at least 2 times, use it
        if (maxCount >= 2) {
          const result = last + mostCommonDiff;
          // Ensure the result is not negative for natural number sequences
          return result >= 0 ? result : 0;
        }
      }
      
      // Fallback to original logic
      const addFallbackResult = last + (last - secondLast);
      // Ensure the result is not negative for natural number sequences
      return addFallbackResult >= 0 ? addFallbackResult : 0;
    case 'subtract_n':
      // For subtract_n pattern, find the most consistent difference
      if (sequence.length >= 3) {
        const differences = [];
        for (let i = 1; i < sequence.length; i++) {
          differences.push(sequence[i] - sequence[i-1]);
        }
        
        // Find the most common difference (mode)
        const differenceCounts = {};
        differences.forEach(diff => {
          differenceCounts[diff] = (differenceCounts[diff] || 0) + 1;
        });
        
        let mostCommonDiff = differences[0];
        let maxCount = 1;
        
        for (const [diff, count] of Object.entries(differenceCounts)) {
          if (count > maxCount) {
            mostCommonDiff = parseInt(diff);
            maxCount = count;
          }
        }
        
        // If the most common difference appears at least 2 times, use it
        if (maxCount >= 2) {
          const result = last + mostCommonDiff;
          // Ensure the result is not negative for natural number sequences
          return result >= 0 ? result : 0;
        }
      }
      
      // Fallback to original logic
      const subtractFallbackResult = last - (secondLast - last);
      // Ensure the result is not negative for natural number sequences
      return subtractFallbackResult >= 0 ? subtractFallbackResult : 0;
    case 'multiply_n':
      return last * (last / secondLast);
    case 'divide_n':
      const divisor = secondLast / last;
      const result = last / divisor;
      // Backend now guarantees natural numbers, so we can trust the calculation
      return Math.round(result);
    case 'alternating':
    case 'add_subtract_alternate':
      // For alternating patterns, we need to detect the pattern from the sequence
      if (sequence.length >= 4) {
        // Calculate all differences
        const differences = [];
        for (let i = 1; i < sequence.length; i++) {
          differences.push(sequence[i] - sequence[i-1]);
        }
        
        console.log('Differences:', differences);
        
        // Check if it's a simple alternating pattern (diff1, diff2, diff1, diff2, ...)
        if (differences.length >= 3) {
          const diff1 = differences[0];
          const diff2 = differences[1];
          
          console.log('Diff1:', diff1, 'Diff2:', diff2);
          
          // Verify the pattern repeats
          let isAlternating = true;
          for (let i = 2; i < differences.length; i++) {
            if (i % 2 === 0) {
              // Even index should match diff1
              if (Math.abs(differences[i] - diff1) > 0.01) {
                console.log('Pattern broken at even index', i, 'expected', diff1, 'got', differences[i]);
                isAlternating = false;
                break;
              }
            } else {
              // Odd index should match diff2
              if (Math.abs(differences[i] - diff2) > 0.01) {
                console.log('Pattern broken at odd index', i, 'expected', diff2, 'got', differences[i]);
                isAlternating = false;
                break;
              }
            }
          }
          
          if (isAlternating) {
            // Determine which difference to apply next
            const lastIndex = differences.length - 1;
            if (lastIndex % 2 === 0) {
              // Last difference was diff1, so next should be diff2
              const result = sequence[sequence.length - 1] + diff2;
              console.log('Last was diff1, applying diff2:', diff2, 'Result:', result);
              return result;
            } else {
              // Last difference was diff2, so next should be diff1
              const result = sequence[sequence.length - 1] + diff1;
              console.log('Last was diff2, applying diff1:', diff1, 'Result:', result);
              return result;
            }
          }
        }
      }
      // Fallback to simple difference calculation
      return last + (last - secondLast);
    case 'square':
    case 'square_pattern':
      // For square numbers, we need to detect the base number from the sequence
      if (sequence.length >= 2) {
        // Find the base number by taking square root of the last number
        const lastNumber = sequence[sequence.length - 1];
        const baseNumber = Math.sqrt(lastNumber);
        
        console.log('Square pattern - Last number:', lastNumber, 'Base number:', baseNumber);
        
        // Check if it's actually a perfect square
        if (Math.abs(baseNumber - Math.round(baseNumber)) < 0.01) {
          const roundedBase = Math.round(baseNumber);
          
          // Verify the pattern by checking if all numbers are consecutive squares
          let isValidSquarePattern = true;
          let startBase = roundedBase - (sequence.length - 1);
          
          console.log('Checking square pattern starting from base:', startBase);
          
          for (let i = 0; i < sequence.length; i++) {
            const expectedBase = startBase + i;
            const expectedSquare = expectedBase * expectedBase;
            console.log(`Position ${i}: expected ${expectedBase}² = ${expectedSquare}, got ${sequence[i]}`);
            
            if (Math.abs(sequence[i] - expectedSquare) > 0.01) {
              console.log('Pattern verification failed at position', i);
              isValidSquarePattern = false;
              break;
            }
          }
          
          if (isValidSquarePattern) {
            // Next number is the square of the next base number
            const nextBase = roundedBase + 1;
            const result = nextBase * nextBase;
            console.log('Square pattern verified. Next base:', nextBase, 'Result:', result);
            return result;
          }
        }
      }
      // Fallback to position-based calculation
      const position = sequence.length + 1;
      const fallbackResult = position * position;
      console.log('Using fallback calculation. Position:', position, 'Result:', fallbackResult);
      return fallbackResult;
    case 'cube':
      // For cube numbers, we need to detect the base number from the sequence
      if (sequence.length >= 2) {
        // Find the base number by taking cube root of the last number
        const lastNumber = sequence[sequence.length - 1];
        const baseNumber = Math.cbrt(lastNumber);
        
        // Check if it's actually a perfect cube
        if (Math.abs(baseNumber - Math.round(baseNumber)) < 0.01) {
          // Verify the pattern by checking if all numbers are consecutive cubes
          let isValidCubePattern = true;
          for (let i = 0; i < sequence.length; i++) {
            const expectedBase = Math.round(baseNumber) - (sequence.length - 1) + i;
            const expectedCube = expectedBase * expectedBase * expectedBase;
            if (Math.abs(sequence[i] - expectedCube) > 0.01) {
              isValidCubePattern = false;
              break;
            }
          }
          
          if (isValidCubePattern) {
            // Next number is the cube of the next base number
            const nextBase = Math.round(baseNumber) + 1;
            const result = nextBase * nextBase * nextBase;
            console.log('Cube pattern detected. Base:', baseNumber, 'Next base:', nextBase, 'Result:', result);
            return result;
          }
        }
      }
      // Fallback to position-based calculation
      const cubePosition = sequence.length + 1;
      return cubePosition * cubePosition * cubePosition;
         case 'fibonacci':
       return last + secondLast;
     case 'position_based':
       // For position-based patterns like n²+11, n²+1, etc.
       if (sequence.length >= 2) {
         // Try to detect the pattern by checking if it's n² + constant
         const positions = [1, 2, 3, 4, 5]; // Position numbers
         const squares = positions.map(n => n * n); // [1, 4, 9, 16, 25]
         
         // Check if the sequence follows n² + constant pattern
         const differences = [];
         for (let i = 0; i < sequence.length; i++) {
           differences.push(sequence[i] - squares[i]);
         }
         
         console.log('Position-based pattern - Positions:', positions);
         console.log('Squares:', squares);
         console.log('Sequence:', sequence);
         console.log('Differences (sequence - squares):', differences);
         
         // Check if all differences are the same (constant)
         const constant = differences[0];
         let isPositionBased = true;
         
         for (let i = 1; i < differences.length; i++) {
           if (Math.abs(differences[i] - constant) > 0.01) {
             isPositionBased = false;
             break;
           }
         }
         
         if (isPositionBased) {
           // Next position is 6, so next number is 6² + constant
           const nextPosition = sequence.length + 1;
           const nextSquare = nextPosition * nextPosition;
           const result = nextSquare + constant;
           console.log('Position-based pattern detected. Constant:', constant);
           console.log('Next position:', nextPosition, 'Next square:', nextSquare, 'Result:', result);
           return result;
         }
       }
       // Fallback to simple difference calculation
       return last + (last - secondLast);
     case 'compound_rule':
       // For compound rules where the difference increases by a constant amount
       if (sequence.length >= 3) {
         // Calculate differences between consecutive numbers
         const differences = [];
         for (let i = 1; i < sequence.length; i++) {
           differences.push(sequence[i] - sequence[i-1]);
         }
         
         console.log('Compound rule - Differences:', differences);
         
         // Check if differences increase by a constant amount
         if (differences.length >= 2) {
           const diffDiffs = [];
           for (let i = 1; i < differences.length; i++) {
             diffDiffs.push(differences[i] - differences[i-1]);
           }
           
           console.log('Difference of differences:', diffDiffs);
           
           // Check if all diffDiffs are the same (constant increase)
           const constantIncrease = diffDiffs[0];
           let isCompoundRule = true;
           
           for (let i = 1; i < diffDiffs.length; i++) {
             if (Math.abs(diffDiffs[i] - constantIncrease) > 0.01) {
               isCompoundRule = false;
               break;
             }
           }
           
           if (isCompoundRule) {
             // Next difference = last difference + constant increase
             const lastDifference = differences[differences.length - 1];
             const nextDifference = lastDifference + constantIncrease;
             const result = sequence[sequence.length - 1] + nextDifference;
             console.log('Compound rule detected. Constant increase:', constantIncrease);
             console.log('Last difference:', lastDifference, 'Next difference:', nextDifference, 'Result:', result);
             return result;
           }
         }
       }
       // Fallback to simple difference calculation
       return last + (last - secondLast);
     default:
       // Try to detect pattern automatically
       const diff = last - secondLast;
       return last + diff;
  }
};

// 5단계 난이도를 3단계(easy/medium/hard)로 정규화
const normalizeDifficulty = (rawDifficulty) => {
  switch (rawDifficulty) {
    case 'very_easy':
    case 'easy':
      return 'easy';
    case 'medium':
      return 'medium';
    case 'hard':
    case 'very_hard':
      return 'hard';
    default:
      // 혹시 이상한 값이 오면 기본은 easy로
      return 'easy';
  }
};

// Generate mock problem
const generateMockProblem = (difficulty) => {
  // 먼저 난이도를 easy/medium/hard로 정규화
  const normalizedDifficulty = normalizeDifficulty(difficulty);

  const problems =
    THREE_LEVEL_MOCK_PROBLEMS[normalizedDifficulty] ||
    THREE_LEVEL_MOCK_PROBLEMS.easy;

  // Filter out problems that would result in negative numbers or have broken patterns
  const validProblems = problems.filter((problem) => {
    if (problem.sequence.length >= 3) {
      const differences = [];
      for (let i = 1; i < problem.sequence.length; i++) {
        differences.push(problem.sequence[i] - problem.sequence[i - 1]);
      }

      const firstDiff = differences[0];
      const isConsistentPattern = differences.every(
        (diff) => Math.abs(diff - firstDiff) < 0.01
      );

      if (!isConsistentPattern) {
        console.log(
          'Filtering out inconsistent pattern:',
          problem.sequence,
          'differences:',
          differences
        );
        return false;
      }

      if (firstDiff < 0) {
        const lastNumber = problem.sequence[problem.sequence.length - 1];
        const nextNumber = lastNumber + firstDiff;
        if (nextNumber < 0) {
          console.log(
            'Filtering out sequence that would result in negative number:',
            problem.sequence,
            'next would be:',
            nextNumber
          );
          return false;
        }
      }
    }
    return true;
  });

  const randomProblem =
    validProblems[Math.floor(Math.random() * validProblems.length)] ||
    problems[0];

  // 패턴 타입은 이제 3단계 기준으로만 결정
  let patternType = 'add_n'; // default

  const isSquarePattern =
    randomProblem.explanation &&
    (randomProblem.explanation.includes('square') ||
      randomProblem.explanation.includes('²'));
  const isFibonacciPattern =
    randomProblem.explanation &&
    randomProblem.explanation.includes('Fibonacci');
  const isCubePattern =
    randomProblem.explanation &&
    randomProblem.explanation.includes('cube');
  const isPositionBasedPattern =
    randomProblem.explanation &&
    (randomProblem.explanation.includes('n²') ||
      randomProblem.explanation.includes('position-based'));
  const isCompoundRulePattern =
    randomProblem.explanation &&
    (randomProblem.explanation.includes('difference increases') ||
      randomProblem.explanation.includes('compound'));

  if (normalizedDifficulty === 'medium') {
    patternType = 'add_subtract_alternate';
  } else if (normalizedDifficulty === 'easy') {
    // easy는 곱셈/나눗셈 계열이라 multiply_n 유지
    patternType = 'multiply_n';
  } else if (normalizedDifficulty === 'hard') {
    if (isSquarePattern) {
      patternType = 'square';
    } else if (isFibonacciPattern) {
      patternType = 'fibonacci';
    } else if (isCubePattern) {
      patternType = 'cube';
    } else if (isPositionBasedPattern) {
      patternType = 'position_based';
    } else if (isCompoundRulePattern) {
      patternType = 'compound_rule';
    } else {
      patternType = 'multiply_n'; // fallback
    }
  }

  return {
    problem_id: `mock_${Date.now()}_${Math.random()}`,
    sequence: randomProblem.sequence,
    correct_answer: randomProblem.answer,
    explanation: randomProblem.explanation,
    pattern_type: patternType,
  };
};

// const DIFFICULTY_LEVELS = [
//   { id: "very_easy", name: "Very Easy" },
//   { id: "easy", name: "Easy" },
//   { id: "medium", name: "Medium" },
//   { id: "hard", name: "Hard" },
//   { id: "very_hard", name: "Very Hard" }
// ];

const GAME_DURATION = 180; 

export default function NumberLogicGame() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { user } = useAuth();
  
  // RL 파라미터 추출 (URL state에서)
  const rlParams = location.state?.rlParams || null;
  const isRLMode = !!rlParams;
  const [gameState, setGameState] = useState("difficulty-select"); // difficulty-select, playing, finished
  const [difficulty, setDifficulty] = useState(null);
  const [currentProblem, setCurrentProblem] = useState(null);
  const [userAnswer, setUserAnswer] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [totalProblems, setTotalProblems] = useState(0);
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [reactionTimes, setReactionTimes] = useState([]);
  const [difficultyOrder, setDifficultyOrder] = useState(() => {
    // getDefaultDifficultyOrder는 이미 객체 배열을 반환하므로 그대로 사용
    return DifficultyOrderingService.getDefaultDifficultyOrder('number_logic');
  });
  const [isLoadingDifficulties, setIsLoadingDifficulties] = useState(false);
  const [showLearningNotice, setShowLearningNotice] = useState(false);
  const sentResultsRef = useRef(false);

  // Get RL User ID - 일관된 RL용 사용자 ID 사용
  const rlUserId = useMemo(() => {
    return getRLUserId(user, rlParams);
  }, [user, rlParams]);

  const timerRef = useRef(null);
  const problemStartRef = useRef(null);
  const abortRef = useRef(null);

  // 5단계 → 3단계로 난이도 버튼 리스트 정규화 (string/object 혼용 안전 처리)
  const ALLOWED_LEVELS = useMemo(() => new Set(['easy', 'medium', 'hard']), []);

  // toLevelObjects 함수: string/object 혼용 안전 처리
  const toLevelObjects = useCallback((raw) => {
    // 1) raw 형태 정규화 (array / wrapped object 모두 처리)
    const list = Array.isArray(raw)
      ? raw
      : (raw?.ordering || raw?.ordered_levels || raw?.data || []);

    if (!Array.isArray(list)) return [];

    // 2) string | object 모두 처리 → { level, confidence }
    const mapped = list
      .map((item) => {
        const lvl = typeof item === 'string' ? item : item?.level;
        if (!lvl) return null;

        // normalizeDifficulty(very_easy→easy 등) 재사용
        const level = normalizeDifficulty(lvl);

        if (!ALLOWED_LEVELS.has(level)) return null;

        const confidence =
          typeof item === 'string' ? 1 : (item?.confidence ?? 1);

        return {
          level,
          confidence,
          displayName: level.charAt(0).toUpperCase() + level.slice(1),
        };
      })
      .filter(Boolean);

    // 3) 같은 level 중 confidence 최대값만 유지
    const merged = new Map();
    for (const obj of mapped) {
      const prev = merged.get(obj.level);
      if (!prev || obj.confidence > prev.confidence) merged.set(obj.level, obj);
    }

    // 4) confidence desc 정렬 (동률이면 기본 순서)
    const baseOrder = { easy: 0, medium: 1, hard: 2 };
    return [...merged.values()].sort((a, b) => {
      if (b.confidence !== a.confidence) return b.confidence - a.confidence;
      return baseOrder[a.level] - baseOrder[b.level];
    });
  }, [ALLOWED_LEVELS]);

  // Load difficulty order with SWR pattern (stale-while-revalidate, ColorMatch와 동일)
  useEffect(() => {
    if (!rlUserId) return;

    // 이전 요청이 있으면 먼저 취소 (레이스 컨디션 방지)
    if (abortRef.current) {
      abortRef.current.abort();
      console.log('[NumberLogicGame] 이전 RL 요청 취소');
    }

    const controller = new AbortController();
    abortRef.current = controller;

    let hasCache = false;

    // 1) 캐시 먼저 확인 (stale-while-revalidate)
    const cacheKey = `rl_order:${rlUserId}:number_logic`;
    try {
      const cached = JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
      const cachedObjs = toLevelObjects(cached?.data ?? cached);
      if (cachedObjs.length > 0) {
        setDifficultyOrder(cachedObjs);
        hasCache = true;
        setIsLoadingDifficulties(false);
        console.log('✅ NumberLogicGame: 캐시된 난이도 순서 즉시 적용:', cachedObjs.map(l => l.level));
      }
    } catch (cacheErr) {
      // 캐시 읽기 실패는 무시하고 API 호출 진행
    }

    // 2) 최신 데이터 가져오기 (백그라운드, 캐시가 없을 때만 로딩 표시)
    (async () => {
      if (!hasCache) {
        setIsLoadingDifficulties(true);
      }

      try {
        const order = await DifficultyOrderingService.getDifficultyButtonOrder(
          rlUserId, 
          'number_logic',
          { signal: controller.signal, forceRefresh: true }
        );

        // ✅ Cold-start UX: 서비스가 cold_start로 판단하면 배너 표시 (UI는 서비스가 기본순서로 반환)
        setShowLearningNotice(DifficultyOrderingService.isColdStartButtonOrder(order));
        
        const objs = toLevelObjects(order);
        if (objs.length > 0) {
          setDifficultyOrder(objs);
          console.log(hasCache 
            ? '✅ NumberLogicGame: RL 난이도 순서 백그라운드 업데이트:' 
            : '✅ NumberLogicGame: RL 난이도 순서 적용:', objs.map(l => `${l.level}(${((l.confidence ?? 0.5) * 100).toFixed(1)}%)`));

          // 캐시 저장
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify({ data: objs, timestamp: Date.now() }));
          } catch {
            // ignore
          }
        } else if (!hasCache) {
          const fallback = DifficultyOrderingService.getDefaultDifficultyOrder('number_logic');
          setDifficultyOrder(toLevelObjects(fallback));
          console.warn('⚠️ NumberLogicGame: RL 응답이 비어있거나 유효하지 않음. 기본 순서 사용.');
        }
      } catch (error) {
        // 취소된 요청은 정상적인 동작이므로 무시
        if (error?.name === 'AbortError' || error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED' || error?.message === 'canceled') {
          return;
        }
        console.error('Error loading difficulty order:', error);
        if (!hasCache) {
          const fallback = DifficultyOrderingService.getDefaultDifficultyOrder('number_logic');
          setDifficultyOrder(toLevelObjects(fallback));
          setShowLearningNotice(false);
        }
      } finally {
        if (!hasCache) {
          setIsLoadingDifficulties(false);
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [rlUserId, toLevelObjects]);

  // Handle difficulty selection
  const handleDifficultySelect = async (selectedDifficulty) => {
    setDifficulty(selectedDifficulty);
    setGameState("playing");
    setTotalProblems(0);
    setCorrectAnswers(0);
    setTimeLeft(GAME_DURATION);
    setReactionTimes([]);
    setError(null);
    sentResultsRef.current = false; // 다음 게임을 위해 전송 플래그 리셋
    
    // Start the first problem
    await generateNewProblem(selectedDifficulty);
  };

  // Generate new problem from backend
  const generateNewProblem = async (difficultyLevel) => {
    setIsLoading(true);
    setError(null);
    
    try {
      let response;
      
      if (isRLMode && rlParams) {
        // RL 모드: RL 파라미터와 함께 요청 (계정 기반 ID 통일: rlUserId 사용)
        const result = await startNumberLogicGameWithRL(
          difficultyLevel,
          rlUserId,  // rlParams.userId 대신 계정 기반 rlUserId 사용
          rlParams.sessionId,
          rlParams.eventId
        );
        
        if (result.success) {
          response = { data: result.data };
        } else {
          throw new Error(result.error || 'RL game start failed');
        }
      } else {
        // 일반 모드: 기존 방식
        response = await axiosInstance.post("/number-logic/new-problem", {
          difficulty: difficultyLevel
        });
      }
      
      setCurrentProblem(response.data);
      setUserAnswer("");
      setFeedback(null);
      problemStartRef.current = Date.now();
      
    } catch (err) {
      console.error("Error generating problem:", err);
      console.log("Using mock data instead...");
      
      // Use mock data if backend is not available
      const mockProblem = generateMockProblem(difficultyLevel);
      console.log('Generated mock problem:', mockProblem);
      setCurrentProblem(mockProblem);
      setUserAnswer("");
      setFeedback(null);
      problemStartRef.current = Date.now();
    } finally {
      setIsLoading(false);
    }
  };

  // Check user answer
  const checkAnswer = async () => {
    if (!userAnswer.trim() || !currentProblem) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      let response;
      
      if (isRLMode && rlParams) {
        // RL 모드: RL 파라미터와 함께 답안 제출 (계정 기반 ID 통일: rlUserId 사용)
        const result = await submitNumberLogicAnswerWithRL(
          parseInt(userAnswer, 10),
          currentProblem.answer,
          rlUserId,  // rlParams.userId 대신 계정 기반 rlUserId 사용
          rlParams.sessionId,
          rlParams.eventId
        );
        
        if (result.success) {
          response = { data: result.data };
        } else {
          throw new Error(result.error || 'RL answer submission failed');
        }
      } else {
        // 일반 모드: 기존 방식
        response = await axiosInstance.post("/number-logic/check-answer", {
          problem_id: currentProblem.problem_id,
          user_answer: parseInt(userAnswer, 10)
        });
      }
      
      const isCorrect = response.data.is_correct;
      const reactionTime = Date.now() - problemStartRef.current;
      
      // Update stats
      if (isCorrect) {
        setCorrectAnswers(prev => prev + 1);
      }
      setTotalProblems(prev => prev + 1);
      setReactionTimes(prev => [...prev, reactionTime]);
      
      // Show feedback
      setFeedback({
        isCorrect,
        explanation: response.data.explanation,
        correctAnswer: response.data.correct_answer
      });
      
      // Generate next problem after a short delay
      setTimeout(() => {
        if (gameState === "playing") {
          generateNewProblem(difficulty);
        }
      }, 3000);
      
    } catch (err) {
      console.error("Error checking answer:", err);
      console.log("Using mock answer checking...");
      
      // Use mock answer checking if backend is not available
      const userAnswerNum = parseFloat(userAnswer);
      
      // Handle both mock data and backend data structures
      let correctAnswer;
      let explanation;
      
             if (currentProblem.correct_answer !== undefined) {
         // Mock data structure - use the predefined correct answer
         correctAnswer = currentProblem.correct_answer;
         explanation = currentProblem.explanation;
       } else {
         // Backend data structure - calculate the answer from sequence
         let sequence = currentProblem.sequence;
         if (sequence && sequence.length > 0) {
           // For easy mode, use only the first 3 numbers for calculation
           if (difficulty === 'easy' && sequence.length > 3) {
             sequence = sequence.slice(0, 3);
           }
           // Calculate the next number based on the pattern
           correctAnswer = calculateNextNumber(sequence, currentProblem.pattern_type);
           explanation = currentProblem.explanation || "Pattern-based sequence";
         } else {
           correctAnswer = 0;
           explanation = "Unable to determine pattern";
         }
       }
      
                   // Debug logging
      console.log('Current problem:', currentProblem);
      console.log('Sequence:', currentProblem.sequence);
      console.log('Sequence values:', currentProblem.sequence.join(', '));
      console.log('Pattern type:', currentProblem.pattern_type);
      console.log('User answer:', userAnswer, 'Parsed:', userAnswerNum);
      console.log('Correct answer:', correctAnswer);
      console.log('Answer type:', typeof correctAnswer);
      
      // Additional debug info for pattern calculation
      if (currentProblem.sequence && currentProblem.sequence.length >= 3) {
        const differences = [];
        for (let i = 1; i < currentProblem.sequence.length; i++) {
          differences.push(currentProblem.sequence[i] - currentProblem.sequence[i-1]);
        }
        console.log('Sequence differences:', differences);
        
        if (currentProblem.pattern_type === 'add_n') {
          const differenceCounts = {};
          differences.forEach(diff => {
            differenceCounts[diff] = (differenceCounts[diff] || 0) + 1;
          });
          console.log('Difference counts:', differenceCounts);
        }
        
        // Validate that the sequence won't result in negative numbers
        if (currentProblem.pattern_type === 'add_n' || currentProblem.pattern_type === 'subtract_n') {
          const lastNumber = currentProblem.sequence[currentProblem.sequence.length - 1];
          const mostCommonDiff = differences.reduce((a, b) => 
            differences.filter(v => v === a).length >= differences.filter(v => v === b).length ? a : b
          );
          const nextNumber = lastNumber + mostCommonDiff;
          
          if (nextNumber < 0) {
            console.warn('Warning: Sequence would result in negative number:', nextNumber);
            console.warn('Consider using a different sequence or pattern type');
          }
        }
      }
      
      const isCorrect = Math.abs(userAnswerNum - correctAnswer) < 0.01 || userAnswerNum === correctAnswer; // Allow small floating point differences and exact matches
      console.log('Is correct:', isCorrect);
      const reactionTime = Date.now() - problemStartRef.current;
      
      // Update stats
      if (isCorrect) {
        setCorrectAnswers(prev => prev + 1);
      }
      setTotalProblems(prev => prev + 1);
      setReactionTimes(prev => [...prev, reactionTime]);
      
      // Show feedback
      setFeedback({
        isCorrect,
        explanation: explanation,
        correctAnswer: correctAnswer
      });
      
      // Generate next problem after a short delay
      setTimeout(() => {
        if (gameState === "playing") {
          generateNewProblem(difficulty);
        }
      }, 3000);
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Enter key press
  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !isLoading && gameState === "playing") {
      checkAnswer();
    }
  };

  // Timer effect
  useEffect(() => {
    if (gameState !== "playing") return;
    
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          setGameState("finished");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    
    return () => clearInterval(timerRef.current);
  }, [gameState]);

  // Calculate accuracy and score
  const accuracy = totalProblems > 0 ? (correctAnswers / totalProblems) * 100 : 0;
  const averageReactionTime = reactionTimes.length > 0 
    ? reactionTimes.reduce((a, b) => a + b, 0) / reactionTimes.length 
    : 0;
  
  // Calculate final score
  const calculateFinalScore = () => {
    if (totalProblems === 0) return 0;
    
    // Final score is the same as accuracy percentage
    return Math.round((correctAnswers / totalProblems) * 100);
  };
  
  const finalScore = calculateFinalScore();

  // Send results to database when game is finished (중복 전송 방지)
  useEffect(() => {
    // gameState가 finished가 아니면 다음 게임을 위해 전송 플래그 리셋
    if (gameState !== "finished") {
      sentResultsRef.current = false;
      return;
    }

    // 중복 전송 방지 (StrictMode/리렌더/상태변경 등)
    if (sentResultsRef.current) return;
    if (totalProblems === 0) return;
    sentResultsRef.current = true;

    const sendExerciseResults = async () => {
      try {
        await logExerciseAttempt({
          exercise: "NumberLogicGame",
          timestamp: new Date().toISOString(),
          accuracy,
          avg_reaction_time: averageReactionTime / 1000 // Convert to seconds
        });

        // Update performance for difficulty ordering
        if (difficulty) {
          try {
            const gameResult = {
              score: accuracy,
              totalQuestions: totalProblems,
              correctAnswers: correctAnswers,
              averageReactionTime: averageReactionTime,
              completed: true,
              skipped: false,
              terminatedEarly: false
            };
            
            DifficultyOrderingService.updatePerformanceFromGameResult(
              rlUserId, 
              'number_logic', 
              difficulty, 
              gameResult
            );
          } catch (error) {
            console.error('Error updating difficulty performance:', error);
          }
        }
      } catch (err) {
        console.error("Error sending NumberLogicGame results:", err);
        // 실패 시 다음 렌더에서 재시도 가능하게 열어둠
        sentResultsRef.current = false;
      }
    };

    sendExerciseResults();
  }, [gameState, totalProblems, accuracy, averageReactionTime, difficulty, correctAnswers, rlUserId]);

  // Format time display
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

      // Render difficulty selection screen
    if (gameState === "difficulty-select") {
     return (
       <div className="exercise-container">
         {/* Top Bar */}
         <nav className="nav-bar">
           <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
           <div className="navbar-separator"></div>
           <DarkModeToggle />
           <button className="logout-button" onClick={() => navigate("/primaryhomepage")}>← {t("exercise.common.back")}</button>
         </nav>
         
         <div className="inner-box">
           <div className="difficulty-selection">
             <h2>{t("exercise.numberLogicGame.selectDifficultyLevel")}</h2>
             <p className="game-description">
               {t("exercise.numberLogicGame.description")}
             </p>
             
             {isLoadingDifficulties ? (
               <div style={{ textAlign: 'center', marginTop: '40px' }}>
                 <p>{t("exercise.common.loadingDifficultyOptions")}</p>
               </div>
            ) : (
              <div className="difficulty-row" style={{ marginTop: '40px' }}>
                {difficultyOrder.map((difficultyOption, index) => {
                  const explanation = DifficultyOrderingService.explainRecommendation(difficultyOption);
                  const hintId = `hint-${difficultyOption.level}-${index}`;
                  const confidence = difficultyOption.confidence ?? 0.7;
                  
                  return (
                    <div key={difficultyOption.level} className="difficulty-item">
                      <div 
                        className="button-slot"
                        style={{
                          transform: `scale(${0.97 + confidence * 0.12})`,
                          transformOrigin: 'center bottom',
                          transition: 'transform 160ms ease',
                          opacity: Math.max(0.6, confidence)
                        }}
                      >
                        <button
                          className={`difficulty-button ${difficultyOption.level}`}
                          onClick={() => handleDifficultySelect(difficultyOption.level)}
                          aria-describedby={hintId}
                          style={{
                            order: index,
                            animationDelay: `${index * 0.1}s`
                          }}
                          title={explanation}
                        >
                          {t(`exercise.common.${difficultyOption.level}`)}
                        </button>
                      </div>
                      <div 
                        id={hintId}
                        role="tooltip"
                        className="recommendation-label"
                      >
                        {index === 0 ? t("exercise.common.mostRecommended") : index === difficultyOrder.length - 1 ? t("exercise.common.leastRecommended") : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {showLearningNotice && (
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

  // Render game screen
  if (gameState === "playing") {
    return (
      <div className="number-logic-game">
        {/* Top Bar */}
        <nav className="nav-bar">
          <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
          <div className="navbar-separator"></div>
          <DarkModeToggle />
          <button className="logout-button" onClick={() => navigate("/primaryhomepage")}>← {t("exercise.common.back")}</button>
        </nav>
        
        <div className="game-header">
          <div className="game-info">
            <span className="difficulty-badge">{difficulty?.replace('_', ' ').toUpperCase()}</span>
            <span className="timer">TIME: {formatTime(timeLeft)}</span>
          </div>
        </div>

        <div className="game-content">
          {isLoading && !currentProblem ? (
            <div className="loading">{t("exercise.common.generatingProblem")}</div>
          ) : error ? (
            <div className="error-message">{error}</div>
          ) : currentProblem ? (
            <>
              <div className="problem-display">
                <h2>{t("exercise.numberLogicGame.whatIsNextNumber")}</h2>
                <div className="sequence">
                  {/* For easy mode, show only 3 numbers. For other difficulties, show all numbers */}
                  {difficulty === 'easy' 
                    ? currentProblem.sequence.slice(0, 3).map((num, index) => (
                        <span key={index} className="sequence-number">
                          {num}
                        </span>
                      ))
                    : currentProblem.sequence.map((num, index) => (
                        <span key={index} className="sequence-number">
                          {num}
                        </span>
                      ))
                  }
                  <span className="blank">__</span>
                </div>
              </div>

              <div className="answer-input">
                <input
                  type="number"
                  value={userAnswer}
                  onChange={(e) => setUserAnswer(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder={t("exercise.numberLogicGame.enterYourAnswer")}
                  disabled={isLoading}
                  autoFocus
                />
                <button 
                  onClick={checkAnswer}
                  disabled={isLoading || !userAnswer.trim()}
                  className="submit-button"
                >
                  {isLoading ? t("exercise.common.checking") : t("exercise.common.submit")}
                </button>
              </div>

              {feedback && (
                <div className={`feedback ${feedback.isCorrect ? 'correct' : 'incorrect'}`}>
                  <h3>{feedback.isCorrect ? `${t("exercise.numberLogicGame.correct")} 🎉` : `${t("exercise.numberLogicGame.incorrect")} 😔`}</h3>
                  <p>{feedback.explanation}</p>
                  {!feedback.isCorrect && (
                    <p><strong>{t("exercise.common.correctAnswerLabel")}</strong> {feedback.correctAnswer}</p>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    );
  }

  // Render results screen
  if (gameState === "finished") {
    return (
      <div className="exercise-container">
        {/* Top Bar */}
        <nav className="nav-bar">
          <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
          <div className="navbar-separator"></div>
          <DarkModeToggle />
          <button className="logout-button" onClick={() => navigate("/exerciseselection")}>← {t("exercise.common.back")}</button>
        </nav>
        
        <div className="inner-box">
          <div className="game-header">
            <h1>{t("exercise.common.gameComplete")}</h1>
          </div>

          <div className="results-content">
            <h2>{t("exercise.common.finalResults")}</h2>
            
            <div className="result-stats">
             <div className="stat-item">
               <span className="stat-label">{t("exercise.common.finalScore")}</span>
               <span className="stat-value">{finalScore}/100</span>
             </div>
             <div className="stat-item">
               <span className="stat-label">{t("exercise.common.correctAnswers")}</span>
               <span className="stat-value">{correctAnswers}/{totalProblems}</span>
             </div>
             <div className="stat-item">
               <span className="stat-label">{t("exercise.common.accuracy")}</span>
               <span className="stat-value">{accuracy.toFixed(1)}%</span>
             </div>
                              <div className="stat-item">
                   <span className="stat-label">{t("exercise.common.averageReactionTime")}</span>
                   <span className="stat-value">{(averageReactionTime / 1000).toFixed(2)}s</span>
                 </div>
           </div>

          <div className="result-actions">
            <button onClick={() => setGameState("difficulty-select")} className="play-again-button">
              {t("exercise.playAgain")}
            </button>
          </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
} 