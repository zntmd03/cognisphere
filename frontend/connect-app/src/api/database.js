import axiosInstance from "./axiosInstance";

// Firestore API
// Upload Message
export async function uploadMessages(messages, mainUserName) {
    return axiosInstance.put('/database/firestore/messages', {
        messages,
        main_user_name: mainUserName,
    });
}

// Get Message
export async function getMessage() {
    return axiosInstance.get('/database/firestore/messages');
}

// Generate OTP
export async function generateOTP() {
    return axiosInstance.post('/database/firestore/otp');
}

// Validate OTP
export async function validateOTP(code) {
    console.log('validateOTP: Starting OTP validation with code:', code);
    console.log('validateOTP: Current axios headers:', axiosInstance.defaults.headers.common);
    console.log('validateOTP: Current axios baseURL:', axiosInstance.defaults.baseURL);
    
    try {
        const response = await axiosInstance.put('/database/firestore/otp', {
            otp: code,
        });
        console.log('validateOTP: Success response:', response);
        return response;
    } catch (error) {
        console.error('validateOTP: Error occurred:', error);
        console.error('validateOTP: Error response:', error.response);
        console.error('validateOTP: Error request:', error.request);
        throw error;
    }
}

// Get Linked Accounts
export async function getLinkedAccounts() {
    return axiosInstance.get('/database/firestore/linked_accounts');
}

// Get n amount of Randomized IMG/VID/TXT
export async function getRandomizedMedia(count=1) {
    return axiosInstance.get('/database/firestore/media/random_indexed', {
        params: { count },
    }); 
}

// Firebase Cloud Storage API
// Upload IMG/VID/TXT
export async function uploadMedia(formData) {
    return axiosInstance.post('/database/firebase_storage/media', formData);
}

// Get all IMG/VID/TXT
export async function getMedia() {
    return axiosInstance.get('/database/firebase_storage/media');
}

// Send Exercise Results to Database 
export async function logExerciseAttempt({ exercise, timestamp, accuracy, avg_reaction_time, memory_accuracy, math_accuracy, avg_math_reaction_time, total_score }) {
  const payload = {
    exercise,
    timestamp,
    accuracy,
    avg_reaction_time
  };
  if (memory_accuracy !== undefined) payload.memory_accuracy = memory_accuracy;
  if (math_accuracy !== undefined) payload.math_accuracy = math_accuracy;
  if (avg_math_reaction_time !== undefined) payload.avg_math_reaction_time = avg_math_reaction_time;
  if (total_score !== undefined) payload.total_score = total_score;
  return axiosInstance.post('/database/firestore/exercises', payload);
}

  export function getExerciseAttempts() {
    return axiosInstance.get('/database/firestore/exercises');
  }

// Send Journal Entry to Database
export async function logJournalEntry({ entry, timestamp, destination_path }) {
    return axiosInstance.post('/database/firestore/journal_entries', {
      entry,
      timestamp,
      destination_path
    });
  }

  // Get all journal entries for a given day (ISO date string)
export function getJournalEntries(dateIso) {
    return axiosInstance.get('/database/firestore/journal_entries', {
      params: { date: dateIso }
    });
  }
  